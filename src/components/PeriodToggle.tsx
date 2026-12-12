// Nút chọn kỳ Tháng / Tuỳ chọn (từ ngày – đến ngày) cho các biểu đồ theo tháng.
import React from 'react';

/** Nút Tháng / Tuỳ chọn và ô chọn khoảng ngày (dùng chung cho biểu đồ theo tháng). */
export function PeriodToggle({ range, onRange, from, to, setFrom, setTo, children }: {
  range: boolean; onRange: (v: boolean) => void; from: string; to: string;
  setFrom: (v: string) => void; setTo: (v: string) => void; children?: React.ReactNode;
}) {
  const inp = 'bg-slate-50 border border-slate-200 rounded-lg px-2 py-1.5 text-sm font-bold text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500/20 cursor-pointer';
  return (
    <div className="flex flex-wrap items-center gap-2">
      <div className="flex rounded-lg border border-slate-200 bg-slate-50 p-0.5" role="group" aria-label="Kỳ số liệu">
        {([[false, 'Tháng'], [true, 'Tuỳ chọn']] as const).map(([v, l]) => (
          <button key={l} type="button" onClick={() => onRange(v)} aria-pressed={range === v}
            className={`px-3 py-1 text-sm font-bold rounded-md transition-colors ${range === v ? 'bg-white text-blue-700 shadow-sm' : 'text-slate-500 hover:text-slate-800'}`}>{l}</button>
        ))}
      </div>
      {range ? (
        <>
          <input type="date" aria-label="Từ ngày" value={from} max={to || undefined} onChange={(e) => e.target.value && setFrom(e.target.value)} className={inp} />
          <span className="text-xs font-bold text-slate-400">đến</span>
          <input type="date" aria-label="Đến ngày" value={to} min={from || undefined} onChange={(e) => e.target.value && setTo(e.target.value)} className={inp} />
        </>
      ) : children}
    </div>
  );
}
