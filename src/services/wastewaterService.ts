export type WastewaterKey = 'production' | 'productionMR' | 'domestic';
export type WastewaterLimits = Record<WastewaterKey, number>;

export interface WastewaterData {
  latestDate?: string;
  // Nguồn đang đọc: 'google' = không mở được sổ trên OneDrive nên dùng Google Sheet cũ
  ialySource?: 'onedrive' | 'google';
  mrSource?: 'onedrive' | 'google';
  /** Giới hạn xả thải cho phép (m³/ngày). */
  limits?: WastewaterLimits;
  /** null = ngày đó chưa ghi số liệu (hoặc chưa tới); 0 = có ghi, lưu lượng bằng 0. */
  daily: { date: string; production: number | null; productionMR: number | null; domestic: number | null }[];
  /** Nước thải sinh hoạt Ialy MR bằng 0 liên tiếp, tính lùi từ ngày có số liệu mới nhất (from/to dạng d/m/yyyy). */
  domesticZero?: { days: number; from: string | null; to: string | null };
  /** over: số ngày trong tháng vượt giới hạn. */
  monthly: { name: string; production: number; productionMR: number; domestic: number; over?: WastewaterLimits }[];
  /** Khoảng thời gian (from/to): từng ngày trong năm đã chọn; iso = YYYY-MM-DD. */
  range?: { daily: { date: string; iso: string; production: number | null; productionMR: number | null; domestic: number | null }[] };
  yearlyTotal: {
    production: number;
    productionMR: number;
    domestic: number;
  };
}

export async function fetchWastewaterData(date?: string, month?: number, year?: number, limits?: WastewaterLimits, range?: { from: string; to: string }): Promise<WastewaterData> {
  const params = new URLSearchParams();
  if (range) { params.append('from', range.from); params.append('to', range.to); }
  // Ngưỡng do admin nhập ở trang Quản trị — máy chủ dùng để đếm số ngày vượt của từng tháng.
  if (limits) params.append('lim', [limits.production, limits.productionMR, limits.domestic].join(','));
  if (date) params.append('date', date);
  if (month) params.append('month', month.toString());
  if (year) params.append('year', year.toString());
  
  const url = `/api/wastewater-data?${params.toString()}`;
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error('Không thể tải dữ liệu nước thải từ máy chủ.');
  }
  return response.json();
}

export type RangeDay = NonNullable<WastewaterData['range']>['daily'][number];

/** Từng ngày trong khoảng from–to (YYYY-MM-DD), qua nhiều năm thì gọi từng năm (tối đa 3 năm) rồi ghép. */
export async function fetchWastewaterRange(from: string, to: string, limits?: WastewaterLimits): Promise<RangeDay[]> {
  const [a, b] = from <= to ? [from, to] : [to, from];
  const y0 = +a.slice(0, 4), y1 = Math.min(+b.slice(0, 4), y0 + 2);
  const parts = await Promise.all(Array.from({ length: y1 - y0 + 1 }, (_, i) =>
    fetchWastewaterData(undefined, 1, y0 + i, limits, { from: a, to: b }).then((d) => d.range?.daily || [])));
  return parts.flat();
}
