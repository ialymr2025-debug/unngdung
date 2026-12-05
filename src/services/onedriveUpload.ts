// Tải file lên OneDrive qua máy chủ (server/routes/onedrive.ts): máy chủ cấp "phiên
// tải lên" của Microsoft, trình duyệt gửi file thẳng tới đó theo từng phần.
import { useSyncExternalStore } from 'react';
import { supabase } from '../lib/supabase';

export type OneDriveStatus = {
  configured: boolean;
  connected: boolean;
  isAdmin: boolean;
  maxBytes?: number;
  account?: string;
  updatedAt?: string;
};

// Mỗi phần phải là bội số của 320 KiB (yêu cầu của OneDrive).
const CHUNK_BYTES = 320 * 1024 * 16; // 5 MiB

/** Link thư mục OneDrive (/:f:/r/personal/… hoặc onedrive.aspx?id=…) mới có nút tải lên — khớp với máy chủ. */
export const isUploadableFolder = (href?: string) =>
  !!href && /^https:\/\/[a-z0-9-]+\.sharepoint\.com\/(:f:\/r\/personal\/|personal\/[^/]+\/_layouts\/15\/onedrive\.aspx\?(.*&)?id=)/i.test(href);

async function authHeaders(): Promise<Record<string, string>> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new Error('Phiên đăng nhập đã hết, hãy đăng nhập lại');
  return { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };
}

async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(path, { ...init, headers: { ...(await authHeaders()), ...(init.headers || {}) } });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Lỗi máy chủ (${res.status})`);
  return data as T;
}

// ---- Trạng thái kết nối (dùng chung cho mọi nút tải lên) --------------------

let status: OneDriveStatus | null = null;
let loading: Promise<void> | null = null;
const listeners = new Set<() => void>();

export function refreshOneDriveStatus() {
  loading = api<OneDriveStatus>('/api/onedrive/status')
    .then((s) => { status = s; })
    .catch(() => { status = { configured: false, connected: false, isAdmin: false }; })
    .finally(() => { loading = null; listeners.forEach((f) => f()); });
  return loading;
}

// Đổi tài khoản thì quyền admin/kết nối có thể khác — tải lại trạng thái.
supabase.auth.onAuthStateChange((event) => {
  if (event !== 'SIGNED_IN' && event !== 'SIGNED_OUT') return;
  status = null;
  if (listeners.size && event === 'SIGNED_IN') refreshOneDriveStatus();
  else listeners.forEach((f) => f());
});

function subscribe(f: () => void) {
  listeners.add(f);
  if (!status && !loading) refreshOneDriveStatus();
  return () => { listeners.delete(f); };
}

export function useOneDriveStatus(): OneDriveStatus | null {
  return useSyncExternalStore(subscribe, () => status, () => status);
}

export const connectOneDrive = () => api<{ url: string }>('/api/onedrive/connect', { method: 'POST' });
export const disconnectOneDrive = () => api<{ ok: true }>('/api/onedrive/disconnect', { method: 'POST' });

// ---- Tải lên -------------------------------------------------------------------

/** Tải một file vào thư mục `folderHref` của mục `itemId`. Trả về tên file đã lưu. */
export async function uploadToOneDrive(
  file: File,
  itemId: string,
  folderHref: string,
  onProgress: (fraction: number) => void,
  signal?: AbortSignal,
): Promise<string> {
  const { uploadUrl, name } = await api<{ uploadUrl: string; name: string }>('/api/onedrive/upload-session', {
    method: 'POST',
    body: JSON.stringify({ itemId, folderHref, fileName: file.name, size: file.size }),
    signal,
  });

  await putChunks(uploadUrl, file, onProgress, signal);
  return name;
}

/** Gửi tệp tới phiên tải lên của OneDrive theo từng phần 5 MiB; trả về thông tin tệp OneDrive tạo xong (phần cuối). */
async function putChunks(uploadUrl: string, file: File, onProgress: (fraction: number) => void, signal?: AbortSignal): Promise<{ id?: string; name?: string }> {
  let last: { id?: string; name?: string } = {};
  try {
    for (let start = 0; start < file.size; start += CHUNK_BYTES) {
      const end = Math.min(start + CHUNK_BYTES, file.size);
      let res: Response | null = null;
      // Mỗi phần thử lại tối đa 3 lần khi mạng chập chờn.
      for (let attempt = 0; attempt < 3; attempt++) {
        try {
          res = await fetch(uploadUrl, {
            method: 'PUT',
            headers: { 'Content-Range': `bytes ${start}-${end - 1}/${file.size}` },
            body: file.slice(start, end),
            signal,
          });
          if (res.ok || res.status < 500) break;
        } catch (e) {
          if (signal?.aborted || attempt === 2) throw e;
        }
        await new Promise((r) => setTimeout(r, 1000 * (attempt + 1)));
      }
      if (!res || !res.ok) throw new Error(`OneDrive từ chối phần tệp (${res?.status ?? 'mạng'})`);
      if (end >= file.size) last = await res.json().catch(() => ({}));
      onProgress(end / file.size);
    }
  } catch (e) {
    // Huỷ phiên dở dang để OneDrive không giữ phần đã tải.
    fetch(uploadUrl, { method: 'DELETE' }).catch(() => {});
    throw e;
  }
  return last;
}

/** Tệp gửi trong Nhóm thảo luận: lưu vào OneDrive (thư mục Thảo luận của nhóm). Trả id tệp OneDrive. */
export async function uploadDiscussionFile(groupId: string, file: File, onProgress: (fraction: number) => void): Promise<{ itemId: string; name: string }> {
  const { uploadUrl, name } = await api<{ uploadUrl: string; name: string }>('/api/discussion/upload-session', {
    method: 'POST',
    body: JSON.stringify({ groupId, fileName: file.name, size: file.size }),
  });
  const item = await putChunks(uploadUrl, file, onProgress);
  if (!item.id) throw new Error('OneDrive không trả về tệp đã lưu');
  return { itemId: item.id, name: item.name || name };
}

/** Link xem / tải tạm thời của tệp nhóm (máy chủ kiểm tra thành viên). */
export const discussionFileUrl = (messageId: string) => api<{ url: string; name: string }>(`/api/discussion/file/${messageId}`);
/** Xoá tin nhắn kèm tệp trên OneDrive (người gửi hoặc admin). */
export const deleteDiscussionMessage = (messageId: string) => api<{ ok: true }>(`/api/discussion/message/${messageId}`, { method: 'DELETE' });

// ---- Tìm file trong thư mục dùng chung trên OneDrive ---------------------------

export type OneDriveHit = { name: string; url: string; folder: boolean; modified: string | null; parent: string };

export async function searchOneDrive(q: string, signal?: AbortSignal): Promise<OneDriveHit[]> {
  const res = await fetch(`/api/onedrive/search?q=${encodeURIComponent(q.normalize('NFC'))}`, { headers: await authHeaders(), signal });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Lỗi máy chủ (${res.status})`);
  return (data.items || []) as OneDriveHit[];
}
