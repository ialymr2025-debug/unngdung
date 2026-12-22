// Điện nhận từ lưới 500kV — đọc /api/grid-import (file "Sản lượng.xlsx" trên OneDrive EVN,
// cột "575M kWhNhan", "C51/C52 kWhNhan", "Tổng SL kWhNhan"). Đơn vị kWh.
// SL Ialy và SL Ialy MR vẽ hai khung riêng (mỗi bên một thang đo) chung trục ngày, kèm vạch trung bình;
// các tháng so với nhau theo trung bình ngày để tháng chưa hết vẫn so được.
import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { PeriodToggle } from './PeriodToggle';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, LabelList, ReferenceLine } from 'recharts';

type Day = { day: number; n575: number | null; ialy: number | null; total: number | null };
type Month = { month: string; n575: number; ialy: number; total: number; days: number; daysIaly: number; days575: number };
type RDay = { date: string; n575: number | null; ialy: number | null; total: number | null };
type Data = { month: string | null; months: string[]; daily: Day[]; monthly: Month[]; error?: string; range?: RDay[] };

const C_IALY = '#1566b8';
const C_575 = '#e07d00'; // SL Ialy MR (cột 575M)
const fmt = (v: number) => v.toLocaleString('vi-VN', { maximumFractionDigits: 0 });
const label = (ym: string) => `${+ym.slice(5, 7)}/${ym.slice(0, 4)}`;
const daysOf = (ym: string) => new Date(+ym.slice(0, 4), +ym.slice(5, 7), 0).getDate();
// Tổng = 575M + SL Ialy (khớp chiều cao cột chồng); thiếu cả hai thì lấy cột "Tổng SL kWhNhan"
const totalOf = (r: { n575: number | null; ialy: number | null; total: number | null }) =>
  r.n575 == null && r.ialy == null ? r.total : (r.n575 || 0) + (r.ialy || 0);
const axisK = (v: number) => (v ? `${(v / 1000).toLocaleString('vi-VN', { maximumFractionDigits: 1 })}k` : '0');
const div = (a: number, n: number) => (n ? a / n : null);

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

type Row = { day: number | string; n575: number | null; ialy: number | null; total: number | null; sum: number | null };

/** Một bên (Ialy hoặc Ialy MR): cột từng ngày, vạch nét đứt là mức trung bình để so. */
function Panel({ name, k, color, rows, sum, avg, avgLabel, height, showDays, title }: {
  name: string; k: 'ialy' | 'n575'; color: string; rows: Row[]; sum: number | null; avg: number | null; avgLabel: string;
  height: number; showDays?: boolean; title: (d: Row) => string;
}) {
  const have = rows.map((r) => r[k]).filter((v): v is number => v != null && v > 0);
  const hi = Math.max(...have), lo = Math.min(...have);
  const iHi = rows.findIndex((r) => r[k] === hi), iLo = rows.findIndex((r) => r[k] === lo);
  // Chỉ ghi số ngày cao nhất và thấp nhất. Gắn nhãn vào từng dòng dữ liệu, không dựa vào thứ tự cột
  // (recharts bỏ qua cột bằng 0 nên thứ tự bị lệch).
  const data = rows.map((r, i) => ({ ...r, mark: i === iHi || i === iLo ? r[k] : null }));
  const Mark = (p: { x?: number | string; y?: number | string; width?: number | string; value?: number | string | null }) => {
    if (p.value == null) return null;
    const v = Number(p.value), w = Number(p.width);
    if (v !== hi && w < 12) return null; // cột hẹp (điện thoại): chỉ ghi ngày cao nhất
    const i = v === hi ? iHi : iLo;
    return <text x={Number(p.x) + w / 2} y={Number(p.y) - 5} textAnchor={i === 0 ? 'start' : i === rows.length - 1 ? 'end' : 'middle'} fontSize={11} fontWeight={700}
      fill="#131a26" stroke="#fff" strokeWidth={3} paintOrder="stroke">{fmt(v)}</text>;
  };
  return (
    <div>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 mb-1">
        <p className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
          <i className="w-2.5 h-2.5 rounded-sm" style={{ background: color }} />{name}
          {sum != null && <span className="font-semibold text-slate-500 tabular-nums">{fmt(sum)} kWh</span>}
        </p>
        {avg != null && <p className="text-xs font-medium text-slate-500 flex items-center gap-1.5 tabular-nums"><i className="w-4 border-t-2 border-dashed border-slate-500" />{avgLabel}: {fmt(avg)} kWh/ngày</p>}
      </div>
      <div style={{ height }}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 18, right: 8, bottom: showDays ? 0 : 8, left: 0 }}>
            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e3e9f1" />
            <XAxis dataKey="day" hide={!showDays} tickLine={false} axisLine={false} interval="preserveStartEnd" tick={{ fontSize: 10, fill: '#586476' }} />
            <YAxis tickLine={false} axisLine={false} width={44} tickCount={4} interval={0} tick={{ fontSize: 11, fill: '#586476' }} tickFormatter={axisK} />
            <Tooltip cursor={{ fill: '#f3f6fa' }} wrapperStyle={{ zIndex: 5 }} content={<Tip title={title} />} />
            <Bar dataKey={k} fill={color} maxBarSize={22} radius={[3, 3, 0, 0]} isAnimationActive={false}>
              <LabelList dataKey="mark" content={<Mark />} />
            </Bar>
            {avg != null && <ReferenceLine y={avg} ifOverflow="extendDomain" stroke="#586476" strokeWidth={1.5} strokeDasharray="6 4" />}
          </BarChart>
        </ResponsiveContainer>
      </div>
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
  const daysInMonth = cur ? daysOf(cur) : 0;
  const days = Array.from({ length: daysInMonth }, (_, i) => {
    const d = daily.find((x) => x.day === i + 1);
    const row = { day: i + 1, n575: d?.n575 ?? null, ialy: d?.ialy ?? null, total: d?.total ?? null };
    return { ...row, sum: totalOf(row) };
  });
  const monthly = (data?.monthly || []).map((m) => { const sum = totalOf(m) || 0; return { ...m, sum, avg: div(sum, m.days) || 0 }; });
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
  const rows: Row[] = range ? rangeRows : days;
  const count = (k: 'ialy' | 'n575' | 'sum') => rows.filter((r) => r[k] != null).length;

  // Vạch so sánh: xem tháng thì lấy trung bình tháng trước, xem khoảng tuỳ chọn thì lấy trung bình của chính khoảng đó
  const avgIaly = range ? div(rSum.ialy, count('ialy')) : prevM ? div(prevM.ialy, prevM.daysIaly) : null;
  const avg575 = range ? div(rSum.n575, count('n575')) : prevM ? div(prevM.n575, prevM.days575) : null;
  const avgLabel = range ? 'Trung bình khoảng này' : prevM ? `Trung bình tháng ${+prevM.month.slice(5, 7)}` : '';
  const total = range ? (rangeRows.length ? rSum.sum : null) : curM ? curM.sum : null;
  const avgNow = range ? div(rSum.sum, count('sum')) : curM ? curM.avg : null;
  const pct = !range && curM && prevM && prevM.avg ? Math.round((curM.avg / prevM.avg - 1) * 100) : null;
  const vnDay = (iso: string) => iso.split('-').reverse().join('/');
  const maxAvg = Math.max(1, ...monthly.map((m) => m.avg));
  const dayTitle = (d: Row) => (range ? `Ngày ${d.day}` : `Ngày ${d.day}/${+cur.slice(5, 7)}`);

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
          <div className="mb-5">
            <p className="flex flex-wrap items-baseline gap-x-3">
              <span className="text-2xl font-black text-slate-900 tabular-nums">{total == null ? '–' : `${fmt(total)} kWh`}</span>
              <span className="text-sm text-slate-500">
                {range ? (rFrom && rTo ? `${vnDay(rFrom)} – ${vnDay(rTo)}, ${count('sum')} ngày có số liệu` : '')
                  : cur ? `tháng ${label(cur)}${lastDay && Number(lastDay.day) < daysInMonth ? `, đến ngày ${lastDay.day}` : ''}` : ''}
              </span>
            </p>
            {avgNow != null && (
              <p className="text-sm text-slate-600 mt-1">
                Trung bình <b className="text-slate-900 tabular-nums">{fmt(avgNow)} kWh/ngày</b>
                {pct != null && <>, <b className="text-slate-900">{pct > 0 ? `▲ cao hơn ${pct}%` : pct < 0 ? `▼ thấp hơn ${-pct}%` : 'bằng'}</b> so với tháng {+prevM!.month.slice(5, 7)}</>}
              </p>
            )}
          </div>

          <div className={`space-y-4 transition-opacity ${loading ? 'opacity-50' : ''}`}>
            <Panel name="SL Ialy" k="ialy" color={C_IALY} rows={rows} sum={range ? rSum.ialy : curM?.ialy ?? null} avg={avgIaly} avgLabel={avgLabel} height={190} title={dayTitle} />
            <Panel name="SL Ialy MR" k="n575" color={C_575} rows={rows} sum={range ? rSum.n575 : curM?.n575 ?? null} avg={avg575} avgLabel={avgLabel} height={150} showDays title={dayTitle} />
          </div>

          <div className="flex flex-wrap items-baseline justify-between gap-x-4 mt-7 mb-2">
            <p className="text-sm font-bold text-slate-900">So các tháng</p>
            <p className="text-xs font-medium text-slate-500">Trung bình mỗi ngày, Ialy và Ialy MR cộng lại</p>
          </div>
          <div className="space-y-2">
            {monthly.map((m) => (
              <div key={m.month} className="grid grid-cols-[44px_minmax(0,1fr)] @2xl:grid-cols-[44px_minmax(0,1fr)_230px] items-center gap-x-0 text-[13px]"
                title={`Tháng ${label(m.month)}: SL Ialy ${fmt(m.ialy)} kWh, SL Ialy MR ${fmt(m.n575)} kWh`}>
                <span className={m.month === cur ? 'font-bold text-slate-900' : 'text-slate-500'}>T{+m.month.slice(5, 7)}</span>
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="h-5 flex gap-0.5 rounded overflow-hidden" style={{ width: `${(m.avg / maxAvg) * 62}%`, opacity: range || m.month === cur ? 1 : 0.5 }}>
                    <i className="h-full" style={{ flexGrow: m.ialy, background: C_IALY }} />
                    <i className="h-full" style={{ flexGrow: m.n575, background: C_575 }} />
                  </div>
                  <span className="font-bold text-slate-900 tabular-nums whitespace-nowrap">{fmt(m.avg)} kWh</span>
                </div>
                <span className="col-start-2 @2xl:col-start-3 @2xl:text-right text-xs text-slate-500 tabular-nums">{m.days >= daysOf(m.month) ? 'cả tháng' : `${m.days} ngày`}: {fmt(m.sum)} kWh</span>
              </div>
            ))}
          </div>
        </>
      )}
    </motion.div>
  );
}
