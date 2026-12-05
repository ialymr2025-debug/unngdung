// Nhóm thảo luận gắn vào mục của Cổng thông tin (bảng discussion_* — xem supabase/sql/discussion-groups.sql).
// Quyền thật do RLS trên Supabase thực thi; ở đây chỉ để ẩn/hiện giao diện.
import { useEffect, useSyncExternalStore } from 'react';
import { supabase } from './supabase';
import { deleteDiscussionMessage, discussionFileUrl, uploadDiscussionFile } from '../services/onedriveUpload';

export type SlotInfo = { slot: string; groupId: string; name: string; isMember: boolean; memberCount: number };
export type Member = { email: string; name: string | null; added_at: string };
export type Message = {
  id: string; group_id: string; sender_id: string; sender_email: string; sender_name: string | null; body: string | null; created_at: string;
  file_path?: string | null; file_name?: string | null; file_type?: 'image' | 'file' | null; file_size?: number | null;
};
export type DirectoryUser = { email: string; full_name: string | null; title: string | null };

export const MAX_MESSAGE = 4000;

// ---- Tệp đính kèm: lưu trên OneDrive (thư mục "41. Dung Chung VHIALY/Thảo luận/<nhóm>"), file_path = "od:<id tệp>".
// Tin cũ gửi trước đó nằm trong bucket Supabase discussion-files vẫn xem được.
export const FILE_BUCKET = 'discussion-files';
export const MAX_FILE_BYTES = 100 * 1024 * 1024;
const IMAGE_EXT = ['jpg', 'jpeg', 'png', 'gif', 'webp'];
// Không cho tệp chạy được / hiển thị như trang web (exe, html, svg…)
const FILE_EXT = [...IMAGE_EXT, 'heic', 'pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'txt', 'csv', 'zip', 'rar', '7z', 'dwg', 'mp4', 'mov'];
export const FILE_ACCEPT = FILE_EXT.map((e) => `.${e}`).join(',');
export const fileExt = (name: string) => (name.split('.').pop() || '').toLowerCase();
export const isImageName = (name: string) => IMAGE_EXT.includes(fileExt(name));
/** Lỗi nếu tệp không được phép gửi, null nếu hợp lệ. */
export function checkFile(f: File): string | null {
  if (!FILE_EXT.includes(fileExt(f.name))) return `Không gửi được tệp .${fileExt(f.name) || '?'} (cho phép: ảnh, PDF, Word, Excel, PowerPoint, nén, CAD, video).`;
  if (f.size <= 0) return 'Tệp rỗng.';
  if (f.size > MAX_FILE_BYTES) return `Tệp quá lớn (tối đa ${MAX_FILE_BYTES / 1024 / 1024} MB).`;
  return null;
}
export const fmtSize = (b?: number | null) => (!b ? '' : b < 1024 * 1024 ? `${Math.max(1, Math.round(b / 1024))} KB` : `${(b / 1024 / 1024).toFixed(1)} MB`);

// Link tạm thời (~1 giờ), nhớ lại để không xin lại mỗi lần vẽ.
const urlCache = new Map<string, { url: string; exp: number }>();
export async function fileUrl(m: Pick<Message, 'id' | 'file_path' | 'file_name'>, download = false) {
  const path = m.file_path || '';
  const key = `${path}|${download}`;
  const hit = urlCache.get(key);
  if (hit && hit.exp > Date.now()) return hit.url;
  let url: string;
  if (path.startsWith('od:')) {
    url = (await discussionFileUrl(m.id)).url; // máy chủ kiểm tra thành viên rồi trả link OneDrive tạm thời
  } else {
    const { data, error } = await supabase.storage.from(FILE_BUCKET).createSignedUrl(path, 3600, download ? { download: m.file_name || 'tep' } : undefined);
    if (error || !data) throw new Error('Không mở được tệp (có thể đã bị xoá).');
    url = data.signedUrl;
  }
  urlCache.set(key, { url, exp: Date.now() + 45 * 60000 });
  return url;
}
const PAGE = 200;

/** Vị trí của một mục trong cổng: id đầu mục + nhánh tên mục (bỏ khoảng trắng thừa, chuẩn NFC). */
export function slotKey(cardId: string, path: string[]) {
  return `${cardId}|${path.map((p) => p.normalize('NFC').replace(/\s+/g, ' ').trim()).join(' › ')}`.slice(0, 400);
}

// ---- Danh sách mục có nhóm + quyền admin: tải một lần, dùng chung cho mọi dòng mục con ----
type State = { slots: Map<string, SlotInfo>; isAdmin: boolean; ready: boolean; unavailable: boolean };
let state: State = { slots: new Map(), isAdmin: false, ready: false, unavailable: false };
const listeners = new Set<() => void>();
let loading: Promise<void> | null = null;
const emit = () => listeners.forEach((l) => l());

export function refreshSlots() {
  loading = (async () => {
    const [slots, admin] = await Promise.all([supabase.rpc('discussion_slots'), supabase.rpc('is_admin')]);
    const map = new Map<string, SlotInfo>();
    for (const r of (slots.data || []) as { slot: string; group_id: string; name: string; is_member: boolean; member_count: number }[]) {
      map.set(r.slot, { slot: r.slot, groupId: r.group_id, name: r.name, isMember: r.is_member, memberCount: r.member_count });
    }
    // Chưa chạy SQL tạo bảng thì hàm không tồn tại -> ẩn tính năng thay vì báo lỗi trên mọi dòng.
    state = { slots: map, isAdmin: admin.data === true, ready: true, unavailable: !!slots.error };
    emit();
  })().catch(() => { state = { ...state, ready: true, unavailable: true }; emit(); });
  return loading;
}

export function useDiscussionSlots() {
  useEffect(() => { if (!loading) refreshSlots(); }, []);
  return useSyncExternalStore((l) => { listeners.add(l); return () => { listeners.delete(l); }; }, () => state, () => state);
}

// ---- Nhóm & thành viên (chỉ admin ghi được) ----
const errMsg = (e: { message?: string } | null) => (e?.message || 'Lỗi không rõ').replace(/^new row violates row-level security policy.*/i, 'Bạn không có quyền thực hiện thao tác này.');
const check = <T,>(r: { data: T; error: { message?: string } | null }) => { if (r.error) throw new Error(errMsg(r.error)); return r.data; };

export async function createGroup(slot: string, name: string, me: { email: string; name: string | null }) {
  const g = check(await supabase.from('discussion_groups').insert({ slot, name: name.slice(0, 120), created_by: me.email }).select('id').single()) as { id: string };
  // Người tạo nhóm vào nhóm luôn để đọc / gửi được.
  check(await supabase.from('discussion_members').insert({ group_id: g.id, email: me.email.toLowerCase(), name: me.name, added_by: me.email }));
  await refreshSlots();
  return g.id;
}

export async function renameGroup(groupId: string, name: string) {
  check(await supabase.from('discussion_groups').update({ name: name.slice(0, 120) }).eq('id', groupId));
  await refreshSlots();
}

export async function deleteGroup(groupId: string) {
  check(await supabase.from('discussion_groups').delete().eq('id', groupId));
  await refreshSlots();
}

export async function listMembers(groupId: string) {
  return check(await supabase.from('discussion_members').select('email,name,added_at').eq('group_id', groupId).order('added_at').limit(500)) as Member[];
}

export async function addMember(groupId: string, email: string, name: string | null, by: string) {
  check(await supabase.from('discussion_members').insert({ group_id: groupId, email: email.trim().toLowerCase(), name, added_by: by }));
  refreshSlots();
}

export async function removeMember(groupId: string, email: string) {
  const rows = check(await supabase.from('discussion_members').delete().eq('group_id', groupId).eq('email', email).select('email')) as unknown[];
  if (!rows?.length) throw new Error('Không xoá được (không có quyền hoặc người này không còn trong nhóm).');
  refreshSlots();
}

/** Danh bạ để chọn người (chỉ admin; người khác trả rỗng). */
export async function userDirectory(): Promise<DirectoryUser[]> {
  const r = await supabase.rpc('user_directory');
  return r.error ? [] : ((r.data || []) as DirectoryUser[]);
}

// ---- Tin nhắn ----
export async function listMessages(groupId: string) {
  const rows = check(await supabase.from('discussion_messages').select('*').eq('group_id', groupId).order('created_at', { ascending: false }).limit(PAGE)) as Message[];
  return rows.reverse();
}

export async function sendMessage(groupId: string, body: string, me: { uid: string; email: string; name: string | null }, file?: File | null, onProgress?: (f: number) => void) {
  const text = body.trim().slice(0, MAX_MESSAGE);
  if (!text && !file) return;
  let fileRow: Partial<Message> = {};
  if (file) {
    const bad = checkFile(file);
    if (bad) throw new Error(bad);
    const up = await uploadDiscussionFile(groupId, file, onProgress || (() => {}));
    fileRow = { file_path: `od:${up.itemId}`, file_name: up.name.slice(0, 200), file_type: isImageName(file.name) ? 'image' : 'file', file_size: file.size };
  }
  const r = await supabase.from('discussion_messages').insert({ group_id: groupId, sender_id: me.uid, sender_email: me.email, sender_name: me.name, body: text || null, ...fileRow });
  if (r.error) throw new Error(errMsg(r.error));
}

export async function deleteMessage(m: Pick<Message, 'id' | 'file_path'>) {
  // Tệp trên OneDrive: máy chủ xoá tin và chuyển tệp vào Thùng rác OneDrive.
  if (m.file_path?.startsWith('od:')) { await deleteDiscussionMessage(m.id); return; }
  const rows = check(await supabase.from('discussion_messages').delete().eq('id', m.id).select('id')) as unknown[];
  if (!rows?.length) throw new Error('Không xoá được tin nhắn này.');
  if (m.file_path) supabase.storage.from(FILE_BUCKET).remove([m.file_path]).catch(() => {});
}

/** Nghe tin nhắn mới / bị xoá của nhóm (Realtime lọc theo RLS). Trả hàm huỷ. */
export function subscribeMessages(groupId: string, onChange: () => void) {
  const ch = supabase
    .channel(`discussion-${groupId}`)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'discussion_messages', filter: `group_id=eq.${groupId}` }, onChange)
    .subscribe();
  return () => { supabase.removeChannel(ch); };
}

// ---- Tin chưa đọc (bảng discussion_reads + hàm discussion_unread — xem supabase/sql/discussion-unread.sql) ----
export type Unread = {
  groupId: string; slot: string; name: string; unread: number;
  lastAt: string | null; lastSender: string | null; lastBody: string | null; lastFile: string | null;
};
type UnreadState = { list: Unread[]; total: number; ready: boolean };
let unreadState: UnreadState = { list: [], total: 0, ready: false };
const unreadListeners = new Set<() => void>();
let unreadStarted = false;
let unreadTimer: ReturnType<typeof setTimeout> | null = null;
/** Nhóm đang mở trong khung thảo luận (tin mới ở nhóm này coi như đã đọc, không báo). */
export let activeGroupId: string | null = null;
export const setActiveGroup = (id: string | null) => { activeGroupId = id; };

export async function refreshUnread() {
  const r = await supabase.rpc('discussion_unread');
  if (r.error) { unreadState = { list: [], total: 0, ready: true }; unreadListeners.forEach((l) => l()); return; }
  const list = ((r.data || []) as { group_id: string; slot: string; name: string; unread: number; last_at: string | null; last_sender: string | null; last_body: string | null; last_file: string | null }[])
    .map((x) => ({ groupId: x.group_id, slot: x.slot, name: x.name, unread: x.group_id === activeGroupId ? 0 : x.unread, lastAt: x.last_at, lastSender: x.last_sender, lastBody: x.last_body, lastFile: x.last_file }))
    .sort((a, b) => (b.lastAt || '').localeCompare(a.lastAt || ''));
  unreadState = { list, total: list.reduce((a, x) => a + x.unread, 0), ready: true };
  unreadListeners.forEach((l) => l());
}
// Gom nhiều sự kiện liền nhau thành một lần hỏi lại.
const refreshSoon = () => { if (unreadTimer) clearTimeout(unreadTimer); unreadTimer = setTimeout(() => { refreshUnread(); }, 700); };

/** Bắt đầu theo dõi tin chưa đọc (một lần cho cả ứng dụng): Realtime + hỏi lại mỗi phút làm dự phòng. */
function startUnread() {
  if (unreadStarted) return;
  unreadStarted = true;
  refreshUnread();
  // Realtime lọc theo RLS: chỉ nhận tin của nhóm mình là thành viên.
  supabase.channel('discussion-unread')
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'discussion_messages' }, refreshSoon)
    .subscribe();
  setInterval(() => { if (document.visibilityState === 'visible') refreshUnread(); }, 60000);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') refreshSoon(); });
}

export function useDiscussionUnread() {
  useEffect(() => { startUnread(); }, []);
  return useSyncExternalStore((l) => { unreadListeners.add(l); return () => { unreadListeners.delete(l); }; }, () => unreadState, () => unreadState);
}

export async function markRead(groupId: string) {
  await supabase.rpc('mark_discussion_read', { gid: groupId });
  // Cập nhật ngay trên máy mình, không chờ hỏi lại.
  const list = unreadState.list.map((x) => (x.groupId === groupId ? { ...x, unread: 0 } : x));
  unreadState = { ...unreadState, list, total: list.reduce((a, x) => a + x.unread, 0) };
  unreadListeners.forEach((l) => l());
}
