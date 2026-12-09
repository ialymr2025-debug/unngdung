// Mục trong cổng mở công cụ tích hợp sẵn (thay cho link ngoài), khớp theo tên mục.
import { Suspense, lazy } from 'react';

// Tải công cụ khi được mở lần đầu (dữ liệu tra cứu CNNV khá nặng).
const ShiftSchedule = lazy(() => import('../ShiftSchedule'));
const CnnvViewer = lazy(() => import('../CnnvViewer'));
const OrgChart = lazy(() => import('../OrgChart'));
const EquipmentRepairViewer = lazy(() => import('../EquipmentRepairViewer'));

export type BuiltinToolId = 'shift' | 'cnnv' | 'org' | 'repair';

const BY_EXACT_TITLE: Record<string, BuiltinToolId> = {
  'bảng phân ca trực': 'shift',
  'kế hoạch sửa chữa': 'repair', // 4.1: danh mục thiết bị sửa chữa (thiet_bi_Ialy_IMR.xlsx)
};

const TAG_LABEL: Record<BuiltinToolId, string> = { shift: 'Xem lịch', cnnv: 'Tra cứu', org: 'Sơ đồ', repair: 'Danh mục' };

// Khớp theo tên mục (bỏ số thứ tự đầu như "1.1.") để đổi tên nhẹ vẫn chạy.
export function builtinToolFor(label: unknown): BuiltinToolId | undefined {
  const t = String(label || '').trim().toLowerCase().replace(/^[\d.\s]+/, '');
  if (BY_EXACT_TITLE[t]) return BY_EXACT_TITLE[t];
  if (t.includes('chức năng nhiệm vụ') || t.includes('chức năng, nhiệm vụ')) return 'cnnv';
  if (t.includes('cơ cấu tổ chức')) return 'org';
  // 4.1: danh mục thiết bị sửa chữa (file thiet_bi_Ialy_IMR.xlsx)
  if (t.includes('thiết bị') && (t.includes('sửa chữa') || /sc(l|bd|tx)?/.test(t))) return 'repair';
  return undefined;
}

export function BuiltinTool({ tool, onClose }: { tool: BuiltinToolId; onClose: () => void }) {
  const Tool = tool === 'shift' ? ShiftSchedule : tool === 'org' ? OrgChart : tool === 'repair' ? EquipmentRepairViewer : CnnvViewer;
  return (
    <Suspense fallback={null}>
      <Tool onClose={onClose} />
    </Suspense>
  );
}

export function ToolTag({ tool }: { tool: BuiltinToolId }) {
  return (
    <span className="shrink-0 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-sky-100 text-sky-800 whitespace-nowrap">
      {TAG_LABEL[tool]}
    </span>
  );
}
