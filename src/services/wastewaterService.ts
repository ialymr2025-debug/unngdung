export type WastewaterKey = 'production' | 'productionMR' | 'domestic';
export type WastewaterLimits = Record<WastewaterKey, number>;

export interface WastewaterData {
  latestDate?: string;
  /** Giới hạn xả thải cho phép (m³/ngày). */
  limits?: WastewaterLimits;
  daily: { date: string; production: number; productionMR: number; domestic: number }[];
  /** over: số ngày trong tháng vượt giới hạn. */
  monthly: { name: string; production: number; productionMR: number; domestic: number; over?: WastewaterLimits }[];
  yearlyTotal: {
    production: number;
    productionMR: number;
    domestic: number;
  };
}

export async function fetchWastewaterData(date?: string, month?: number, year?: number): Promise<WastewaterData> {
  const params = new URLSearchParams();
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
