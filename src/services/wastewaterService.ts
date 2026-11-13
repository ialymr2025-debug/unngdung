export type WastewaterKey = 'production' | 'productionMR' | 'domestic';
export type WastewaterLimits = Record<WastewaterKey, number>;

export interface WastewaterData {
  latestDate?: string;
  /** Giới hạn xả thải cho phép (m³/ngày). */
  limits?: WastewaterLimits;
  /** null = ngày đó chưa ghi số liệu (hoặc chưa tới); 0 = có ghi, lưu lượng bằng 0. */
  daily: { date: string; production: number | null; productionMR: number | null; domestic: number | null }[];
  /** Nước thải sinh hoạt Ialy MR bằng 0 liên tiếp, tính lùi từ ngày có số liệu mới nhất (from/to dạng d/m/yyyy). */
  domesticZero?: { days: number; from: string | null; to: string | null };
  /** over: số ngày trong tháng vượt giới hạn. */
  monthly: { name: string; production: number; productionMR: number; domestic: number; over?: WastewaterLimits }[];
  yearlyTotal: {
    production: number;
    productionMR: number;
    domestic: number;
  };
}

export async function fetchWastewaterData(date?: string, month?: number, year?: number, limits?: WastewaterLimits): Promise<WastewaterData> {
  const params = new URLSearchParams();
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
