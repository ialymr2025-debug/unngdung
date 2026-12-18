// Các tab con của Dashboard (tách riêng để App dùng cho breadcrumb mà không phải tải cả màn Dashboard).
export type DashboardSubTab = 'dashboard' | 'env' | 'pmis-defects' | 'equipment-defects' | 'hse' | 'hydro';

export const DASHBOARD_SUB_TABS: { id: DashboardSubTab; label: string }[] = [
  { id: 'dashboard', label: 'Sản lượng' },
  { id: 'env', label: 'An toàn môi trường' },
  { id: 'pmis-defects', label: 'Khiếm khuyết' },
  { id: 'equipment-defects', label: 'Tồn tại TB IMR' },
  { id: 'hse', label: 'HSE' },
  { id: 'hydro', label: 'Thủy văn' },
];
