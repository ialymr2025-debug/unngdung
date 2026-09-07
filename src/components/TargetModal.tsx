import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X, Save } from 'lucide-react';
import { Target, DepartmentGroup, TargetType } from '../types';

interface TargetModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (target: Omit<Target, 'id'>) => void;
  editingTarget: Target | null;
}

const GROUPS: DepartmentGroup[] = ['Vận hành', 'Kỹ thuật', 'An toàn', 'Môi trường', 'ISO'];
const TYPES: { value: TargetType; label: string }[] = [
  { value: 'monthly', label: 'Hằng tháng (Monthly)' },
  { value: 'yearly', label: 'Hằng năm (Yearly)' }
];

export function TargetModal({ isOpen, onClose, onSave, editingTarget }: TargetModalProps) {
  const [name, setName] = useState('');
  const [group, setGroup] = useState<DepartmentGroup>('Vận hành');
  const [unit, setUnit] = useState('');
  const [plan, setPlan] = useState<number>(0);
  const [owner, setOwner] = useState('');
  const [type, setType] = useState<TargetType>('monthly');

  useEffect(() => {
    if (editingTarget) {
      setName(editingTarget.name || '');
      setGroup(editingTarget.group || 'Vận hành');
      setUnit(editingTarget.unit || '');
      setPlan(editingTarget.plan || 0);
      setOwner(editingTarget.owner || '');
      setType(editingTarget.type || 'monthly');
    } else {
      setName('');
      setGroup('Vận hành');
      setUnit('MWh');
      setPlan(0);
      setOwner('');
      setType('monthly');
    }
  }, [editingTarget, isOpen]);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave({
      name,
      group,
      unit,
      plan: Number(plan) || 0,
      owner,
      type
    });
  };

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
        <motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.95 }}
          className="w-full max-w-lg bg-white rounded-[32px] shadow-2xl overflow-hidden flex flex-col"
        >
          {/* Header */}
          <div className="p-8 border-b border-slate-100 flex items-center justify-between">
            <div>
              <h3 className="text-xl font-black text-slate-900 ">
                {editingTarget ? 'Cập nhật Chỉ Tiêu' : 'Thêm Chỉ Tiêu Mới'}
              </h3>
              <p className="text-xs font-bold text-slate-400  mt-1">
                Khai báo chỉ tiêu kế hoạch vận hành và chất lượng
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-2 hover:bg-slate-100 rounded-xl transition-colors"
            >
              <X className="w-6 h-6 text-slate-400" />
            </button>
          </div>

          {/* Form Content */}
          <form onSubmit={handleSubmit} className="flex flex-col">
            <div className="p-8 space-y-5 max-h-[60vh] overflow-y-auto">
              {/* Target Name */}
              <div className="space-y-1.5">
                <label className="text-[13px] font-black text-slate-400  ">
                  Tên chỉ tiêu (Nội dung kế hoạch)
                </label>
                <input
                  type="text"
                  required
                  placeholder="Ví dụ: Sản lượng điện phát, Tỷ lệ dừng máy sự cố..."
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full bg-slate-50 rounded-2xl px-5 py-3.5 text-sm font-bold border border-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white transition-all"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                {/* Department Group */}
                <div className="space-y-1.5">
                  <label className="text-[13px] font-black text-slate-400  ">
                    Nhóm phòng ban (Mảng)
                  </label>
                  <select
                    value={group}
                    onChange={(e) => setGroup(e.target.value as DepartmentGroup)}
                    className="w-full bg-slate-50 rounded-2xl px-4 py-3.5 text-xs font-black  tracking-wider border border-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white transition-all"
                  >
                    {GROUPS.map((g) => (
                      <option key={g} value={g}>
                        {g}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Target Type */}
                <div className="space-y-1.5">
                  <label className="text-[13px] font-black text-slate-400  ">
                    Loại chỉ tiêu
                  </label>
                  <select
                    value={type}
                    onChange={(e) => setType(e.target.value as TargetType)}
                    className="w-full bg-slate-50 rounded-2xl px-4 py-3.5 text-xs font-black  tracking-wider border border-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white transition-all"
                  >
                    {TYPES.map((t) => (
                      <option key={t.value} value={t.value}>
                        {t.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                {/* Unit */}
                <div className="space-y-1.5">
                  <label className="text-[13px] font-black text-slate-400  ">
                    Đơn vị tính
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="MWh, %, giờ, v.v..."
                    value={unit}
                    onChange={(e) => setUnit(e.target.value)}
                    className="w-full bg-slate-50 rounded-2xl px-5 py-3.5 text-sm font-bold border border-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white transition-all"
                  />
                </div>

                {/* Plan Value */}
                <div className="space-y-1.5">
                  <label className="text-[13px] font-black text-slate-400  ">
                    Giá trị kế hoạch
                  </label>
                  <input
                    type="number"
                    required
                    min="0"
                    step="any"
                    value={plan}
                    onChange={(e) => setPlan(Number(e.target.value))}
                    className="w-full bg-slate-50 rounded-2xl px-5 py-3.5 text-sm font-bold border border-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white transition-all"
                  />
                </div>
              </div>

              {/* Owner */}
              <div className="space-y-1.5">
                <label className="text-[13px] font-black text-slate-400  ">
                  Người chịu trách nhiệm / Người giao
                </label>
                <input
                  type="text"
                  required
                  placeholder="Ví dụ: Lãnh đạo PX, Kỹ thuật viên..."
                  value={owner}
                  onChange={(e) => setOwner(e.target.value)}
                  className="w-full bg-slate-50 rounded-2xl px-5 py-3.5 text-sm font-bold border border-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white transition-all"
                />
              </div>
            </div>

            {/* Footer Buttons */}
            <div className="p-8 border-t border-slate-100 bg-slate-50/50 flex justify-end gap-3">
              <button
                type="button"
                onClick={onClose}
                className="px-6 py-3 text-sm font-black  text-slate-500 hover:text-slate-700 transition-colors"
              >
                Hủy
              </button>
              <button
                type="submit"
                className="px-8 py-4 bg-blue-600 text-white rounded-2xl text-sm font-black  shadow-lg shadow-blue-100 hover:bg-blue-700 transition-all flex items-center gap-2"
              >
                <Save className="w-5 h-5" />
                {editingTarget ? 'Lưu thay đổi' : 'Tạo chỉ tiêu'}
              </button>
            </div>
          </form>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
