// Thứ tự biểu đồ theo từng người dùng. Lưu ở bảng Supabase user_prefs (mỗi người một dòng, chỉ chủ dòng đọc/ghi);
// chưa có bảng hoặc lỗi thì lưu tạm trong trình duyệt. Người chưa sắp xếp: thứ tự mặc định.
import { useEffect, useState } from 'react';
import { supabase } from './supabase';

export type ChartDef = { id: string; label: string };

/** Biểu đồ tab Dashboard → Sản lượng, theo thứ tự mặc định. */
export const PROD_CHARTS: ChartDef[] = [
  { id: 'total', label: 'Sản lượng năm 2 nhà máy' },
  { id: 'month-target', label: 'Sản lượng tháng so với chỉ tiêu' },
  { id: 'machines', label: 'Thời gian vận hành các tổ máy' },
  { id: 'self-use', label: 'Điện tự dùng' },
  { id: 'outside-power', label: 'Tự dùng 35kV' },
  { id: 'grid-import', label: 'Sản lượng điện nhận từ lưới 500kV' },
];

/** Biểu đồ tab Dashboard → An toàn môi trường, theo thứ tự mặc định. */
export const ENV_CHARTS: ChartDef[] = [
  { id: 'defects', label: 'Tồn tại, điểm không phù hợp' },
  { id: 'recent', label: 'Hoạt động mới nhất' },
  { id: 'audit', label: 'Báo cáo hậu kiểm P-LCT' },
  { id: 'wastewater', label: 'Hệ thống xử lý nước thải' },
];

/** Các nhóm sắp xếp được (hiện thành các thẻ trong hộp thoại). */
export const CHART_GROUPS: { id: string; label: string; defs: ChartDef[] }[] = [
  { id: 'prod', label: 'Sản lượng', defs: PROD_CHARTS },
  { id: 'env', label: 'An toàn môi trường', defs: ENV_CHARTS },
];

const PREF_KEY = 'chart-order';
const EVENT = 'chart-order-changed';
const lsKey = (uid: string) => `chart-order:${uid}`;
type Orders = Record<string, string[]>; // nhóm (vd 'prod') → danh sách id

/** Ghép thứ tự đã lưu với danh sách hiện có: bỏ id không còn, biểu đồ mới thêm nằm đúng vị trí mặc định. */
export function applyOrder(defs: ChartDef[], saved?: string[] | null): ChartDef[] {
  if (!saved?.length) return defs;
  const known = new Map(defs.map((d) => [d.id, d]));
  const out = saved.filter((id) => known.has(id)).map((id) => known.get(id)!);
  defs.forEach((d, i) => { if (!out.includes(d)) out.splice(Math.min(i, out.length), 0, d); });
  return out;
}

let cache: { uid: string; orders: Orders } | null = null;

async function load(): Promise<{ uid: string; orders: Orders } | null> {
  const { data } = await supabase.auth.getSession();
  const uid = data.session?.user.id;
  if (!uid) return null;
  if (cache?.uid === uid) return cache;
  let orders: Orders = {};
  try { orders = JSON.parse(localStorage.getItem(lsKey(uid)) || '{}'); } catch { /* bỏ qua */ }
  const { data: row, error } = await supabase.from('user_prefs').select('value').eq('user_id', uid).eq('key', PREF_KEY).maybeSingle();
  if (!error && row?.value && typeof row.value === 'object') orders = row.value as Orders;
  cache = { uid, orders };
  return cache;
}

/** Lưu thứ tự một nhóm (null = về mặc định). */
export async function saveChartOrder(group: string, ids: string[] | null) {
  const c = await load();
  if (!c) throw new Error('Chưa đăng nhập');
  const orders = { ...c.orders };
  if (ids) orders[group] = ids.slice(0, 50).map((s) => String(s).slice(0, 40)); else delete orders[group];
  cache = { uid: c.uid, orders };
  try { localStorage.setItem(lsKey(c.uid), JSON.stringify(orders)); } catch { /* bỏ qua */ }
  window.dispatchEvent(new Event(EVENT));
  const { error } = await supabase.from('user_prefs')
    .upsert({ user_id: c.uid, key: PREF_KEY, value: orders, updated_at: new Date().toISOString() }, { onConflict: 'user_id,key' });
  // Chưa chạy SQL tạo bảng: vẫn dùng được trên máy này (đã lưu trong trình duyệt)
  if (error) console.warn('[chart-order] chưa lưu được lên máy chủ:', error.message);
  return !error;
}

/** Danh sách biểu đồ theo thứ tự của người đang đăng nhập. */
export function useChartOrder(group: string, defs: ChartDef[]): ChartDef[] {
  const [saved, setSaved] = useState<string[] | null>(() => cache?.orders[group] || null);
  useEffect(() => {
    let off = false;
    const sync = () => load().then((c) => { if (!off) setSaved(c?.orders[group] || null); }).catch(() => {});
    sync();
    window.addEventListener(EVENT, sync);
    return () => { off = true; window.removeEventListener(EVENT, sync); };
  }, [group]);
  return applyOrder(defs, saved);
}

/** Mở hộp thoại sắp xếp từ bất cứ đâu (menu tài khoản). */
export const openChartOrderDialog = () => window.dispatchEvent(new Event('open-chart-order'));
