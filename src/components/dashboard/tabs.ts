// Các tab con của Dashboard (tách riêng để App dùng cho breadcrumb mà không phải tải cả màn Dashboard).
export type DashboardSubTab = 'dashboard' | 'equipment-defects' | 'pmis-defects';

export const DASHBOARD_SUB_TABS: { id: DashboardSubTab; label: string }[] = [
  { id: 'dashboard', label: 'Biểu đồ vận hành' },
  { id: 'equipment-defects', label: 'Tồn tại thiết bị' },
  { id: 'pmis-defects', label: 'Khiếm khuyết' },
];
