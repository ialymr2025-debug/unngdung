export interface IalyProductionData {
  plan: number;
  actual: number;
  completedPercent: number;
  remainingPercent: number;
  ialyMR: {
    plan: number;
    actual: number;
    completedPercent: number;
    remainingPercent: number;
  };
  monthly: { month: number; value: number }[];
  monthlyMR: { month: number; value: number }[];
  plantMonthly: {
    name: string;
    Pleikrong: number;
    Ialy: number;
    IalyMR: number;
    Sesan3: number;
  }[];
  dailyMachines: { name: string; value: number }[];
  dailyDate?: string;
}

export async function fetchProductionData(date?: string): Promise<IalyProductionData> {
  const url = date ? `/api/production-data?date=${date}` : '/api/production-data';
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error('Không thể tải dữ liệu sản xuất từ máy chủ.');
  }
  return response.json();
}
