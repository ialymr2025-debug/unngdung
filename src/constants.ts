import { Target, Report } from './types';

export const INITIAL_TARGETS: Target[] = [
  { id: 't1', name: 'Sản lượng điện Ialy', group: 'Vận hành', unit: 'Tr.kWh', plan: 420, owner: 'Kíp trực', type: 'monthly' },
  { id: 't2', name: 'Tỉ lệ dừng máy do sự cố', group: 'Kỹ thuật', unit: '%', plan: 0.15, owner: 'P.Kỹ thuật', type: 'yearly' },
  { id: 't3', name: 'Hoàn thành diễn tập PCCC', group: 'An toàn', unit: 'Lần', plan: 1, owner: 'Đội PCCC', type: 'monthly' },
];

export const INITIAL_REPORTS: Report[] = [
  { id: 'r1', targetId: 't1', actual: 425, status: 'Vượt', note: 'Vận hành tối ưu công suất vòi phun', reporter: 'Nguyễn Văn A', date: '25/05/2026' },
  { id: 'r2', targetId: 't3', actual: 1, status: 'Đạt', note: 'Phối hợp tốt với cảnh sát PCCC', reporter: 'Trần Thị B', date: '24/05/2026' },
];

export const REPORTERS = ['Nguyễn Văn Minh', 'Trần Hữu Phước', 'Lê Thị Hoa', 'Phạm Đức Thắng'];
