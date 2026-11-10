// Chỉ tiêu & ngưỡng cảnh báo do quản trị viên nhập ở trang Quản trị.
// Lưu ở bảng settings (cột url = JSON); mọi người đọc, chỉ admin ghi được (RLS).
//   target-yyyy          {total}                              chỉ tiêu sản lượng năm 2 nhà máy (MWh)
//   threshold-self-use   {pct}                                ngưỡng tỷ lệ tự dùng 2 nhà máy (%)
//   threshold-wastewater {production, productionMR, domestic} ngưỡng lưu lượng nước thải (m³/ngày)
import { useEffect, useState } from 'react';
import { db, doc, onSnapshot, serverTimestamp, setDoc } from './fireshim';

export type WastewaterLimits = { production: number; productionMR: number; domestic: number };

export const DEFAULT_SELF_USE_PCT = 1.01;
export const DEFAULT_WASTEWATER: WastewaterLimits = { production: 600, productionMR: 270, domestic: 3 };
// Chỉ tiêu năm 2026 trước khi có trang nhập — dùng khi chưa lưu chỉ tiêu cho năm đó.
const LEGACY_YEAR_TARGET: Record<number, number> = { 2026: 3367000 };

const pos = (v: unknown) => { const n = Number(v); return Number.isFinite(n) && n > 0 ? n : 0; };

/** Theo dõi một dòng settings; trả null khi chưa tải xong, undefined khi chưa có/lỗi. */
function useSettingJson(id: string | null) {
  const [value, setValue] = useState<Record<string, unknown> | null | undefined>(null);
  useEffect(() => {
    if (!id) return;
    setValue(null);
    return onSnapshot(doc(db, 'settings', id), (snap) => {
      try { setValue(snap.exists() ? JSON.parse(snap.data()?.url || 'null') ?? undefined : undefined); }
      catch { setValue(undefined); }
    }, () => setValue(undefined));
  }, [id]);
  return value;
}

/** Chỉ tiêu sản lượng năm (MWh); 0 = chưa có. */
export function useYearTarget(year: number) {
  const v = useSettingJson(year ? `target-${year}` : null);
  return pos(v?.total) || LEGACY_YEAR_TARGET[year] || 0;
}

/** Ngưỡng tỷ lệ tự dùng 2 nhà máy (%). */
export function useSelfUseLimit() {
  const v = useSettingJson('threshold-self-use');
  return pos(v?.pct) || DEFAULT_SELF_USE_PCT;
}

/** Ngưỡng lưu lượng nước thải (m³/ngày); thiếu giá trị nào thì dùng mặc định giá trị đó. */
export function useWastewaterLimits(): WastewaterLimits {
  const v = useSettingJson('threshold-wastewater');
  return {
    production: pos(v?.production) || DEFAULT_WASTEWATER.production,
    productionMR: pos(v?.productionMR) || DEFAULT_WASTEWATER.productionMR,
    domestic: pos(v?.domestic) || DEFAULT_WASTEWATER.domestic,
  };
}

/** Ghi một dòng settings (chỉ admin; RLS chặn người khác). */
export function saveSetting(id: string, value: Record<string, number>) {
  return setDoc(doc(db, 'settings', id), { url: JSON.stringify(value), updatedAt: serverTimestamp() }, { merge: true });
}

/** "3.367.000" / "1,01" -> số (dấu chấm ngăn nghìn, dấu phẩy thập phân). */
export const parseVN = (s: string) => pos(s.trim().replace(/\s/g, '').replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.'));
