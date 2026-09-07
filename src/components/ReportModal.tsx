import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Send, User } from 'lucide-react';
import { Target, Report, TargetStatus } from '../types';
import { REPORTERS } from '../constants';

interface ReportModalProps {
  isOpen: boolean;
  onClose: () => void;
  targets: Target[];
  onSave: (report: Omit<Report, 'id' | 'date'>) => void;
}

export function ReportModal({ isOpen, onClose, targets, onSave }: ReportModalProps) {
  const [selectedTargetId, setSelectedTargetId] = useState('');
  const [actual, setActual] = useState(0);
  const [status, setStatus] = useState<TargetStatus>('Đang thực hiện');
  const [note, setNote] = useState('');
  const [reporter, setReporter] = useState(REPORTERS[0]);

  const selectedTarget = targets.find(t => t.id === selectedTargetId);

  if (!isOpen) return null;

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
        <motion.div 
          initial={{ opacity: 0, scale: 0.9, y: 20 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.9, y: 20 }}
          className="w-full max-w-2xl bg-white rounded-[32px] shadow-2xl overflow-hidden"
        >
          <div className="p-8 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
            <div>
              <h3 className="text-xl font-black text-slate-900 tracking-tight ">Gửi báo cáo vận hành</h3>
              <p className="text-xs font-bold text-slate-400   mt-1">Cập nhật tiến độ thực hiện chỉ tiêu định kỳ</p>
            </div>
            <button onClick={onClose} className="p-2 hover:bg-slate-200 rounded-xl transition-colors">
              <X className="w-6 h-6 text-slate-400" />
            </button>
          </div>

          <div className="p-8 space-y-6">
            <div className="space-y-4">
              <div className="space-y-2">
                <label className="text-[13px] font-black text-slate-400  ">Chọn chỉ tiêu cập nhật</label>
                <select 
                  value={selectedTargetId}
                  onChange={(e) => setSelectedTargetId(e.target.value)}
                  className="w-full h-14 px-4 rounded-2xl border border-slate-200 bg-slate-50 focus:outline-none focus:ring-4 focus:ring-blue-100 transition-all font-bold text-slate-900"
                >
                  <option value="">-- Chọn công việc/chỉ tiêu --</option>
                  {targets.map(t => (
                    <option key={t.id} value={t.id}>{t.name} ({t.group})</option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-4">
                 <div className="p-4 bg-blue-50/50 rounded-2xl border border-blue-100 flex flex-col">
                    <span className="text-[13px] font-black text-blue-400  mb-1">Số lượng kế hoạch</span>
                    <span className="text-lg font-black text-blue-900">{selectedTarget?.plan || 0} <span className="text-xs font-bold opacity-60">{selectedTarget?.unit || ''}</span></span>
                 </div>
                 <div className="p-4 bg-slate-50 rounded-2xl border border-slate-100 flex flex-col">
                    <span className="text-[13px] font-black text-slate-400  mb-1">Phụ trách trực tiếp</span>
                    <span className="text-sm font-black text-slate-700">{selectedTarget?.owner || 'Chưa xác định'}</span>
                 </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-2">
                  <label className="text-[13px] font-black text-slate-400  ">Số lượng thực hiện thực tế</label>
                  <div className="relative">
                    <input 
                      type="number" 
                      value={actual}
                      onChange={(e) => setActual(Number(e.target.value))}
                      className="w-full h-12 px-4 rounded-2xl border border-slate-200 bg-slate-50 focus:outline-none transition-all font-bold text-center text-lg"
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="text-[13px] font-black text-slate-400  ">Đánh giá trạng thái</label>
                  <select 
                    value={status}
                    onChange={(e) => setStatus(e.target.value as TargetStatus)}
                    className="w-full h-12 px-4 rounded-2xl border border-slate-200 bg-slate-50 focus:outline-none transition-all font-bold"
                  >
                    <option value="Đang thực hiện">Đang thực hiện</option>
                    <option value="Đạt">Đạt</option>
                    <option value="Vượt">Vượt</option>
                    <option value="Không đạt">Không đạt</option>
                  </select>
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-[13px] font-black text-slate-400  ">Ghi chú diễn giải</label>
                <textarea 
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  className="w-full h-24 p-4 rounded-2xl border border-slate-200 bg-slate-50 focus:outline-none transition-all font-medium text-sm"
                  placeholder="Nhập chi tiết quá trình thực hiện..."
                />
              </div>

              <div className="space-y-2">
                <label className="text-[13px] font-black text-slate-400  ">Người gửi báo cáo</label>
                <div className="relative">
                   <User className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                   <select 
                    value={reporter}
                    onChange={(e) => setReporter(e.target.value)}
                    className="w-full h-12 pl-12 pr-4 rounded-2xl border border-slate-200 bg-slate-50 focus:outline-none transition-all font-bold"
                  >
                    {REPORTERS.map(name => <option key={name} value={name}>{name}</option>)}
                  </select>
                </div>
              </div>
            </div>

            <div className="pt-6 border-t border-slate-100 flex justify-end gap-3">
              <button 
                onClick={onClose}
                className="px-6 py-3 rounded-2xl bg-slate-100 text-slate-600 text-sm font-black  transition-all hover:bg-slate-200"
              >Hủy bỏ</button>
              <button 
                onClick={() => {
                  if (!selectedTargetId) return alert('Vui lòng chọn chỉ tiêu!');
                  onSave({ targetId: selectedTargetId, actual, status, note, reporter });
                  onClose();
                }}
                className="px-8 py-3 rounded-2xl bg-blue-600 text-white text-sm font-black  shadow-lg shadow-blue-100 hover:bg-blue-700 flex items-center gap-2"
              >
                <Send className="w-4 h-4" />
                Gửi bản tin báo cáo
              </button>
            </div>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
