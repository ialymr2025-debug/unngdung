import React, { useState, useEffect, useRef } from 'react';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, LabelList, Cell, ReferenceLine
} from 'recharts';
import { RefreshCw, Activity, Droplets, AlertTriangle, CheckCircle2 } from 'lucide-react';
import { fetchWastewaterData, fetchWastewaterRange, RangeDay, WastewaterData, WastewaterKey, WastewaterLimits } from '../services/wastewaterService';
import { cn } from '../lib/utils';
import { useWastewaterLimits } from '../lib/thresholds';

// Giới hạn xả thải cho phép (m³/ngày) do admin nhập ở trang Quản trị (useWastewaterLimits).
const SERIES: { key: WastewaterKey; name: string; color: string }[] = [
  { key: 'production', name: 'Sản xuất Ialy', color: '#0b4f9c' },
  { key: 'productionMR', name: 'Sản xuất Ialy MR', color: '#2f86cf' },
  { key: 'domestic', name: 'Sinh hoạt Ialy MR', color: '#d97400' },
];
const C_OVER = '#d92d20';
// Nước thải sinh hoạt bằng 0 từ chừng này ngày liền trở lên thì nhắc kiểm tra (đồng hồ đo / hệ thống có thể không hoạt động).
const ZERO_ALERT_DAYS = 3;
// Làm tròn đỉnh trục lên bội số chẵn của bậc 10 (660 → 800, 4,2 → 6) để vạch chia trục là số tròn.
const niceCeil = (x: number) => { const p = 10 ** Math.floor(Math.log10(x)); return Math.ceil(x / (2 * p)) * 2 * p; };
const num = (v: number) => v.toLocaleString('vi-VN', { maximumFractionDigits: 3 });

type Row = Record<string, unknown> & { over?: WastewaterLimits };
type Series = (typeof SERIES)[number];

/** Xem Ngày: mỗi hệ thống một thanh mức so với giới hạn ngày. */
function DayGauge({ s, value: raw, limit }: { s: Series; value: number | null; limit: number }) {
  if (raw === null) {
    return (
      <div className="p-4 rounded-2xl border bg-slate-50 border-slate-100">
        <p className="flex items-center gap-2 text-[13px] font-bold text-slate-600">
          <span className="w-2.5 h-2.5 rounded-full" style={{ background: s.color }} />{s.name}
        </p>
        <p className="mt-1 text-[15px] font-bold text-slate-400">Chưa có số liệu</p>
      </div>
    );
  }
  const value = raw;
  const over = value > limit;
  const pct = limit > 0 ? (value / limit) * 100 : 0;
  return (
    <div className={cn('p-4 rounded-2xl border', over ? 'bg-rose-50 border-rose-200' : 'bg-slate-50 border-slate-100')}>
      <p className="flex items-center gap-2 text-[13px] font-bold text-slate-600">
        <span className="w-2.5 h-2.5 rounded-full" style={{ background: s.color }} />{s.name}
      </p>
      <p className={cn('mt-1 text-2xl font-black tracking-tight', over ? 'text-rose-700' : 'text-slate-900')}>
        {num(value)}<span className="ml-1 text-[13px] font-bold text-slate-500">m³</span>
      </p>
      <div className="mt-3 h-2.5 rounded-full bg-slate-200/70 overflow-hidden">
        <div className="h-full rounded-full transition-[width] duration-700" style={{ width: `${Math.min(pct, 100)}%`, background: over ? C_OVER : s.color }} />
      </div>
      <p className={cn('mt-2 text-[12px] font-semibold', over ? 'text-rose-700' : 'text-slate-500')}>
        {over
          ? <>⚠ Vượt {num(value - limit)} m³ ({Math.round(pct)}% giới hạn {num(limit)})</>
          : <>{Math.round(pct)}% giới hạn {num(limit)} m³/ngày</>}
      </p>
    </div>
  );
}

/** Xem Tháng / Năm: mỗi hệ thống một biểu đồ riêng, một trục, một vạch giới hạn (không dùng 2 trục). */
function SeriesPanel({ s, rows, yearly, limit, noLabels }: { s: Series; rows: Row[]; yearly: boolean; limit: number; noLabels?: boolean }) {
  const val = (r: Row) => Number(r[s.key] || 0);
  const isOver = (r: Row) => (yearly ? (r.over?.[s.key] || 0) > 0 : val(r) > limit);
  const overCount = yearly ? rows.reduce((a, r) => a + (r.over?.[s.key] || 0), 0) : rows.filter(isOver).length;
  const peak = rows.reduce<Row | null>((m, r) => (!m || val(r) > val(m) ? r : m), null);
  const max = peak ? val(peak) : 0;
  // Xem Tháng: ghi số trên cột khi khung đủ rộng (kể cả số 0); ngày chưa có số liệu (null) để trống.
  const boxRef = useRef<HTMLDivElement>(null);
  const [wide, setWide] = useState(false);
  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setWide(e.contentRect.width >= 700));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return (
    <div ref={boxRef}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 mb-1">
        <p className="flex items-center gap-2 text-[13px] font-black text-slate-800">
          <span className="w-2.5 h-2.5 rounded-full" style={{ background: s.color }} />{s.name}
          <span className="font-semibold text-slate-400">· giới hạn {num(limit)} m³/ngày</span>
        </p>
        <p className={cn('text-[12px] font-bold', overCount ? 'text-rose-600' : 'text-emerald-700')}>
          {overCount ? `⚠ ${overCount} ngày vượt` : 'Trong giới hạn'}
          {!yearly && peak && max > 0 && <span className="ml-2 font-semibold text-slate-500">cao nhất {num(max)} m³ ({String(peak.date)})</span>}
        </p>
      </div>
      <div className="h-[140px]">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={rows} margin={{ top: yearly || wide ? 16 : 8, right: 8, left: 0, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e3e9f1" />
            <XAxis dataKey={yearly ? 'name' : 'date'} interval={yearly ? 0 : 'preserveStartEnd'} axisLine={false} tickLine={false} tick={{ fill: '#586476', fontSize: 10, fontWeight: 700 }} />
            <YAxis width={44} axisLine={false} tickLine={false} tick={{ fill: '#586476', fontSize: 10, fontWeight: 700 }} tickFormatter={(v) => num(Number(v))}
              domain={yearly ? [0, 'auto'] : [0, niceCeil(Math.max(max, limit) * 1.1)]} />
            <Tooltip cursor={{ fill: '#f3f6fa' }}
              contentStyle={{ borderRadius: 12, border: '1px solid #e3e9f1', boxShadow: '0 8px 24px rgb(4 33 31 / 0.12)', fontSize: 12 }}
              labelFormatter={(l) => (yearly ? String(l).replace('T', 'Tháng ') : `Ngày ${l}`)}
              formatter={(v, _n, item) => {
                const r = item.payload as Row;
                const extra = isOver(r) ? (yearly ? ` · ⚠ ${r.over?.[s.key]} ngày vượt` : ` · ⚠ vượt ${num(limit)}`) : '';
                if (v == null) return ['Chưa có số liệu', s.name];
                return [`${num(Number(v))} m³${extra}`, s.name];
              }} />
            {!yearly && (
              <ReferenceLine y={limit} stroke={C_OVER} strokeDasharray="6 4" strokeWidth={1.5}
                label={{ value: `Giới hạn ${num(limit)}`, position: 'insideTopRight', fill: C_OVER, fontSize: 10, fontWeight: 700 }} />
            )}
            {/* minPointSize: ngày ghi số 0 vẫn có vạch mỏng để phân biệt với ngày chưa có số liệu */}
            <Bar dataKey={s.key} fill={s.color} radius={[3, 3, 0, 0]} maxBarSize={yearly ? 28 : 14} animationDuration={600} minPointSize={yearly ? 0 : 2}>
              {rows.map((r, i) => <Cell key={i} fill={isOver(r) ? C_OVER : s.color} />)}
              {!yearly && wide && !noLabels && <LabelList dataKey={s.key} position="top" formatter={(v: unknown) => (v == null ? '' : Number(v).toLocaleString('vi-VN', { maximumFractionDigits: 3 }))} style={{ fill: '#131a26', fontSize: 9, fontWeight: 700 }} />}
              {yearly && <LabelList dataKey={s.key} position="top" formatter={(v: unknown) => (Number(v) > 0 ? num(Number(v)) : '')} style={{ fill: '#131a26', fontSize: 9, fontWeight: 700 }} />}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

const isoOf = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const vnDate = (iso: string) => `${+iso.slice(8, 10)}/${+iso.slice(5, 7)}/${iso.slice(0, 4)}`;

/** Xem Khoảng: chọn từ ngày – đến ngày, tính tổng lưu lượng từng hệ thống và vẽ từng ngày. */
function RangeView({ latest, limits }: { latest?: string; limits: WastewaterLimits }) {
  const end0 = latest || isoOf(new Date(Date.now() - 86400000));
  const [from, setFrom] = useState(`${end0.slice(0, 8)}01`);
  const [to, setTo] = useState(end0);
  const [rows, setRows] = useState<RangeDay[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState('');
  const limKey = `${limits.production},${limits.productionMR},${limits.domestic}`;

  useEffect(() => {
    if (!from || !to) return;
    let off = false;
    setLoading(true); setErr('');
    fetchWastewaterRange(from, to, limits)
      .then((r) => { if (!off) setRows(r); })
      .catch((e) => { if (!off) setErr(e?.message || 'Lỗi tải dữ liệu nước thải'); })
      .finally(() => { if (!off) setLoading(false); });
    return () => { off = true; };
  }, [from, to, limKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const preset = (days: number | 'month' | 'year') => {
    const e = new Date(`${end0}T00:00:00`);
    const s = days === 'month' ? new Date(e.getFullYear(), e.getMonth(), 1)
      : days === 'year' ? new Date(e.getFullYear(), 0, 1)
      : new Date(e.getFullYear(), e.getMonth(), e.getDate() - days + 1);
    setFrom(isoOf(s)); setTo(end0);
  };

  const list = rows || [];
  const totals = SERIES.map((s) => {
    const vals = list.map((r) => r[s.key]).filter((v): v is number => v != null);
    return { s, sum: vals.reduce((a, v) => a + v, 0), days: vals.length, over: vals.filter((v) => v > limits[s.key]).length };
  });
  const grand = totals.reduce((a, t) => a + t.sum, 0);
  const span = list.length;
  const [a, b] = from <= to ? [from, to] : [to, from];
  const tooLong = +b.slice(0, 4) - +a.slice(0, 4) > 2;
  const inputCls = 'px-3 py-2 rounded-xl bg-paper-white border border-hairline text-[14px] text-ink-black focus:outline-none focus:border-ink-black';

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center gap-2">
        <label className="flex items-center gap-2 text-[13px] font-bold text-slate-500">Từ
          <input type="date" value={from} max={to} onChange={(e) => e.target.value && setFrom(e.target.value)} className={inputCls} />
        </label>
        <label className="flex items-center gap-2 text-[13px] font-bold text-slate-500">Đến
          <input type="date" value={to} min={from} onChange={(e) => e.target.value && setTo(e.target.value)} className={inputCls} />
        </label>
        <div className="flex flex-wrap gap-1.5">
          {([[7, '7 ngày'], [30, '30 ngày'], ['month', 'Tháng này'], ['year', 'Từ đầu năm']] as const).map(([k, l]) => (
            <button key={l} type="button" onClick={() => preset(k)}
              className="px-3 py-1.5 rounded-full border border-slate-200 text-[12.5px] font-bold text-slate-600 hover:border-blue-400 hover:bg-blue-50">{l}</button>
          ))}
        </div>
      </div>
      {tooLong && <p className="text-[12.5px] font-semibold text-amber-700">Khoảng dài quá 3 năm: chỉ tính 3 năm đầu.</p>}

      {err ? (
        <p className="p-6 text-center text-[13px] font-bold text-rose-600 bg-rose-50 rounded-2xl border border-rose-100">{err}</p>
      ) : loading && !rows ? (
        <div className="h-[240px] flex items-center justify-center"><div className="w-12 h-12 border-4 border-slate-100 border-t-blue-600 rounded-full animate-spin" /></div>
      ) : (
        <div className={cn('flex flex-col gap-5 transition-opacity', loading && 'opacity-50')}>
          <div className="grid grid-cols-1 @xl:grid-cols-2 @3xl:grid-cols-4 gap-3">
            {totals.map((t) => (
              <div key={t.s.key} className="p-4 rounded-2xl bg-slate-50 border border-slate-100" style={{ borderTop: `3px solid ${t.s.color}` }}>
                <p className="text-[12px] font-semibold text-slate-500">{t.s.name}</p>
                <p className="mt-1 whitespace-nowrap text-xl font-black text-ink-900 tracking-tight">{num(t.sum)}<span className="ml-1 text-[12px] font-bold text-slate-500">m³</span></p>
                <p className="text-[11.5px] font-semibold text-slate-500">
                  {t.days}/{span} ngày có số liệu{t.days ? ` · TB ${num(t.sum / t.days)} m³/ngày` : ''}
                  {t.over > 0 && <span className="text-rose-600"> · {t.over} ngày vượt</span>}
                </p>
              </div>
            ))}
            <div className="p-4 rounded-2xl bg-blue-50 border border-blue-100" style={{ borderTop: '3px solid #131a26' }}>
              <p className="text-[12px] font-semibold text-slate-600">Tổng cộng 3 hệ thống</p>
              <p className="mt-1 whitespace-nowrap text-xl font-black text-ink-900 tracking-tight">{num(grand)}<span className="ml-1 text-[12px] font-bold text-slate-500">m³</span></p>
              <p className="text-[11.5px] font-semibold text-slate-500">{vnDate(a)} – {vnDate(b)} ({span} ngày)</p>
            </div>
          </div>
          {span > 0 && (
            <div className="flex flex-col gap-6">
              {SERIES.map((s) => <React.Fragment key={s.key}><SeriesPanel s={s} rows={list as unknown as Row[]} yearly={false} limit={limits[s.key]} noLabels={span > 31} /></React.Fragment>)}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function WastewaterChart() {
  const [data, setData] = useState<WastewaterData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filterType, setFilterType] = useState<'daily' | 'monthly' | 'yearly' | 'range'>('daily');
  
  const [selectedDate, setSelectedDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() - 1);
    return d.toISOString().split('T')[0];
  });
  const [selectedMonth, setSelectedMonth] = useState(new Date().getMonth() + 1);
  const [selectedYear, setSelectedYear] = useState(new Date().getFullYear());
  const limits = useWastewaterLimits();
  const limKey = `${limits.production},${limits.productionMR},${limits.domestic}`;

  const loadData = async (isInitial = false) => {
    setLoading(true);
    setError(null);
    try {
      const result = await fetchWastewaterData(
        isInitial ? undefined : selectedDate,
        selectedMonth,
        selectedYear,
        limits
      );
      setData(result);
      if (isInitial && result.latestDate) {
        setSelectedDate(result.latestDate);
        const latest = new Date(result.latestDate);
        setSelectedMonth(latest.getMonth() + 1);
        setSelectedYear(latest.getFullYear());
      }
    } catch (err: any) {
      setError(err.message || 'Lỗi tải dữ liệu nước thải');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData(true);
  }, []);

  // Effect for changes after initial load
  useEffect(() => {
    if (data) {
      const run = async () => {
        setLoading(true);
        try {
          const result = await fetchWastewaterData(selectedDate, selectedMonth, selectedYear, limits);
          setData(result);
        } catch (err: any) {
          setError(err.message || 'Lỗi tải dữ liệu nước thải');
        } finally {
          setLoading(false);
        }
      };
      run();
    }
  }, [selectedDate, selectedMonth, selectedYear, limKey]); // đổi ngưỡng thì tải lại để đếm lại ngày vượt

  // Ngày: đúng ngày đang chọn · Tháng: từng ngày của tháng · Năm: tổng từng tháng của năm.
  const chartData: Row[] = filterType === 'daily'
    ? (data?.daily.filter(d => {
        const [day, month] = d.date.split('/');
        const sel = new Date(selectedDate);
        return parseInt(day) === sel.getDate() && parseInt(month) === (sel.getMonth() + 1);
      }) || [])
    : filterType === 'monthly' ? (data?.daily || [])
    : (data?.monthly || []).map((m) => ({ ...m, name: m.name.replace('Tháng ', 'T') }));

  // Cảnh báo vượt giới hạn: Ngày/Tháng so từng ngày; Năm cộng số ngày vượt của từng tháng (máy chủ tính sẵn).
  const byDay = filterType !== 'yearly';
  const warnings = SERIES.flatMap((s) => {
    if (byDay) {
      const days = chartData.filter((r) => Number(r[s.key] || 0) > limits[s.key]);
      if (!days.length) return [];
      const list = days.map((r) => `${r.date}: ${num(Number(r[s.key]))} m³`).join(' · ');
      return [`${s.name} vượt ${num(limits[s.key])} m³/ngày — ${filterType === 'daily' ? list : `${days.length} ngày (${list})`}`];
    }
    const n = chartData.reduce((a, m) => a + (m.over?.[s.key] || 0), 0);
    return n ? [`${s.name}: ${n} ngày vượt ${num(limits[s.key])} m³/ngày trong năm ${selectedYear}`] : [];
  });

  return (
    <div className="bg-white rounded-[40px] border border-slate-100 shadow-sm overflow-hidden p-5 @xl:p-8 col-span-1 @4xl:col-span-2">
      <div className="flex flex-col @4xl:flex-row @4xl:items-center justify-between gap-6 mb-8">
        <div className="flex items-center gap-6">
          <div className="w-14 h-14 bg-blue-50 text-blue-600 rounded-[22px] flex items-center justify-center">
            <Droplets size={28} />
          </div>
          <div>
            <h3 className="text-xl font-black text-slate-900 tracking-tight ">Hệ thống xử lý nước thải</h3>
            <p className="text-xs font-bold text-slate-400   mt-1">Giám sát lưu lượng nước thải sản xuất & sinh hoạt</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex bg-slate-50 p-1.5 rounded-[18px] border border-slate-100">
            {(['daily', 'monthly', 'yearly', 'range'] as const).map((type) => (
              <button
                key={type}
                onClick={() => setFilterType(type)}
                className={cn(
                  "px-5 py-2.5 rounded-[12px] text-[13px] font-black   transition-all",
                  filterType === type ? "bg-white text-blue-600 shadow-sm ring-1 ring-slate-100" : "text-slate-400 hover:text-slate-600"
                )}
              >
                {type === 'daily' ? 'Ngày' : type === 'monthly' ? 'Tháng' : type === 'yearly' ? 'Năm' : 'Tuỳ chọn'}
              </button>
            ))}
          </div>

          {filterType !== 'range' && <div className="flex items-center gap-3">
            {filterType === 'daily' && (
              <input
                type="date"
                value={selectedDate}
                onChange={(e) => {
                  const v = e.target.value;
                  if (!v) return;
                  setSelectedDate(v);
                  setSelectedMonth(+v.slice(5, 7));
                  setSelectedYear(+v.slice(0, 4));
                }}
                className="px-4 py-2.5 rounded-2xl bg-paper-white border border-hairline text-[14px] text-ink-black focus:outline-none focus:border-ink-black transition-colors"
              />
            )}
            {filterType === 'monthly' && (
              <select
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(Number(e.target.value))}
                className="px-4 py-2.5 rounded-2xl bg-paper-white border border-hairline text-[14px] text-ink-black focus:outline-none focus:border-ink-black transition-colors"
              >
                {Array.from({ length: 12 }, (_, i) => (
                  <option key={i + 1} value={i + 1}>Tháng {i + 1}</option>
                ))}
              </select>
            )}
            <select
              value={selectedYear}
              onChange={(e) => setSelectedYear(Number(e.target.value))}
              className="px-4 py-2.5 rounded-2xl bg-paper-white border border-hairline text-[14px] text-ink-black focus:outline-none focus:border-ink-black transition-colors"
            >
              {[2024, 2025, 2026].map(y => <option key={y} value={y}>Năm {y}</option>)}
            </select>
            <button 
              onClick={() => loadData()}
              className="p-3 rounded-[18px] bg-blue-600 text-white hover:bg-blue-700 transition-all shadow-lg shadow-blue-600/20 active:scale-95"
            >
              <RefreshCw className={cn("w-4 h-4", loading && "animate-spin")} />
            </button>
          </div>}
        </div>
      </div>

      {!loading && !error && (data?.ialySource === 'google' || data?.mrSource === 'google') && (
        <p className="mb-3 px-3 py-2 rounded-lg bg-amber-50 border border-amber-200 text-[12.5px] font-semibold text-amber-800">
          Chưa mở được sổ {[data.ialySource === 'google' && 'Ialy', data.mrSource === 'google' && 'Ialy MR'].filter(Boolean).join(' và ')} trên OneDrive, đang hiện số từ Google Sheet cũ.
        </p>
      )}

      {filterType === 'range' ? (
        <RangeView latest={data?.latestDate} limits={limits} />
      ) : loading ? (
        <div className="h-[400px] flex flex-col items-center justify-center gap-6 text-slate-300">
          <div className="w-16 h-16 border-4 border-slate-50 border-t-blue-600 rounded-full animate-spin" />
          <p className="text-[13px] font-black  ">Đang cập nhật lưu lượng...</p>
        </div>
      ) : error ? (
        <div className="h-[400px] flex flex-col items-center justify-center gap-6 text-rose-500 bg-rose-50/30 rounded-[32px] border border-rose-100/50 p-10 text-center">
          <div className="w-16 h-16 bg-rose-50 rounded-[22px] flex items-center justify-center mb-2">
            <Activity className="w-8 h-8" />
          </div>
          <div>
            <p className="text-sm font-black   mb-2">Lỗi tải dữ liệu</p>
            <p className="text-xs font-bold text-rose-400 max-w-sm mx-auto leading-relaxed">{error}</p>
          </div>
          <button onClick={() => loadData()} className="px-6 py-3 rounded-2xl bg-rose-600 text-white font-black text-[13px]   shadow-lg shadow-rose-600/20 hover:bg-rose-700 transition-all active:scale-95">Thử lại ngay</button>
        </div>
      ) : (
        <div className="flex flex-col gap-8">
          {chartData.length === 0 ? (
            <div className="h-[240px] flex flex-col items-center justify-center p-10 bg-slate-50/50 rounded-[32px] border border-slate-100 border-dashed">
              <div className="w-16 h-16 bg-white rounded-[22px] shadow-sm flex items-center justify-center mb-6">
                <Droplets className="w-8 h-8 text-slate-200" />
              </div>
              <p className="text-xs font-black text-slate-400 text-center leading-relaxed">Chưa có số liệu cho kỳ này.</p>
            </div>
          ) : (
            <div className="flex flex-col gap-5">
              {(data?.domesticZero?.days || 0) >= ZERO_ALERT_DAYS && (
                <div role="alert" className="flex gap-3 px-4 py-3 rounded-2xl bg-amber-50 border border-amber-300 text-amber-900">
                  <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5 text-amber-600" />
                  <div className="text-[13px] leading-relaxed">
                    <p className="font-black">Cần kiểm tra nước thải sinh hoạt Ialy MR</p>
                    <p className="font-semibold">
                      Lưu lượng bằng 0 liên tục {data!.domesticZero!.days} ngày ({data!.domesticZero!.from} – {data!.domesticZero!.to}). Đề nghị kiểm tra đồng hồ đo và hệ thống xử lý.
                    </p>
                  </div>
                </div>
              )}
              {warnings.length > 0 ? (
                <div role="alert" className="flex gap-3 px-4 py-3 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800">
                  <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5 text-rose-600" />
                  <div className="text-[13px] leading-relaxed">
                    <p className="font-black">Cảnh báo vượt giới hạn xả thải</p>
                    {warnings.map((w) => <p key={w} className="font-semibold">{w}</p>)}
                  </div>
                </div>
              ) : (
                <p className="flex items-center gap-2 text-[13px] font-bold text-emerald-700">
                  <CheckCircle2 className="w-4 h-4" /> Tất cả trong giới hạn cho phép
                </p>
              )}
              {filterType === 'daily' ? (
                <div className="grid grid-cols-1 @xl:grid-cols-3 gap-3">
                  {SERIES.map((s) => <React.Fragment key={s.key}><DayGauge s={s} value={chartData[0]?.[s.key] == null ? null : Number(chartData[0][s.key])} limit={limits[s.key]} /></React.Fragment>)}
                </div>
              ) : (
                <div className="flex flex-col gap-6">
                  {SERIES.map((s) => <React.Fragment key={s.key}><SeriesPanel s={s} rows={chartData} yearly={!byDay} limit={limits[s.key]} /></React.Fragment>)}
                  {!byDay && <p className="-mt-3 text-[12px] font-semibold text-slate-500">Cột là tổng lưu lượng cả tháng; cột đỏ: tháng có ngày vượt giới hạn.</p>}
                </div>
              )}
            </div>
          )}

          {/* Tổng hợp năm: 3 ô ngang dưới biểu đồ (thẻ chỉ rộng nửa màn hình nên không đặt cột bên cạnh). */}
          <div>
            <p className="flex items-center gap-2 mb-3 text-[13px] font-bold text-slate-500">
              <span className="w-1.5 h-1.5 rounded-full bg-brand-600" />
              Tổng hợp năm {selectedYear}
            </p>
            <div className="grid grid-cols-1 @xl:grid-cols-3 gap-3">
              {[
                { label: 'Sản xuất Ialy', value: data?.yearlyTotal.production, color: '#0b4f9c' },
                { label: 'Sản xuất Ialy MR', value: data?.yearlyTotal.productionMR, color: '#2f86cf' },
                { label: 'Sinh hoạt Ialy MR', value: data?.yearlyTotal.domestic, color: '#d97400' },
              ].map((t) => (
                <div key={t.label} className="p-4 rounded-2xl bg-slate-50 border border-slate-100" style={{ borderTop: `3px solid ${t.color}` }}>
                  <p className="text-[12px] font-semibold text-slate-500">{t.label}</p>
                  <p className="mt-1 whitespace-nowrap text-xl font-black text-ink-900 tracking-tight">
                    {num(t.value || 0)}
                    <span className="ml-1 text-[12px] font-bold text-slate-500">m³</span>
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

