import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Save, Plus, Trash2 } from 'lucide-react';
import { Target, DepartmentGroup, TargetType } from '../types';

interface BulkTargetModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (targets: Omit<Target, 'id'>[]) => void;
}

export function BulkTargetModal({ isOpen, onClose, onSave }: BulkTargetModalProps) {
  const [rows, setRows] = useState<Omit<Target, 'id'>[]>([
    { name: '', group: 'Vận hành', unit: 'MWh', plan: 0, owner: '', type: 'monthly' }
  ]);

  const addRow = () => {
    setRows([...rows, { name: '', group: 'Vận hành', unit: 'MWh', plan: 0, owner: '', type: 'monthly' }]);
  };

  const removeRow = (index: number) => {
    setRows(rows.filter((_, i) => i !== index));
  };

  const updateRow = (index: number, field: keyof Omit<Target, 'id'>, value: any) => {
    const newRows = [...rows];
    newRows[index] = { ...newRows[index], [field]: value };
    setRows(newRows);
  };

  if (!isOpen) return null;

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
        <motion.div 
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          className="w-full max-w-6xl bg-white rounded-[32px] shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
        >
          <div className="p-8 border-b border-slate-100 flex items-center justify-between">
            <div>
              <h3 className="text-xl font-black text-slate-900 ">Thêm nhanh nhiều chỉ tiêu</h3>
              <p className="text-xs font-bold text-slate-400  mt-1">Hỗ trợ nhập liệu hàng loạt cho đầu tháng</p>
            </div>
            <button onClick={onClose} className="p-2 hover:bg-slate-100 rounded-xl">
              <X className="w-6 h-6 text-slate-400" />
            </button>
          </div>

          <div className="p-8 overflow-y-auto flex-1">
            <table className="w-full border-collapse">
              <thead>
                <tr className="text-left border-b border-slate-100">
                  <th className="pb-4 text-[13px] font-black text-slate-400  px-2 w-1/3">Nội dung</th>
                  <th className="pb-4 text-[13px] font-black text-slate-400  px-2">Nhóm</th>
                  <th className="pb-4 text-[13px] font-black text-slate-400  px-2">Đơn vị</th>
                  <th className="pb-4 text-[13px] font-black text-slate-400  px-2">Kế hoạch</th>
                  <th className="pb-4 text-[13px] font-black text-slate-400  px-2">Người giao</th>
                  <th className="pb-4 text-[13px] font-black text-slate-400  px-2">Hành động</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row, idx) => (
                  <tr key={idx} className="border-b border-slate-50">
                    <td className="py-3 px-2">
                      <input 
                        type="text" 
                        value={row.name}
                        onChange={(e) => updateRow(idx, 'name', e.target.value)}
                        className="w-full bg-slate-50 rounded-xl px-4 py-2 text-sm font-bold border border-slate-100 focus:outline-none"
                      />
                    </td>
                    <td className="py-3 px-2">
                       <select 
                          value={row.group}
                          onChange={(e) => updateRow(idx, 'group', e.target.value)}
                          className="w-full bg-slate-50 rounded-xl px-3 py-2 text-xs font-bold border border-slate-100 focus:outline-none"
                       >
                          <option value="Vận hành">Vận hành</option>
                          <option value="Kỹ thuật">Kỹ thuật</option>
                          <option value="An toàn">An toàn</option>
                       </select>
                    </td>
                    <td className="py-3 px-2">
                      <input 
                        type="text" 
                        value={row.unit}
                        onChange={(e) => updateRow(idx, 'unit', e.target.value)}
                        className="w-full bg-slate-50 rounded-xl px-3 py-2 text-xs font-bold border border-slate-100"
                      />
                    </td>
                    <td className="py-3 px-2 w-24">
                      <input 
                        type="number" 
                        value={row.plan}
                        onChange={(e) => updateRow(idx, 'plan', Number(e.target.value))}
                        className="w-full bg-slate-50 rounded-xl px-3 py-2 text-xs font-bold border border-slate-100"
                      />
                    </td>
                    <td className="py-3 px-2">
                      <input 
                        type="text" 
                        value={row.owner}
                        onChange={(e) => updateRow(idx, 'owner', e.target.value)}
                        className="w-full bg-slate-50 rounded-xl px-4 py-2 text-xs font-bold border border-slate-100"
                      />
                    </td>
                    <td className="py-3 px-2">
                      <button onClick={() => removeRow(idx)} className="p-2 text-rose-500 hover:bg-rose-50 rounded-xl">
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <button 
              onClick={addRow}
              className="mt-6 flex items-center gap-2 text-xs font-black text-blue-600   hover:underline"
            >
              <Plus className="w-4 h-4" />
              Thêm dòng mới
            </button>
          </div>

          <div className="p-8 border-t border-slate-100 bg-slate-50/50 flex justify-end gap-3">
            <button onClick={onClose} className="px-6 py-3 text-sm font-black  text-slate-500">Hủy</button>
            <button 
              onClick={() => onSave(rows)}
              className="px-10 py-4 bg-blue-600 text-white rounded-2xl text-sm font-black  shadow-lg shadow-blue-100 hover:bg-blue-700 transition-all flex items-center gap-2"
            >
              <Save className="w-5 h-5" />
              Lưu tất cả ({rows.length})
            </button>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
