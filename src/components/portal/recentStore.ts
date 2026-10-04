// "Đề xuất": mục con được mở gần đây nhất ở mỗi đầu mục (chung mọi người).
// Lưu ở bảng portal_recent (supabase/sql/portal-suggest.sql). Chưa có bảng thì
// dùng tạm bộ nhớ trình duyệt. Nơi hiển thị chỉ lấy liên kết đang thật sự nằm
// trong đầu mục đó, nên dữ liệu ghi sai/ác ý vào bảng không chèn được link lạ.
import { useSyncExternalStore } from 'react';
import { supabase } from '../../lib/supabase';

export type RecentLink = { label: string; href: string; at: number };
type RecentMap = Record<string, RecentLink[]>;

const STORAGE_KEY = 'ialy.portalRecent';
const REFRESH_MS = 30_000;
const MAX_PER_CARD = 12;
// Lượt mở của chính máy này chưa chắc đã lên máy chủ — giữ lại khi gộp dữ liệu tải về.
const LOCAL_KEEP_MS = 10 * 60_000;

const listeners = new Set<() => void>();
let recentMap: RecentMap = (() => {
  try { return JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}') || {}; } catch { return {}; }
})();
let localClicks: { cardId: string; item: RecentLink }[] = [];
// Chỉ tắt hẳn đồng bộ khi bảng chưa được tạo; lỗi mạng/phiên tạm thời thì lần sau thử lại.
let tableMissing = false;
let loading = false;
let timer: ReturnType<typeof setInterval> | null = null;

const emit = () => listeners.forEach((f) => f());
const isMissingTable = (e: { code?: string } | null) => e?.code === 'PGRST205' || e?.code === '42P01';

function merge(map: RecentMap, cardId: string, item: RecentLink): RecentMap {
  const list = (map[cardId] || []).filter((r) => r.href !== item.href);
  return { ...map, [cardId]: [item, ...list].sort((x, y) => y.at - x.at).slice(0, MAX_PER_CARD) };
}

function save() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(recentMap)); } catch { /* bộ nhớ bị chặn */ }
}

async function load() {
  if (tableMissing || loading) return;
  // Chưa có phiên đăng nhập thì RLS trả rỗng — đừng xoá dữ liệu đang có.
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) return;
  loading = true;
  try {
    const { data, error } = await supabase
      .from('portal_recent')
      .select('card_id,href,label,clicked_at')
      .order('clicked_at', { ascending: false })
      .limit(300);
    if (error) { tableMissing = isMissingTable(error); return; }
    let next: RecentMap = {};
    for (const r of data || []) {
      if (!r.card_id || !r.href) continue;
      (next[r.card_id] ||= []).push({ label: String(r.label || ''), href: String(r.href), at: new Date(r.clicked_at).getTime() });
    }
    const cutoff = Date.now() - LOCAL_KEEP_MS;
    localClicks = localClicks.filter((c) => c.item.at >= cutoff);
    for (const c of localClicks) next = merge(next, c.cardId, c.item);
    recentMap = next;
    save();
    emit();
  } finally {
    loading = false;
  }
}

export function pushRecent(cardId: string, label: string, href: string) {
  if (!cardId || !href || !/^https?:/i.test(href)) return;
  const item = { label: String(label).slice(0, 120), href, at: Date.now() };
  localClicks.push({ cardId, item });
  recentMap = merge(recentMap, cardId, item);
  save();
  emit();
  if (tableMissing) return;
  supabase.from('portal_recent')
    .upsert({ card_id: cardId.slice(0, 64), href: href.slice(0, 1000), label: item.label, clicked_at: new Date(item.at).toISOString() }, { onConflict: 'card_id,href' })
    .then(({ error }) => {
      if (error) { tableMissing = isMissingTable(error); console.warn('[portal_recent] ghi lỗi:', error.message); }
    });
}

// Quay lại trang (đổi tab trình duyệt, mở lại app trên điện thoại) thì tải ngay.
function onVisible() {
  if (document.visibilityState === 'visible') load();
}

function subscribe(f: () => void) {
  listeners.add(f);
  if (!timer) {
    load();
    timer = setInterval(load, REFRESH_MS);
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', onVisible);
  }
  return () => {
    listeners.delete(f);
    if (!listeners.size && timer) {
      clearInterval(timer);
      timer = null;
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', onVisible);
    }
  };
}

const getSnapshot = () => recentMap;

/** Danh sách mục vừa mở của một đầu mục (mới nhất trước). */
export function useRecent(cardId: string): RecentLink[] {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot)[cardId] || [];
}
