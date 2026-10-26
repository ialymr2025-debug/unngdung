import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import { supabase } from './lib/supabase';

async function withApiAuth(input: RequestInfo | URL, init?: RequestInit): Promise<RequestInit | undefined> {
  try {
    const raw = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    const url = new URL(raw, window.location.href);
    if (url.origin !== window.location.origin || !url.pathname.startsWith('/api/')) return init;
    const headers = new Headers(init?.headers || (input instanceof Request ? input.headers : undefined));
    if (headers.has('Authorization')) return init;
    const { data } = await supabase.auth.getSession();
    const token = data.session?.access_token;
    if (!token) return init;
    headers.set('Authorization', `Bearer ${token}`);
    return { ...init, headers };
  } catch {
    return init;
  }
}

// Automatically handle transient network failures or server boot delays 
try {
  const originalFetch = window.fetch;
  if (originalFetch) {
    Object.defineProperty(window, 'fetch', {
      value: async function robustFetch(input: RequestInfo | URL, init?: RequestInit) {
        // API của chính ứng dụng (/api/...) bắt buộc đăng nhập: tự gắn access token Supabase nếu chưa có.
        init = await withApiAuth(input, init);
        const retries = 4;
        let delay = 500;
        for (let attempt = 1; attempt <= retries + 1; attempt++) {
          try {
            const response = await originalFetch(input, init);
            // Wait and retry on gateway or service unavailable status
            if ([502, 503, 504].includes(response.status) && attempt <= retries) {
              console.warn(`[Network Retry] Status ${response.status} on attempt ${attempt}. Retrying in ${delay}ms...`);
              await new Promise((resolve) => setTimeout(resolve, delay));
              delay *= 2;
              continue;
            }
            return response;
          } catch (error: any) {
            const isNetworkError =
              error instanceof TypeError ||
              (error?.message && error.message.toLowerCase().includes('failed to fetch')) ||
              (error?.message && error.message.toLowerCase().includes('networkerror'));

            if (isNetworkError && attempt <= retries) {
              console.warn(`[Network Retry] Failed to fetch on attempt ${attempt}. Retrying in ${delay}ms...`);
              await new Promise((resolve) => setTimeout(resolve, delay));
              delay *= 2;
              continue;
            }
            throw error;
          }
        }
        return originalFetch(input, init);
      },
      writable: true,
      configurable: true,
      enumerable: true
    });
  }
} catch (e) {
  console.warn('[Network Retry Wrapper] Unable to intercept window.fetch. Falling back to native fetch.', e);
}

// ── Scroll-reveal toàn cục (an toàn, tự phục hồi) ──────────────────────────
// Bật hiệu ứng [data-reveal] khi cuộn vào khung nhìn. Nếu trình duyệt không hỗ
// trợ / người dùng thích giảm chuyển động → nội dung hiển thị ngay, không ẩn.
(() => {
  try {
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce || typeof IntersectionObserver === 'undefined') return;

    document.documentElement.classList.add('reveal-on');

    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((e) => {
          if (e.isIntersecting) {
            e.target.setAttribute('data-revealed', '');
            io.unobserve(e.target);
          }
        });
      },
      { threshold: 0.12, rootMargin: '0px 0px -60px 0px' }
    );

    const observeEl = (el: HTMLElement) => {
      // Tự gán chỉ số stagger theo vị trí giữa các anh em cùng có data-reveal
      if (!el.style.getPropertyValue('--reveal-i')) {
        const parent = el.parentElement;
        if (parent) {
          const sibs = Array.from(parent.children).filter((c) => c.hasAttribute('data-reveal'));
          const idx = sibs.indexOf(el);
          if (idx > 0) el.style.setProperty('--reveal-i', String(Math.min(idx, 6)));
        }
      }
      io.observe(el);
    };

    // Lưu ý: querySelectorAll KHÔNG bao gồm chính phần tử gốc — nội dung nạp
    // bất đồng bộ (Firestore) mount ra đúng node mang [data-reveal], nên phải
    // kiểm tra cả chính nó, nếu không nó sẽ kẹt ở trạng thái ẩn vĩnh viễn.
    const scan = (root: ParentNode | HTMLElement) => {
      if (
        root instanceof HTMLElement &&
        root.hasAttribute('data-reveal') &&
        !root.hasAttribute('data-revealed')
      ) {
        observeEl(root);
      }
      root.querySelectorAll<HTMLElement>('[data-reveal]:not([data-revealed])').forEach(observeEl);
    };

    // Lưới an toàn: lộ mọi phần tử đang nằm trong khung nhìn mà vì lý do nào đó
    // chưa được hiện. Chạy lại sau mỗi đợt thay đổi DOM → không bao giờ để nội
    // dung mất hút.
    let safetyTimer: number | null = null;
    const safetyReveal = () => {
      document.querySelectorAll<HTMLElement>('[data-reveal]:not([data-revealed])').forEach((el) => {
        const r = el.getBoundingClientRect();
        if (r.bottom > 0 && r.top < window.innerHeight) el.setAttribute('data-revealed', '');
      });
    };
    const scheduleSafety = () => {
      if (safetyTimer) window.clearTimeout(safetyTimer);
      safetyTimer = window.setTimeout(safetyReveal, 800);
    };

    const mo = new MutationObserver((muts) => {
      muts.forEach((m) => m.addedNodes.forEach((n) => {
        if (n.nodeType === 1) scan(n as HTMLElement);
      }));
      scheduleSafety();
    });

    const start = () => {
      scan(document);
      mo.observe(document.body, { childList: true, subtree: true });
      scheduleSafety();
    };
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', start);
    } else {
      start();
    }
  } catch {
    /* no-op: nếu lỗi, [data-reveal] không bị ẩn vì thiếu class .reveal-on */
  }
})();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

