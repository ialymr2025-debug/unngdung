// Mốc "đã đọc" của từng góp ý theo từng người. Lưu ở bảng user_prefs (đồng bộ giữa các thiết bị);
// chưa có bảng hoặc lỗi thì lưu trong trình duyệt.
import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from '../lib/supabase';

const PREF_KEY = 'feedback-read';
const MAX_ITEMS = 200;
type Reads = Record<string, number>; // 8 ký tự đầu của id → giây

const short = (id: string) => String(id).slice(0, 8);
const lsKey = (uid: string) => `ialy.feedbackRead.${uid}`;

function clean(v: unknown): Reads {
  const out: Reads = {};
  if (v && typeof v === 'object') for (const [k, n] of Object.entries(v)) if (typeof n === 'number' && Number.isFinite(n)) out[k] = n;
  return out;
}
function merge(a: Reads, b: Reads): Reads {
  const out = { ...a };
  for (const [k, n] of Object.entries(b)) out[k] = Math.max(out[k] || 0, n);
  return out;
}
/** Chỉ giữ các mốc gần nhất để không vượt giới hạn kích thước của bảng. */
const trim = (r: Reads): Reads => Object.fromEntries(Object.entries(r).sort((a, b) => b[1] - a[1]).slice(0, MAX_ITEMS));

function readLocal(uid: string | null): Reads {
  if (!uid) return {};
  try { return clean(JSON.parse(localStorage.getItem(lsKey(uid)) || '{}')); } catch { return {}; }
}

export function useFeedbackReads(uid: string | null) {
  const [reads, setReads] = useState<Reads>(() => readLocal(uid));
  const [ready, setReady] = useState(false);
  const ref = useRef(reads);
  const apply = useCallback((r: Reads) => { ref.current = r; setReads(r); }, []);

  useEffect(() => {
    apply(readLocal(uid));
    setReady(false);
    if (!uid) return;
    let off = false;
    supabase.from('user_prefs').select('value').eq('user_id', uid).eq('key', PREF_KEY).maybeSingle()
      .then(({ data, error }) => {
        if (off) return;
        if (!error && data?.value) apply(merge(ref.current, clean(data.value)));
        setReady(true);
      });
    return () => { off = true; };
  }, [uid, apply]);

  /** Đánh dấu một góp ý đã đọc tới thời điểm at (mili giây). */
  const markRead = useCallback((id: string, at: number) => {
    if (!uid) return;
    const sec = Math.ceil(at / 1000);
    if ((ref.current[short(id)] || 0) >= sec) return;
    const next = trim(merge(ref.current, { [short(id)]: sec }));
    apply(next);
    try { localStorage.setItem(lsKey(uid), JSON.stringify(next)); } catch { /* bỏ qua */ }
    supabase.from('user_prefs')
      .upsert({ user_id: uid, key: PREF_KEY, value: next, updated_at: new Date().toISOString() }, { onConflict: 'user_id,key' })
      .then(({ error }) => { if (error) console.warn('[feedback-read] chưa lưu được lên máy chủ:', error.message); });
  }, [uid, apply]);

  const readAt = useCallback((id: string) => (reads[short(id)] || 0) * 1000, [reads]);
  return { ready, readAt, markRead };
}
