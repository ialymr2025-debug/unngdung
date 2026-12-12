// Điện nhận từ lưới 500kV — đọc /api/grid-import (file "Sản lượng.xlsx" trên OneDrive EVN,
// cột "575M kWhNhan", "SL Ialy kWhNhan", "Tổng SL kWhNhan"). Đơn vị kWh.
import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { PeriodToggle } from './PeriodToggle';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, LabelList, Legend } from 'recharts';

type Day = { day: number; n575: number | null; ialy: number | null; total: number | null };
type Month = { month: string; n575: number; ialy: number; total: number; days: number };
type RDay = { date: string; n575: number | null; ialy: number | null; total: number | null };
type Data = { month: string | null; months: string[]; daily: Day[]; monthly: Month[]; error?: string; range?: RDay[] };

const C_IALY = '#1566b8';
const C_575 = '#e07d00'; // SL Ialy MR (cột 575M)
const fmt = (v: number) => v.toLocaleString('vi-VN', { maximumFractionDigits: 0 });
const label = (ym: string) => `${+ym.slice(5, 7)}/${ym.slice(0, 4)}`;
const short = (ym: string) => `T${+ym.slice(5, 7)}`;
// Tổng = 575M + SL Ialy (khớp chiều cao cột chồng); thiếu cả hai thì lấy cột "Tổng SL kWhNhan"
const totalOf = (r: { n575: number | null; ialy: number | null; total: number | null }) =>
  r.n575 == null && r.ialy == null ? r.total : (r.n575 || 0) + (r.ialy || 0);
const kShort = (v: number) => (v >= 1e6 ? `${(v / 1e6).toLocaleString('vi-VN', { maximumFractionDigits: 2 })}tr` : `${Math.round(v / 1000).toLocaleString('vi-VN')}k`);

const tooltipStyle = { borderRadius: '12px', border: '1px solid #e3e9f1', boxShadow: '0 8px 24px rgb(4 33 31 / 0.12)', fontSize: 13 };

function Tip({ active, payload, title }: { active?: boolean; payload?: { payload: any }[]; title: (p: any) => string }) {
  const d = active && payload?.[0]?.payload;
  if (!d) return null;
  const t = totalOf(d);
  return (
    <div className="rounded-xl border border-ink-200 bg-white px-3 py-2 text-sm shadow-lg">
      <p className="font-bold text-slate-900">{title(d)}</p>
      {t == null ? <p className="text-slate-500">Chưa có số liệu</p> : <>
        <p className="text-slate-600"><i className="inline-block w-2.5 h-2.5 rounded-sm mr-1.5 align-middle" style={{ background: C_IALY }} />SL Ialy: <b className="text-slate-900">{d.ialy == null ? '–' : `${fmt(d.ialy)} kWh`}</b></p>
        <p className="text-slate-600"><i className="inline-block w-2.5 h-2.5 rounded-sm mr-1.5 align-middle" style={{ background: C_575 }} />SL Ialy MR: <b className="text-slate-900">{d.n575 == null ? '–' : `${fmt(d.n575)} kWh`}</b></p>
        <p className="text-slate-600 border-t border-ink-200 mt-1 pt-1">Tổng: <b className="text-slate-900">{fmt(t)} kWh</b></p>
      </>}
    </div>
  );
}

export function GridImportChart() {
  const [month, setMonth] = useState('');
  const [range, setRange] = useState(false);
  const [rFrom, setRFrom] = useState('');
  const [rTo, setRTo] = useState('');
  const [data, setData] = useState<Data | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let off = false;
    setLoading(true);
    const q = new URLSearchParams();
    if (month) q.set('month', month);
    if (range && rFrom && rTo) { q.set('from', rFrom); q.set('to', rTo); }
    fetch(`/api/grid-import?${q}`)
      .then((r) => r.json())
      .then((d: Partial<Data>) => { if (!off) setData({ month: d.month ?? null, months: d.months || [], daily: d.daily || [], monthly: d.monthly || [], error: d.error, range: d.range }); })
      .catch(() => { if (!off) setData({ month: null, months: [], daily: [], monthly: [], error: 'Không tải được dữ liệu' }); })
      .finally(() => { if (!off) setLoading(false); });
    return () => { off = true; };
  }, [month, range, rFrom, rTo]);

  const cur = data?.month || '';
  const daily = data?.daily || [];
  const daysInMonth = cur ? new Date(+cur.slice(0, 4), +cur.slice(5, 7), 0).getDate() : 0;
  const days = Array.from({ length: daysInMonth }, (_, i) => {
    const d = daily.find((x) => x.day === i + 1);
    const row = { day: i + 1, n575: d?.n575 ?? null, ialy: d?.ialy ?? null, total: d?.total ?? null };
    return { ...row, sum: totalOf(row) };
  });
  const monthly = (data?.monthly || []).map((m) => ({ ...m, sum: totalOf(m) }));
  const curM = monthly.find((m) => m.month === cur);
  const lastDay = [...days].reverse().find((d) => d.sum != null);
  const prevM = monthly[monthly.findIndex((m) => m.month === cur) - 1];
  // Lần đầu bấm Tuỳ chọn: mặc định từ đầu tháng đang xem đến ngày có số liệu mới nhất
  useEffect(() => {
    if (range && !rFrom && cur) { const d = lastDay ? lastDay.day : 1; setRFrom(`${cur}-01`); setRTo(`${cur}-${String(d).padStart(2, '0')}`); }
  }, [range, cur]); // eslint-disable-line react-hooks/exhaustive-deps
  const rangeRows = (data?.range || []).map((d) => {
    const row = { day: `${+d.date.slice(8, 10)}/${+d.date.slice(5, 7)}`, n575: d.n575, ialy: d.ialy, total: d.total };
    return { ...row, sum: totalOf(row) };
  });
  const rSum = rangeRows.reduce((a, r) => ({ ialy: a.ialy + (r.ialy || 0), n575: a.n575 + (r.n575 || 0), sum: a.sum + (r.sum || 0) }), { ialy: 0, n575: 0, sum: 0 });
  const chartDays = range ? rangeRows : days;

  const tiles = range ? [
    { k: 'Tổng nhận trong khoảng', v: rangeRows.length ? `${fmt(rSum.sum)} kWh` : '–', hint: rFrom && rTo ? `${rFrom.split('-').reverse().join('/')} – ${rTo.split('-').reverse().join('/')}` : '' },
    { k: 'SL Ialy / SL Ialy MR', v: rangeRows.length ? `${fmt(rSum.ialy)} / ${fmt(rSum.n575)}` : '–', hint: 'kWh, cộng trong khoảng' },
    { k: 'Số ngày có số liệu', v: String(rangeRows.filter((r) => r.sum != null).length), hint: 'ngày' },
  ] : [
    { k: 'Tổng nhận trong tháng', v: curM?.sum != null ? `${fmt(curM.sum)} kWh` : '–', hint: lastDay ? `đến ngày ${lastDay.day}/${+cur.slice(5, 7)}` : '' },
    { k: 'SL Ialy / SL Ialy MR', v: curM ? `${fmt(curM.ialy)} / ${fmt(curM.n575)}` : '–', hint: 'kWh, lũy kế tháng' },
    { k: 'Tháng trước', v: prevM?.sum != null ? `${fmt(prevM.sum)} kWh` : '–', hint: prevM ? `tháng ${label(prevM.month)}` : '' },
  ];

  return (
    <motion.div
      initial={{ opacity: 0, y: 26, scale: 0.985 }}
      whileInView={{ opacity: 1, y: 0, scale: 1 }}
      viewport={{ once: true, margin: '0px 0px -60px 0px' }}
      transition={{ duration: 0.52, ease: [0.16, 1, 0.3, 1] }}
      className="p-4 sm:p-6 @3xl:p-8 bg-white rounded-lg border border-ink-200 shadow-sm flex flex-col col-span-1 @4xl:col-span-2 overflow-hidden hover-card"
    >
      <div className="flex justify-between items-start flex-wrap gap-4 mb-5">
        <div>
          <h3 className="text-xl font-black text-slate-900 tracking-tighter leading-none">Sản lượng điện nhận từ lưới 500kV</h3>
          <p className="text-sm text-slate-500 font-medium mt-1">Đơn vị: kWh</p>
        </div>
        <PeriodToggle range={range} onRange={setRange} from={rFrom} to={rTo} setFrom={setRFrom} setTo={setRTo}>
          <select id="grid-import-month" aria-label="Chọn tháng" value={cur} onChange={(e) => setMonth(e.target.value)} disabled={!data?.months.length}
            className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-1.5 text-sm font-bold text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500/20 cursor-pointer">
            {(data?.months || []).slice().reverse().map((m) => <option key={m} value={m}>Tháng {label(m)}</option>)}
          </select>
        </PeriodToggle>
      </div>

      {data?.error ? (
        <p className="text-sm text-red-600 py-10 text-center">{data.error}</p>
      ) : !loading && !data?.months.length ? (
        <p className="text-sm text-slate-500 py-10 text-center">Chưa có số liệu điện nhận trong file Sản lượng.xlsx.</p>
      ) : (
        <>
          <div className="grid grid-cols-1 @2xl:grid-cols-3 gap-3 mb-6">
            {tiles.map((t) => (
              <div key={t.k} className="rounded-lg border border-ink-200 bg-slate-50 px-4 py-3">
                <p className="text-xs font-bold text-slate-500">{t.k}</p>
                <p className="text-lg font-black text-slate-900 mt-1">{t.v}</p>
                {t.hint && <p className="text-xs text-slate-500">{t.hint}</p>}
              </div>
            ))}
          </div>

          <p className="text-sm font-bold text-slate-700 mb-2">{range ? 'Từng ngày trong khoảng' : 'Từng ngày trong tháng'}</p>
          <div className={`h-[240px] w-full transition-opacity ${loading ? 'opacity-50' : ''}`}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartDays} margin={{ top: 18, right: 8, bottom: 0, left: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e3e9f1" />
                <XAxis dataKey="day" tickLine={false} axisLine={false} interval="preserveStartEnd" tick={{ fontSize: 10, fill: '#586476' }} />
                <YAxis tickLine={false} axisLine={false} width={52} tick={{ fontSize: 11, fill: '#586476' }} tickFormatter={(v) => kShort(v)} />
                <Tooltip cursor={{ fill: '#f3f6fa' }} content={<Tip title={(d) => (range ? `Ngày ${d.day}` : `Ngày ${d.day}/${+cur.slice(5, 7)}`)} />} />
                <Legend verticalAlign="top" height={26} iconType="square" wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="ialy" name="SL Ialy" stackId="a" fill={C_IALY} maxBarSize={22} animationDuration={700} />
                <Bar dataKey="n575" name="SL Ialy MR" stackId="a" fill={C_575} maxBarSize={22} radius={[3, 3, 0, 0]} animationDuration={700}>
                  <LabelList dataKey="sum" position="top" formatter={(v: unknown) => (v == null || chartDays.length > 40 ? '' : kShort(Number(v)))} style={{ fill: '#131a26', fontSize: 9.5, fontWeight: 700 }} />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>

          <p className="text-sm font-bold text-slate-700 mt-6 mb-2">Theo tháng</p>
          <div className="h-[220px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={monthly} margin={{ top: 20, right: 8, bottom: 0, left: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e3e9f1" />
                <XAxis dataKey="month" tickFormatter={short} tickLine={false} axisLine={false} interval={0} tick={{ fontSize: 10, fill: '#586476' }} />
                <YAxis tickLine={false} axisLine={false} width={52} tick={{ fontSize: 11, fill: '#586476' }} tickFormatter={(v) => kShort(v)} />
                <Tooltip cursor={{ fill: '#f3f6fa' }} contentStyle={tooltipStyle} content={<Tip title={(m) => `Tháng ${label(m.month)}${m.month === cur && lastDay ? ` (đến ngày ${lastDay.day})` : ''}`} />} />
                <Bar dataKey="ialy" name="SL Ialy" stackId="m" fill={C_IALY} maxBarSize={36} animationDuration={800} />
                <Bar dataKey="n575" name="SL Ialy MR" stackId="m" fill={C_575} maxBarSize={36} radius={[4, 4, 0, 0]} animationDuration={800}>
                  <LabelList dataKey="sum" position="top" formatter={(v: unknown) => (Number(v) > 0 ? kShort(Number(v)) : '')} style={{ fill: '#131a26', fontSize: 10, fontWeight: 700 }} />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </>
      )}
    </motion.div>
  );
}
