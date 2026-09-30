// Người dùng nội bộ và các tiện ích đăng nhập.
import type { User } from '@supabase/supabase-js';

// Kiểu người dùng nội bộ (thay cho firebase User) — giữ đúng các trường giao diện đang đọc.
export type AppUser = {
  uid: string;
  email: string | null;
  displayName: string | null;
  photoURL: string | null;
  fullName: string | null;   // Họ tên
  title: string | null;      // Chức danh
  team: string | null;       // Kíp
};

export function mapSupabaseUser(u: User | null | undefined): AppUser | null {
  if (!u) return null;
  const meta = u.user_metadata || {};
  const username = u.email ? u.email.split('@')[0] : null;
  return {
    uid: u.id,
    email: u.email ?? meta.email ?? null,
    displayName: meta.full_name || meta.name || username,
    photoURL: meta.avatar_url || meta.picture || null,
    fullName: meta.full_name || meta.name || null,
    title: meta.title || null,
    team: meta.team || null,
  };
}

// Đăng nhập bằng TÊN ĐĂNG NHẬP (không dùng email thật). Nội bộ, username được
// ánh xạ thành <username>@ialy.local để dùng Supabase Auth — người dùng không
// bao giờ thấy hay cần nhập email.
export const LOGIN_DOMAIN = 'ialy.local';
export const usernameToEmail = (u: string) => `${u.trim().toLowerCase()}@${LOGIN_DOMAIN}`;
export const displayUsername = (email: string | null | undefined) =>
  (email || '').replace(new RegExp(`@${LOGIN_DOMAIN}$`), '');

// Phao bootstrap quyền admin khi bảng `admins` trên Supabase chưa có dữ liệu.
export const ADMIN_EMAILS = ['admin@ialy.local'];

// ---------------------------------------------------------------------------
//  KHOÁ TẠM THỜI KHI NHẬP SAI MẬT KHẨU
//  Sai 5 lần liên tiếp thì khoá 10 phút, tính riêng cho từng tên đăng nhập.
//  Bộ đếm chính nằm ở Edge Function `login-guard` (phía máy chủ); bộ đếm ở
//  localStorage dưới đây chỉ là lớp phụ khi hàm đó chưa được deploy.
// ---------------------------------------------------------------------------
// LƯU Ý: Supabase có thể tự đặt slug khác với tên hiển thị — phải điền đúng slug.
export const LOGIN_GUARD_FN = 'login-guard';
export const MAX_LOGIN_FAILS = 5;
export const LOCK_MINUTES = 10;

export type LockState = { fails: number; until: number };

const lockKey = (u: string) => `ialy.lock.${u.trim().toLowerCase()}`;

export const readLock = (u: string): LockState => {
  try {
    const raw = localStorage.getItem(lockKey(u));
    if (!raw) return { fails: 0, until: 0 };
    const v = JSON.parse(raw);
    return { fails: Number(v.fails) || 0, until: Number(v.until) || 0 };
  } catch { return { fails: 0, until: 0 }; }
};

export const writeLock = (u: string, v: LockState) => {
  try { localStorage.setItem(lockKey(u), JSON.stringify(v)); } catch { /* bỏ qua */ }
};

export const clearLock = (u: string) => {
  try { localStorage.removeItem(lockKey(u)); } catch { /* bỏ qua */ }
};

// "9 phút 5 giây" — để hiện đồng hồ đếm ngược cho dễ hiểu.
export const fmtRemain = (ms: number) => {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(total / 60);
  const sec = total % 60;
  return m > 0 ? `${m} phút ${sec} giây` : `${sec} giây`;
};
