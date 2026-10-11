// Điện tự dùng Ialy / Ialy MR (MWh) — đọc /api/self-use (file "Sản lượng.xlsx" trên OneDrive EVN, cột H và L).
// Theo tháng: cột chồng (đỉnh cột = tổng 2 nhà máy). Theo ngày: đường (xu hướng trong tháng).
// 3 ô tổng: cả năm, cả tháng, cả ngày (chọn được).
import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import {
  BarChart, Bar, ComposedChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
} from 'recharts';

type Row = { ialy: number; ialyMR: number; genIaly: number; genMR: number };
type Data = { year: number; month: number; monthly: (Row & { month: number })[]; daily: (Row & { day: number })[]; latestDate: string | null; error?: string };

const C_IALY = '#1566b8';
const C_MR = '#e07d00';
const fmt = (v: number) => v.toLocaleString('vi-VN', { maximumFractionDigits: 2 });
const sum = (list: Row[]) => list.reduce(
  (a, r) => ({ ialy: a.ialy + r.ialy, ialyMR: a.ialyMR + r.ialyMR, genIaly: a.genIaly + (r.genIaly || 0), genMR: a.genMR + (r.genMR || 0) }),
  { ialy: 0, ialyMR: 0, genIaly: 0, genMR: 0 },
);

const tooltipStyle = { borderRadius: '12px', border: '1px solid #e3e9f1', boxShadow: '0 8px 24px rgb(4 33 31 / 0.12)' };

export function SelfUseChart({ idPrefix = '' }: { idPrefix?: string }) {
  const [mode, setMode] = useState<'month' | 'day'>('day');
  const [month, setMonth] = useState<number | null>(null);
  const [day, setDay] = useState<number | null>(null);
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let off = false;
    fetch(`/api/self-use${month ? `?month=${month}` : ''}`)
      .then((r) => r.json())
      .then((d: Data) => {
        if (off) return;
        if (d.error) { setError(d.error); return; }
        setError(null);
        setData(d);
        if (!month) setMonth(d.month);
        setDay(d.daily.length ? d.daily[d.daily.length - 1].day : null);
      })
      .catch(() => { if (!off) setError('Không kết nối được máy chủ'); });
    return () => { off = true; };
  }, [month]);

  const monthly = (data?.monthly || []).map((r) => ({ ...r, label: `T${r.month}`, total: r.ialy + r.ialyMR }));
  const daily = (data?.daily || []).map((r) => ({ ...r, label: String(r.day), total: r.ialy + r.ialyMR }));
  const yearT = sum(data?.monthly || []);
  const monthT = sum(data?.daily || []);
  const dayRow = (data?.daily || []).find((r) => r.day === day) || null;

  const tooltipFmt = (v: number, n: string) => [`${fmt(Number(v))} MWh`, n];

  return (
    <motion.div
      id={`${idPrefix}chart-self-use`}
      initial={{ opacity: 0, y: 26, scale: 0.985 }}
      whileInView={{ opacity: 1, y: 0, scale: 1 }}
      viewport={{ once: true, margin: '0px 0px -60px 0px' }}
      transition={{ duration: 0.52, ease: [0.16, 1, 0.3, 1] }}
      className="p-6 sm:p-8 bg-white rounded-lg border border-ink-200 shadow-sm flex flex-col col-span-1 lg:col-span-2 overflow-hidden hover-card"
    >
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 mb-5">
        <div>
          <h3 className="text-xl font-black text-slate-900 tracking-tighter leading-none">Điện tự dùng</h3>
          <p className="text-sm text-slate-500 font-medium mt-1">
            Đơn vị: MWh{data?.latestDate ? ` · số liệu đến ${data.latestDate.split('-').reverse().join('/')}` : ''}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex rounded-lg border border-ink-200 overflow-hidden text-[13px] font-bold" role="tablist">
            {(['day', 'month'] as const).map((m) => (
              <button key={m} role="tab" aria-selected={mode === m} onClick={() => setMode(m)} className={mode === m ? 'px-3 py-1.5 bg-brand-600 text-white' : 'px-3 py-1.5 bg-white text-slate-600 hover:bg-ink-50'}>
                {m === 'month' ? 'Theo tháng' : 'Theo ngày'}
              </button>
            ))}
          </div>
          <select value={month ?? ''} onChange={(e) => setMonth(+e.target.value)} aria-label="Chọn tháng" className="px-2 py-1.5 rounded-lg border border-ink-200 text-[13px] font-bold text-slate-700 bg-white">
            {Array.from({ length: 12 }, (_, i) => <option key={i + 1} value={i + 1}>Tháng {i + 1}</option>)}
          </select>
        </div>
      </div>

      {/* 3 ô tổng */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mb-6">
        <TotalBox title={`Năm ${data?.year ?? ''}`} t={data ? yearT : null} />
        <TotalBox title={`Tháng ${month ?? ''}/${data?.year ?? ''}`} t={data?.daily.length ? monthT : null} />
        <TotalBox
          title="Ngày"
          t={dayRow}
          picker={
            daily.length > 0 && (
              <select value={day ?? ''} onChange={(e) => setDay(+e.target.value)} aria-label="Chọn ngày" className="ml-2 px-1.5 py-0.5 rounded border border-ink-200 text-[12px] font-bold text-slate-700 bg-white normal-case tracking-normal">
                {daily.map((r) => <option key={r.day} value={r.day}>{r.day}/{month}</option>)}
              </select>
            )
          }
        />
      </div>

      <div className="flex items-center gap-4 mb-2 text-[13px] font-bold text-slate-600">
        <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-sm" style={{ background: C_IALY }} />Ialy</span>
        <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-sm" style={{ background: C_MR }} />Ialy mở rộng</span>
      </div>

      {error ? (
        <div className="h-[220px] flex items-center justify-center text-sm text-rose-600 text-center px-6">{error}</div>
      ) : (
        <div className="h-[320px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            {mode === 'month' ? (
              <BarChart data={monthly} id={`${idPrefix}bar-self-use`} barCategoryGap="28%">
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e3e9f1" />
                <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fontSize: 11, fontWeight: 700, fill: '#586476' }} />
                <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#586476' }} tickFormatter={(v) => Number(v).toLocaleString('vi-VN')} width={60} />
                <Tooltip cursor={{ fill: '#f3f6fa' }} contentStyle={tooltipStyle} formatter={tooltipFmt}
                  labelFormatter={(l, p) => `Tháng ${String(l).slice(1)} · tổng ${fmt(Number(p?.[0]?.payload?.total || 0))} MWh`} />
                <Bar dataKey="ialy" name="Ialy" stackId="a" fill={C_IALY} maxBarSize={36} />
                <Bar dataKey="ialyMR" name="Ialy mở rộng" stackId="a" fill={C_MR} radius={[5, 5, 0, 0]} maxBarSize={36} />
              </BarChart>
            ) : (
              <ComposedChart data={daily} id={`${idPrefix}line-self-use`} barGap={2} barCategoryGap="25%">
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e3e9f1" />
                <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fontSize: 11, fontWeight: 700, fill: '#586476' }} />
                {/* Trục trái: sản lượng phát (cột); trục phải: tự dùng (đường) */}
                <YAxis yAxisId="gen" axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#586476' }} tickFormatter={(v) => Number(v).toLocaleString('vi-VN')} width={60}
                  label={{ value: 'Sản lượng', angle: -90, position: 'insideLeft', style: { fontSize: 11, fill: '#586476' } }} />
                <YAxis yAxisId="use" orientation="right" axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#586476' }} tickFormatter={(v) => Number(v).toLocaleString('vi-VN')} width={50}
                  label={{ value: 'Tự dùng', angle: 90, position: 'insideRight', style: { fontSize: 11, fill: '#586476' } }} />
                <Tooltip contentStyle={tooltipStyle} formatter={tooltipFmt}
                  labelFormatter={(l) => `Ngày ${l}/${month}`} />
                <Bar yAxisId="gen" dataKey="genIaly" name="Sản lượng Ialy" fill={C_IALY} fillOpacity={0.3} radius={[4, 4, 0, 0]} maxBarSize={22} />
                <Bar yAxisId="gen" dataKey="genMR" name="Sản lượng Ialy MR" fill={C_MR} fillOpacity={0.3} radius={[4, 4, 0, 0]} maxBarSize={22} />
                <Line yAxisId="use" type="monotone" dataKey="ialy" name="Tự dùng Ialy" stroke={C_IALY} strokeWidth={2} dot={{ r: 3 }} activeDot={{ r: 5 }} />
                <Line yAxisId="use" type="monotone" dataKey="ialyMR" name="Tự dùng Ialy MR" stroke={C_MR} strokeWidth={2} dot={{ r: 3 }} activeDot={{ r: 5 }} />
              </ComposedChart>
            )}
          </ResponsiveContainer>
        </div>
      )}
    </motion.div>
  );
}

function TotalBox({ title, t, picker }: { title: string; t: Row | null; picker?: React.ReactNode }) {
  return (
    <div className="rounded-lg border border-ink-100 bg-ink-50/60 px-4 py-3">
      <div className="flex items-center text-[12px] font-bold uppercase tracking-wider text-brand-700">{title}{picker}</div>
      {t ? (
        <>
          <p className="mt-1 text-[22px] font-extrabold text-ink-900 tabular-nums leading-tight">
            {fmt(t.ialy + t.ialyMR)} <span className="text-[12px] font-semibold text-ink-400">MWh</span>
          </p>
          <p className="mt-1 text-[12.5px] text-slate-600">
            <span className="inline-block w-2 h-2 rounded-full mr-1" style={{ background: C_IALY }} />Ialy <b className="text-ink-900 tabular-nums">{fmt(t.ialy)}</b>
            <span className="inline-block w-2 h-2 rounded-full ml-3 mr-1" style={{ background: C_MR }} />Ialy MR <b className="text-ink-900 tabular-nums">{fmt(t.ialyMR)}</b>
          </p>
        </>
      ) : (
        <p className="mt-1 text-[13px] text-slate-400">Chưa có số liệu</p>
      )}
    </div>
  );
}
