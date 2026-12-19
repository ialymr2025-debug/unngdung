export type MachineRow = { name: string; value: number; genHours?: number; syncHours?: number };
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
  dailyMachines: MachineRow[];
  /** Lũy kế từ đầu tháng / đầu năm đến ngày dailyDate. */
  monthMachines?: MachineRow[];
  yearMachines?: MachineRow[];
  /** Sản lượng ngày (MWh) của từng nhà máy cho ngày dailyDate. */
  dailyPlants?: { ialy: number; ialyMR: number };
  dailyDate?: string;
}

export async function fetchProductionData(date?: string): Promise<IalyProductionData> {
  const url = date ? `/api/production-data?date=${date}` : '/api/production-data';
  const response = await fetch(url);
  if (!response.ok) {
    const j = await response.json().catch(() => null);
    throw new Error(j?.error || 'Không thể tải dữ liệu sản xuất từ máy chủ.');
  }
  return response.json();
}
