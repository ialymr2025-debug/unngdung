// Hộp thoại "Sắp xếp biểu đồ" (mở từ menu tài khoản): kéo thả hoặc bấm mũi tên để đổi thứ tự, "Mặc định" để về như cũ.
import { useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, GripVertical, LayoutList, Loader2, X } from 'lucide-react';
import { applyOrder, ChartDef, CHART_GROUPS, saveChartOrder, useChartOrder } from '../lib/chartOrder';
import { cn } from '../lib/utils';

export function ChartOrderDialog() {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const on = () => setOpen(true);
    window.addEventListener('open-chart-order', on);
    return () => window.removeEventListener('open-chart-order', on);
  }, []);
  if (!open) return null;
  return <Dialog onClose={() => setOpen(false)} />;
}

function Dialog({ onClose }: { onClose: () => void }) {
  const [groupId, setGroupId] = useState(CHART_GROUPS[0].id);
  const group = CHART_GROUPS.find((g) => g.id === groupId)!;
  return <GroupEditor key={group.id} group={group} groupId={groupId} setGroupId={setGroupId} onClose={onClose} />;
}

function GroupEditor({ group, groupId, setGroupId, onClose }: {
  key?: string; group: (typeof CHART_GROUPS)[number]; groupId: string; setGroupId: (id: string) => void; onClose: () => void;
}) {
  const DEFS = group.defs;
  const GROUP = group.id;
  const current = useChartOrder(GROUP, DEFS);
  const [list, setList] = useState<ChartDef[]>(current);
  const [drag, setDrag] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  useEffect(() => { setList(current); }, [current.map((c) => c.id).join()]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose]);

  const move = (from: number, to: number) => {
    if (to < 0 || to >= list.length || from === to) return;
    const next = [...list];
    const [it] = next.splice(from, 1);
    next.splice(to, 0, it);
    setList(next);
  };
  const isDefault = list.every((d, i) => d.id === DEFS[i].id);

  const save = async () => {
    setBusy(true); setMsg('');
    try {
      const ok = await saveChartOrder(GROUP, isDefault ? null : list.map((d) => d.id));
      if (ok) onClose(); else setMsg('Đã áp dụng trên máy này; chưa lưu được lên máy chủ (cần chạy SQL user_prefs).');
    } catch (e) {
      setMsg(e instanceof Error ? e.message : 'Không lưu được');
    } finally { setBusy(false); }
  };

  return (
    <div className="fixed inset-0 z-[450] flex items-center justify-center p-3" role="dialog" aria-modal="true" aria-label="Sắp xếp biểu đồ">
      <div className="absolute inset-0 bg-black/50" onClick={onClose} />
      <div className="relative w-full max-w-md bg-white rounded-xl shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-ink-100">
          <div className="flex items-center gap-2.5">
            <LayoutList size={18} className="text-brand-600" />
            <div>
              <h3 className="text-[16px] font-bold text-ink-800">Sắp xếp biểu đồ</h3>
              <p className="text-[12.5px] text-ink-500">Chỉ áp dụng cho tài khoản của bạn</p>
            </div>
          </div>
          <button onClick={onClose} className="w-9 h-9 flex items-center justify-center rounded-md hover:bg-ink-50 text-ink-500" aria-label="Đóng"><X size={18} /></button>
        </div>

        <div className="flex gap-1 px-3 pt-3" role="tablist">
          {CHART_GROUPS.map((g) => (
            <button key={g.id} role="tab" aria-selected={g.id === groupId} onClick={() => setGroupId(g.id)}
              className={cn('px-3 py-1.5 rounded-full text-[13px] font-semibold border transition-colors',
                g.id === groupId ? 'bg-brand-600 border-brand-600 text-white' : 'bg-white border-ink-200 text-ink-600 hover:border-brand-400')}>
              {g.label}
            </button>
          ))}
        </div>
        <ul className="p-3 space-y-1.5">
          {list.map((d, i) => (
            <li key={d.id} draggable
              onDragStart={() => setDrag(i)}
              onDragOver={(e) => { e.preventDefault(); if (drag !== null && drag !== i) { move(drag, i); setDrag(i); } }}
              onDragEnd={() => setDrag(null)}
              className={cn('flex items-center gap-2 px-3 py-2.5 rounded-lg border bg-white select-none',
                drag === i ? 'border-brand-400 bg-brand-50 shadow' : 'border-ink-200')}>
              <GripVertical size={16} className="text-ink-300 cursor-grab shrink-0" />
              <span className="w-6 text-[12px] font-bold text-ink-400 tabular-nums">{i + 1}</span>
              <span className="flex-1 text-[14px] text-ink-800">{d.label}</span>
              <button onClick={() => move(i, i - 1)} disabled={i === 0} aria-label={`Đưa ${d.label} lên`}
                className="w-8 h-8 flex items-center justify-center rounded-md text-ink-500 hover:bg-ink-50 disabled:opacity-25"><ArrowUp size={15} /></button>
              <button onClick={() => move(i, i + 1)} disabled={i === list.length - 1} aria-label={`Đưa ${d.label} xuống`}
                className="w-8 h-8 flex items-center justify-center rounded-md text-ink-500 hover:bg-ink-50 disabled:opacity-25"><ArrowDown size={15} /></button>
            </li>
          ))}
        </ul>

        {msg && <p className="px-5 pb-2 text-[12.5px] text-amber-700">{msg}</p>}
        <div className="flex items-center justify-between gap-2 px-5 py-4 border-t border-ink-100 bg-ink-50/50">
          <button onClick={() => setList(applyOrder(DEFS, null))} disabled={isDefault}
            className="px-3 py-2 rounded-md text-[13px] font-semibold text-ink-600 hover:bg-ink-100 disabled:opacity-40">Về mặc định</button>
          <div className="flex gap-2">
            <button onClick={onClose} className="px-4 py-2 rounded-md border border-ink-200 bg-white text-[13px] font-semibold text-ink-700 hover:bg-ink-50">Huỷ</button>
            <button onClick={save} disabled={busy}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-brand-600 text-white text-[13px] font-semibold hover:bg-brand-700 disabled:opacity-60">
              {busy && <Loader2 size={14} className="animate-spin" />} Lưu
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
