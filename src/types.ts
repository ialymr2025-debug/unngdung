export type TargetStatus = 'Đạt' | 'Vượt' | 'Không đạt' | 'Đang thực hiện';
export type TargetType = 'monthly' | 'yearly';
export type DepartmentGroup = 'Vận hành' | 'Kỹ thuật' | 'An toàn' | 'Môi trường' | 'ISO';

export interface Target {
  id: string;
  name: string;
  group: DepartmentGroup;
  unit: string;
  plan: number;
  owner: string;
  type: TargetType;
  startDate?: string;
  endDate?: string;
  sourceSheet?: string;
}

export interface Report {
  id: string;
  targetId: string;
  actual: number;
  status: TargetStatus;
  note: string;
  reporter: string;
  date: string;
}
