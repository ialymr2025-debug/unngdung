// =====================================================================
//  fireshim.ts — Lớp tương thích Firestore chạy trên Supabase
//
//  Mục tiêu: GIỮ NGUYÊN toàn bộ code UI/logic đang gọi API kiểu Firestore
//  (collection/doc/query/onSnapshot/addDoc/...) nhưng thực thi bằng Supabase
//  (Postgres + Realtime). Toàn bộ độ phức tạp migrate dồn vào file này.
//
//  Chỉ hỗ trợ đúng những thao tác mà ứng dụng thực sự dùng.
// =====================================================================
import { supabase } from './supabase';
import type { RealtimeChannel } from '@supabase/supabase-js';

// Marker thay cho Firestore instance
export const db = { __supabase: true } as const;

// ---- Timestamp: tương thích `instanceof Timestamp` + `.toDate()` ----
export class Timestamp {
  constructor(private readonly iso: string) {}
  toDate(): Date {
    return new Date(this.iso);
  }
  toMillis(): number {
    return new Date(this.iso).getTime();
  }
  get seconds(): number {
    return Math.floor(new Date(this.iso).getTime() / 1000);
  }
  static now(): Timestamp {
    return new Timestamp(new Date().toISOString());
  }
  static fromDate(d: Date): Timestamp {
    return new Timestamp(d.toISOString());
  }
}

// Sentinel cho serverTimestamp()
const SERVER_TS = Symbol('serverTimestamp');
export function serverTimestamp(): any {
  return SERVER_TS;
}

// Các trường được coi là timestamp → hydrate thành Timestamp khi đọc
const TS_FIELDS = new Set(['createdAt', 'updatedAt', 'timestamp']);

function hydrate(row: any): any {
  if (!row || typeof row !== 'object') return row;
  const out: any = { ...row };
  for (const k of TS_FIELDS) {
    if (typeof out[k] === 'string') out[k] = new Timestamp(out[k]);
  }
  return out;
}

function prepareWrite(data: any): any {
  const out: any = {};
  for (const k in data) {
    if (!Object.prototype.hasOwnProperty.call(data, k)) continue;
    const v = data[k];
    if (v === SERVER_TS) out[k] = new Date().toISOString();
    else if (v instanceof Timestamp) out[k] = v.toDate().toISOString();
    else if (v instanceof Date) out[k] = v.toISOString();
    else out[k] = v;
  }
  return out;
}

// ---------------------------- Refs ----------------------------
type ParentFilter = { col: string; val: any };

interface CollectionRef {
  __kind: 'collection';
  table: string;
  parent?: ParentFilter;
}
interface DocRef {
  __kind: 'doc';
  table: string;
  id: string;
  parent?: ParentFilter;
}
interface Constraint {
  type: 'where' | 'orderBy' | 'limit';
  field?: string;
  op?: string;
  value?: any;
  dir?: 'asc' | 'desc';
  n?: number;
}
interface QueryRef {
  __kind: 'query';
  table: string;
  parent?: ParentFilter;
  constraints: Constraint[];
}

// Ánh xạ subcollection 'replies' → bảng phẳng feedback_replies
function resolveCollection(path: string[]): CollectionRef {
  // path ví dụ: ['feedback_threads', '<id>', 'replies']
  if (
    path.length === 3 &&
    path[0] === 'feedback_threads' &&
    path[2] === 'replies'
  ) {
    return {
      __kind: 'collection',
      table: 'feedback_replies',
      parent: { col: 'thread_id', val: path[1] },
    };
  }
  if (path.length === 1) {
    return { __kind: 'collection', table: path[0] };
  }
  throw new Error(`[fireshim] Không hỗ trợ collection path: ${path.join('/')}`);
}

export function collection(_db: any, ...segments: string[]): CollectionRef {
  return resolveCollection(segments);
}

export function doc(dbOrColl: any, ...segments: string[]): DocRef {
  // doc(collectionRef) → tạo docRef mới với id tự sinh
  if (dbOrColl && dbOrColl.__kind === 'collection') {
    const coll = dbOrColl as CollectionRef;
    return {
      __kind: 'doc',
      table: coll.table,
      id: crypto.randomUUID(),
      parent: coll.parent,
    };
  }
  // doc(db, table, id) hoặc doc(db, table)
  if (segments.length === 2) {
    return { __kind: 'doc', table: segments[0], id: segments[1] };
  }
  if (segments.length === 1) {
    return { __kind: 'doc', table: segments[0], id: crypto.randomUUID() };
  }
  // doc trong subcollection (không dùng hiện tại)
  const coll = resolveCollection(segments.slice(0, -1));
  return {
    __kind: 'doc',
    table: coll.table,
    id: segments[segments.length - 1],
    parent: coll.parent,
  };
}

// -------------------------- Constraints --------------------------
export function where(field: string, op: string, value: any): Constraint {
  return { type: 'where', field, op, value };
}
export function orderBy(field: string, dir: 'asc' | 'desc' = 'asc'): Constraint {
  return { type: 'orderBy', field, dir };
}
export function limit(n: number): Constraint {
  return { type: 'limit', n };
}

export function query(
  ref: CollectionRef | QueryRef,
  ...constraints: Constraint[]
): QueryRef {
  const base: QueryRef =
    ref.__kind === 'query'
      ? ref
      : { __kind: 'query', table: ref.table, parent: ref.parent, constraints: [] };
  return { ...base, constraints: [...base.constraints, ...constraints] };
}

// ---------------------- Build & fetch ----------------------
function applyConstraints(builder: any, q: QueryRef) {
  let b = builder;
  if (q.parent) b = b.eq(q.parent.col, q.parent.val);
  for (const c of q.constraints) {
    if (c.type === 'where') {
      switch (c.op) {
        case '==': b = b.eq(c.field, c.value); break;
        case '!=': b = b.neq(c.field, c.value); break;
        case '<': b = b.lt(c.field, toComparable(c.value)); break;
        case '<=': b = b.lte(c.field, toComparable(c.value)); break;
        case '>': b = b.gt(c.field, toComparable(c.value)); break;
        case '>=': b = b.gte(c.field, toComparable(c.value)); break;
        default: throw new Error(`[fireshim] where op chưa hỗ trợ: ${c.op}`);
      }
    } else if (c.type === 'orderBy') {
      b = b.order(c.field, { ascending: c.dir !== 'desc' });
    } else if (c.type === 'limit') {
      b = b.limit(c.n);
    }
  }
  return b;
}

function toComparable(v: any): any {
  if (v instanceof Date) return v.toISOString();
  if (v instanceof Timestamp) return v.toDate().toISOString();
  return v;
}

function makeQuerySnapshot(rows: any[], table: string) {
  const docs = rows.map((r) => {
    const data = hydrate(r);
    const ref: DocRef = { __kind: 'doc', table, id: r.id };
    return { id: r.id as string, data: () => data, exists: () => true, ref };
  });
  return {
    docs,
    size: docs.length,
    empty: docs.length === 0,
    forEach: (cb: (d: any) => void) => docs.forEach(cb),
  };
}

async function fetchQuery(q: QueryRef) {
  const b = applyConstraints(supabase.from(q.table).select('*'), q);
  const { data, error } = await b;
  if (error) throw error;
  return makeQuerySnapshot(data ?? [], q.table);
}

async function fetchDoc(ref: DocRef) {
  const { data, error } = await supabase
    .from(ref.table)
    .select('*')
    .eq('id', ref.id)
    .maybeSingle();
  if (error) throw error;
  const exists = !!data;
  const hydrated = exists ? hydrate(data) : undefined;
  return {
    id: ref.id,
    exists: () => exists,
    data: () => hydrated,
  };
}

// ---------------------- onSnapshot (realtime) ----------------------
type NextFn = (snap: any) => void;
type ErrFn = (err: any) => void;

export function onSnapshot(
  ref: CollectionRef | QueryRef | DocRef,
  next: NextFn,
  error?: ErrFn
): () => void {
  let cancelled = false;
  let channel: RealtimeChannel | null = null;

  // Chuẩn hoá collection → query
  const target: QueryRef | DocRef =
    ref.__kind === 'collection'
      ? { __kind: 'query', table: ref.table, parent: ref.parent, constraints: [] }
      : ref;

  const run = async () => {
    try {
      const snap =
        target.__kind === 'doc'
          ? await fetchDoc(target)
          : await fetchQuery(target);
      if (!cancelled) next(snap);
    } catch (e) {
      if (!cancelled && error) error(e);
      else if (!cancelled) console.error('[fireshim] onSnapshot error:', e);
    }
  };

  // Lần đầu: lấy dữ liệu ngay
  run();

  // Đăng ký realtime; mọi thay đổi → lấy lại qua PostgREST (được RLS lọc)
  const table = target.table;
  const filter =
    target.__kind === 'doc'
      ? `id=eq.${target.id}`
      : target.parent
      ? `${target.parent.col}=eq.${target.parent.val}`
      : undefined;

  channel = supabase
    .channel(`rt-${table}-${Math.random().toString(36).slice(2)}`)
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table, ...(filter ? { filter } : {}) },
      () => run()
    )
    .subscribe();

  return () => {
    cancelled = true;
    if (channel) supabase.removeChannel(channel);
  };
}

// ---------------------- Writes ----------------------
export async function addDoc(ref: CollectionRef, data: any): Promise<{ id: string }> {
  const payload = prepareWrite(data);
  if (ref.parent) payload[ref.parent.col] = ref.parent.val;
  const { data: row, error } = await supabase
    .from(ref.table)
    .insert(payload)
    .select('id')
    .single();
  if (error) throw error;
  return { id: row.id };
}

export async function setDoc(
  ref: DocRef,
  data: any,
  _opts?: { merge?: boolean }
): Promise<void> {
  const payload = prepareWrite(data);
  payload.id = ref.id;
  const { error } = await supabase.from(ref.table).upsert(payload);
  if (error) throw error;
}

export async function updateDoc(ref: DocRef, data: any): Promise<void> {
  const payload = prepareWrite(data);
  const { error } = await supabase.from(ref.table).update(payload).eq('id', ref.id);
  if (error) throw error;
}

export async function deleteDoc(ref: DocRef): Promise<void> {
  const { error } = await supabase.from(ref.table).delete().eq('id', ref.id);
  if (error) throw error;
}

export async function getDocs(q: QueryRef | CollectionRef) {
  const query_ =
    q.__kind === 'collection'
      ? { __kind: 'query' as const, table: q.table, parent: q.parent, constraints: [] }
      : q;
  return fetchQuery(query_);
}

export async function getDocFromServer(ref: DocRef) {
  return fetchDoc(ref);
}

// ---------------------- writeBatch ----------------------
type BatchOp =
  | { type: 'set'; ref: DocRef; data: any }
  | { type: 'update'; ref: DocRef; data: any }
  | { type: 'delete'; ref: DocRef };

export function writeBatch(_db?: any) {
  const ops: BatchOp[] = [];
  return {
    set(ref: DocRef, data: any) {
      ops.push({ type: 'set', ref, data });
    },
    update(ref: DocRef, data: any) {
      ops.push({ type: 'update', ref, data });
    },
    delete(ref: DocRef) {
      ops.push({ type: 'delete', ref });
    },
    async commit() {
      for (const op of ops) {
        if (op.type === 'set') await setDoc(op.ref, op.data);
        else if (op.type === 'update') await updateDoc(op.ref, op.data);
        else await deleteDoc(op.ref);
      }
    },
  };
}
