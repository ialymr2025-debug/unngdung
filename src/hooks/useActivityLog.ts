// Nhật ký hoạt động (bảng activity_logs) và xử lý khi người dùng mở liên kết ngoài.
import { useCallback, useEffect, useRef } from 'react';
import { supabase } from '../lib/supabase';
import type { AppUser } from '../lib/auth';

export type LogActivity = (action: string, details: string) => void;

const DUPLICATE_WINDOW_MS = 1500;
const LTC_FALLBACK_URL = 'https://ltc.pxvhialy.vn';
// Nhận diện app lịch trực ca theo ĐỊA CHỈ ĐÍCH (mục portal lưu trong DB nên
// không gắn cờ được). Bắt cả tên miền cũ lẫn mới.
const LTC_HOST = /(^|\.)ltc\.pxvhialy\.vn$|(^|\.)truccavanhanhialy\.vercel\.app$/i;

const hostOf = (url: string) => { try { return new URL(url).hostname.toLowerCase(); } catch { return ''; } };
const openNewTab = (url: string) => window.open(url, '_blank', 'noopener,noreferrer');

/**
 * Mở tab mới NGAY lúc bấm (trình duyệt chỉ cho mở tab trong lúc người dùng vừa bấm; đợi máy chủ trả lời
 * xong mới mở thì bị chặn hoặc trễ), hiện "Đang mở…", rồi go(url) chuyển tab sang trang đích.
 * Không mở được tab (bị chặn) thì go() mở theo cách thường.
 */
function openPendingTab(title: string) {
  const w = window.open('', '_blank');
  if (w) {
    try {
      w.opener = null; // trang đích không điều khiển ngược được tab này
      w.document.title = title;
      w.document.body.innerHTML = '<div style="font:15px system-ui,sans-serif;color:#586476;display:flex;align-items:center;justify-content:center;height:90vh">Đang mở ' + title + '…</div>';
    } catch { /* không ghi được nội dung tạm thì thôi */ }
  }
  return (url: string) => {
    if (w && !w.closed) w.location.replace(url);
    else openNewTab(url);
  };
}

/**
 * Trả về logActivity(action, details). Kèm theo:
 *  - tự ghi "Đăng nhập" (khi markFreshLogin() được gọi trước đó) hoặc "Truy cập" (khôi phục phiên);
 *  - bắt mọi <a target="_blank"> trong app: SSO sang app Soát lỗi / Lịch trực ca, còn lại ghi "Xem file".
 */
export function useActivityLog(user: AppUser | null) {
  const logActivity: LogActivity = useCallback(async (action, details) => {
    if (!user) return;
    // Lấy userId từ phiên hiện tại để luôn khớp auth.uid() (điều kiện RLS logs_insert).
    const { data: sess } = await supabase.auth.getSession();
    const uid = sess?.session?.user?.id;
    if (!uid) return;
    const payload = {
      userId: uid,
      userEmail: user.email,
      userName: user.displayName || user.email?.split('@')[0],
      action: action.slice(0, 100),
      details: details.slice(0, 500),
    };
    // Ghi TRỰC TIẾP, không .select() đọc lại: policy đọc activity_logs chỉ dành
    // cho admin, đọc lại sẽ làm INSERT của người dùng thường bị RLS chặn.
    for (let attempt = 0; attempt < 2; attempt++) {
      const { error } = await supabase.from('activity_logs').insert(payload);
      if (!error) return;
      // Thử lại một lần: token có thể vừa được cấp ngay sau đăng nhập.
      if (attempt === 0) await new Promise((r) => setTimeout(r, 800));
      else console.warn('Bỏ qua ghi nhật ký hoạt động:', error.message);
    }
  }, [user]);

  // ---- "Đăng nhập" vs "Truy cập" --------------------------------------------
  const freshLoginRef = useRef(false);
  const loggedUidRef = useRef<string | null>(null);
  useEffect(() => {
    if (!user) { loggedUidRef.current = null; return; }   // đăng xuất: tài khoản kế tiếp vẫn được ghi
    if (loggedUidRef.current === user.uid) return;
    loggedUidRef.current = user.uid;
    if (freshLoginRef.current) {
      freshLoginRef.current = false;
      logActivity('Đăng nhập', `Đăng nhập vào cổng (${user.email || 'không rõ'})`);
    } else {
      logActivity('Truy cập', 'Truy cập ứng dụng (Khôi phục phiên đăng nhập)');
    }
  }, [user, logActivity]);

  // ---- Mở liên kết ngoài -----------------------------------------------------
  // Bắt ở cấp document (capture) để bao trọn mọi thẻ <a target="_blank"> mà không
  // phải luồn logActivity qua từng component con.
  const lastOpenRef = useRef({ href: '', at: 0 });
  useEffect(() => {
    if (!user) return;
    const soatLoiHost = hostOf((import.meta.env.VITE_SOATLOI_URL || '').trim());

    const onDocClick = async (e: MouseEvent) => {
      const a = (e.target as HTMLElement | null)?.closest?.('a[target="_blank"]') as HTMLAnchorElement | null;
      if (!a) return;
      const linkHost = hostOf(a.href);

      // SSO sang app Soát lỗi phiếu công tác: máy chủ xác nhận phiên rồi cấp
      // "vé" ký sẵn, sống 60 giây (app đích không dùng Supabase).
      if (soatLoiHost && linkHost === soatLoiHost) {
        e.preventDefault(); // không stopPropagation: để onClick của mục vẫn ghi "Đề xuất"
        logActivity('Xem file', 'Mở ứng dụng Soát lỗi phiếu công tác');
        try {
          const { data: sess } = await supabase.auth.getSession();
          const r = await fetch('/api/sso/soatloi', {
            method: 'POST',
            headers: { Authorization: `Bearer ${sess?.session?.access_token || ''}` },
          });
          const data = await r.json();
          if (data.ok && data.url) { openNewTab(data.url); return; }
          console.error('SSO Soát lỗi thất bại:', data.error || `HTTP ${r.status}`);
        } catch (err) {
          console.error('SSO Soát lỗi không gọi được:', err);
        }
        openNewTab(a.href); // vẫn mở trang, app đích sẽ báo cần đăng nhập
        return;
      }

      // SSO sang app Lịch trực ca: xin URL đăng nhập một lần từ máy chủ.
      if (a.getAttribute('href') === 'sso:ltc' || LTC_HOST.test(linkHost)) {
        e.preventDefault(); // không stopPropagation: để onClick của mục vẫn ghi "Đề xuất"
        const go = openPendingTab('Lịch trực ca');
        try {
          const r = await fetch('/api/sso/ltc');
          const data = await r.json();
          if (data.ok && data.url) { go(data.url); return; }
          // Vẫn mở được trang nhưng phải đăng nhập tay; in lý do để biết SSO hỏng ở đâu.
          console.error('SSO ltc thất bại:', data.error || `HTTP ${r.status}`);
        } catch (err) {
          console.error('SSO ltc không gọi được:', err);
        }
        go(LTC_FALLBACK_URL);
        return;
      }

      const href = a.href || '';
      if (!href || href.startsWith('javascript:')) return;
      // Bỏ qua trùng lặp (một số thao tác phát sinh nhiều sự kiện).
      const now = Date.now();
      if (lastOpenRef.current.href === href && now - lastOpenRef.current.at < DUPLICATE_WINDOW_MS) return;
      lastOpenRef.current = { href, at: now };
      const label = (a.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 90) || href;
      logActivity('Xem file', `Mở tài liệu/liên kết: ${label}`);
    };

    document.addEventListener('click', onDocClick, true);
    return () => document.removeEventListener('click', onDocClick, true);
  }, [user, logActivity]);

  const markFreshLogin = useCallback(() => { freshLoginRef.current = true; }, []);
  return { logActivity, markFreshLogin };
}
