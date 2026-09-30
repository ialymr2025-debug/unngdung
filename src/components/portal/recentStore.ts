// "Đề xuất": mục con được mở gần đây nhất ở mỗi đầu mục (chung mọi người).
// Lưu ở bảng portal_recent (supabase/sql/portal-suggest.sql). Chưa có bảng thì
// dùng tạm bộ nhớ trình duyệt. Nơi hiển thị chỉ lấy liên kết đang thật sự nằm
// trong đầu mục đó, nên dữ liệu ghi sai/ác ý vào bảng không chèn được link lạ.
import { useSyncExternalStore } from 'react';
import { supabase } from '../../lib/supabase';

export type RecentLink = { label: string; href: string; at: number };
type RecentMap = Record<string, RecentLink[]>;

const STORAGE_KEY = 'ialy.portalRecent';
const REFRESH_MS = 60_000;
const MAX_PER_CARD = 12;

const listeners = new Set<() => void>();
let recentMap: RecentMap = (() => {
  try { return JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}') || {}; } catch { return {}; }
})();
let serverOk = true;
let timer: ReturnType<typeof setInterval> | null = null;

const emit = () => listeners.forEach((f) => f());

function merge(cardId: string, item: RecentLink) {
  const list = (recentMap[cardId] || []).filter((r) => r.href !== item.href);
  recentMap = { ...recentMap, [cardId]: [item, ...list].sort((x, y) => y.at - x.at).slice(0, MAX_PER_CARD) };
}

async function load() {
  if (!serverOk) return;
  const { data, error } = await supabase
    .from('portal_recent')
    .select('card_id,href,label,clicked_at')
    .order('clicked_at', { ascending: false })
    .limit(300);
  if (error) { serverOk = false; return; }
  const next: RecentMap = {};
  for (const r of data || []) {
    (next[r.card_id] ||= []).push({ label: String(r.label || ''), href: String(r.href), at: new Date(r.clicked_at).getTime() });
  }
  recentMap = next;
  emit();
}

export function pushRecent(cardId: string, label: string, href: string) {
  if (!cardId || !href || !/^https?:/i.test(href)) return;
  const item = { label: String(label).slice(0, 120), href, at: Date.now() };
  merge(cardId, item);
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(recentMap)); } catch { /* bộ nhớ bị chặn */ }
  emit();
  if (serverOk) {
    supabase.from('portal_recent')
      .upsert({ card_id: cardId.slice(0, 64), href: href.slice(0, 1000), label: item.label, clicked_at: new Date().toISOString() }, { onConflict: 'card_id,href' })
      .then(({ error }) => { if (error) serverOk = false; });
  }
}

function subscribe(f: () => void) {
  listeners.add(f);
  if (!timer) { load(); timer = setInterval(load, REFRESH_MS); }
  return () => {
    listeners.delete(f);
    if (!listeners.size && timer) { clearInterval(timer); timer = null; }
  };
}

const getSnapshot = () => recentMap;

/** Danh sách mục vừa mở của một đầu mục (mới nhất trước). */
export function useRecent(cardId: string): RecentLink[] {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot)[cardId] || [];
}
