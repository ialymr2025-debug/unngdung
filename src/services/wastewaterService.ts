export interface WastewaterData {
  latestDate?: string;
  daily: { date: string; production: number; productionMR: number; domestic: number }[];
  monthly: { name: string; production: number; productionMR: number; domestic: number }[];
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
