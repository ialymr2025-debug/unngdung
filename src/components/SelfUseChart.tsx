// Điện tự dùng Ialy / Ialy MR (MWh) — đọc /api/self-use (file "Sản lượng.xlsx" trên OneDrive EVN, cột G/H và K/L).
// Theo ngày: cột sản lượng phát + đường tự dùng + dải tỷ lệ tự dùng 2 nhà máy (%) ở trên cùng, vạch ngưỡng 1,01%.
// Theo tháng: cột chồng tự dùng (đỉnh cột = tổng 2 nhà máy).
// Co giãn theo BỀ RỘNG KHUNG CHỨA (đo bằng ResizeObserver), có hiệu ứng xuất hiện; tôn trọng prefers-reduced-motion.
import React, { useEffect, useRef, useState } from 'react';
import { motion, useReducedMotion, AnimatePresence } from 'motion/react';
import {
  BarChart, Bar, ComposedChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, LabelList, ReferenceLine,
} from 'recharts';
import { useSelfUseLimit } from '../lib/thresholds';

type Row = { ialy: number; ialyMR: number; genIaly: number; genMR: number };
type Data = { year: number; month: number; monthly: (Row & { month: number })[]; daily: (Row & { day: number })[]; latestDate: string | null; error?: string };

const C_IALY = '#1566b8';
const C_MR = '#e07d00';
const C_RATE = '#475467';
const C_WARN = '#d92d20';
const EASE = [0.16, 1, 0.3, 1] as const;

// Tỷ lệ tự dùng 2 nhà máy = (tự dùng Ialy + Ialy MR) / (sản lượng Ialy + Ialy MR), %. Vượt ngưỡng thì cảnh báo.
// Ngưỡng do admin nhập ở trang Quản trị (useSelfUseLimit, mặc định 1,01%).
const rate = (use: number, gen: number) => (gen > 0 ? (use / gen) * 100 : null);
const rateAll = (t: Row) => rate(t.ialy + t.ialyMR, (t.genIaly || 0) + (t.genMR || 0));
const fmt = (v: number) => v.toLocaleString('vi-VN', { maximumFractionDigits: 2 });
const fmtPct = (v: number | null) => (v === null ? '–' : `${v.toLocaleString('vi-VN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`);
const fmt2 = (v: number) => v.toLocaleString('vi-VN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const sum = (list: Row[]) => list.reduce(
  (a, r) => ({ ialy: a.ialy + r.ialy, ialyMR: a.ialyMR + r.ialyMR, genIaly: a.genIaly + (r.genIaly || 0), genMR: a.genMR + (r.genMR || 0) }),
  { ialy: 0, ialyMR: 0, genIaly: 0, genMR: 0 },
);
const tooltipStyle = { borderRadius: '12px', border: '1px solid #e3e9f1', boxShadow: '0 8px 24px rgb(4 33 31 / 0.12)', fontSize: 13 };

/** Bề rộng thật của khung chứa (không phải màn hình). */
function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [w, setW] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(Math.round(e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, w] as const;
}

/** Số chạy mượt từ giá trị cũ tới giá trị mới (mỗi khi đổi tháng/ngày). */
function Tween({ value, format = fmt }: { value: number; format?: (v: number) => string }) {
  const reduce = useReducedMotion();
  const [shown, setShown] = useState(reduce ? value : 0);
  const from = useRef(reduce ? value : 0);
  useEffect(() => {
    if (reduce) { setShown(value); from.current = value; return; }
    const start = performance.now(), a = from.current, D = 900;
    let raf = 0;
    const step = (t: number) => {
      const k = Math.min(1, (t - start) / D), e = 1 - Math.pow(1 - k, 3);
      setShown(a + (value - a) * e);
      if (k < 1) raf = requestAnimationFrame(step); else from.current = value;
    };
    raf = requestAnimationFrame(step);
    return () => { cancelAnimationFrame(raf); from.current = value; };
  }, [value, reduce]);
  return <>{format(shown)}</>;
}

export function SelfUseChart({ idPrefix = '' }: { idPrefix?: string }) {
  const reduce = useReducedMotion();
  const [mode, setMode] = useState<'month' | 'day' | 'range'>('day');
  const [month, setMonth] = useState<number | null>(null);
  const [day, setDay] = useState<number | null>(null);
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [boxRef, width] = useWidth<HTMLDivElement>();
  const RATE_LIMIT = useSelfUseLimit();
  // Ô "Tuỳ chọn": tổng trong khoảng từ ngày – đến ngày (mặc định đầu tháng có số liệu mới nhất → ngày mới nhất)
  const [rFrom, setRFrom] = useState('');
  const [rTo, setRTo] = useState('');
  const [rTotal, setRTotal] = useState<Row | null>(null);
  const [rDaily, setRDaily] = useState<(Row & { date: string })[]>([]);
  useEffect(() => {
    if (!rFrom && data?.latestDate) { setRFrom(`${data.latestDate.slice(0, 8)}01`); setRTo(data.latestDate); }
  }, [data?.latestDate]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (mode !== 'range' || !rFrom || !rTo) return;
    let off = false;
    fetch(`/api/self-use-range?from=${rFrom}&to=${rTo}`).then((r) => r.json())
      .then((j) => { if (!off) { setRTotal(j.total || null); setRDaily(j.daily || []); } })
      .catch(() => { if (!off) { setRTotal(null); setRDaily([]); } });
    return () => { off = true; };
  }, [mode, rFrom, rTo]);

  useEffect(() => {
    let off = false;
    setLoading(true);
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
      .catch(() => { if (!off) setError('Không kết nối được máy chủ'); })
      .finally(() => { if (!off) setLoading(false); });
    return () => { off = true; };
  }, [month]);

  // Mức bố cục theo bề rộng khung
  const narrow = width > 0 && width < 560;   // điện thoại
  const compact = width > 0 && width < 820;  // máy tính bảng / cột giữa hẹp
  const chartH = narrow ? 300 : compact ? 340 : 390;

  const monthly = (data?.monthly || []).map((r) => ({ ...r, label: `T${r.month}`, total: r.ialy + r.ialyMR }));
  const range = mode === 'range';
  const daily = (range
    ? rDaily.map((r) => ({ ...r, day: +r.date.slice(8, 10), label: `${+r.date.slice(8, 10)}/${+r.date.slice(5, 7)}` }))
    : (data?.daily || []).map((r) => ({ ...r, label: String(r.day) }))
  ).map((r) => {
    const pct = rateAll(r);
    return { ...r, total: r.ialy + r.ialyMR, pct: pct === null ? null : Math.round(pct * 100) / 100 };
  });
  // Ghi số tỷ lệ cách ngày khi khung hẹp để chữ không chồng nhau (ngày vượt ngưỡng luôn ghi)
  const labelEvery = Math.max(narrow ? 3 : compact ? 2 : 1, Math.ceil(daily.length / 31));

  // Dải tỷ lệ nằm ở ~22% phía trên biểu đồ; cột và đường tự dùng chừa khoảng trống phía trên.
  const pcts = daily.map((d) => d.pct).filter((v): v is number => v !== null);
  const pctMin = Math.max(0, Math.floor((Math.min(RATE_LIMIT, ...pcts) - 0.1) * 10) / 10);
  const pctMax = Math.ceil((Math.max(RATE_LIMIT, ...pcts) + 0.05) * 10) / 10;
  const pctFloor = pctMax - (pctMax - pctMin) / 0.22;
  const niceTop = (m: number) => { const v = m * 1.32; if (v <= 0) return 1; const k = 10 ** (Math.floor(Math.log10(v)) - 1); return Math.ceil(v / k) * k; };

  const yearT = sum(data?.monthly || []);
  const monthT = sum(data?.daily || []);
  const dayRow = (data?.daily || []).find((r) => r.day === day) || null;

  const warnDays = daily.filter((d) => d.pct !== null) as (typeof daily[number] & { pct: number })[];
  // Cảnh báo chỉ theo ngày có số liệu mới nhất: hôm đó vượt thì cảnh báo, hôm sau về bình thường thì thôi.
  const latest = warnDays[warnDays.length - 1] || null;
  const latestOver = !!latest && latest.pct > RATE_LIMIT;

  const tooltipFmt = (v: number, n: string) => (n === 'Tỷ lệ tự dùng' ? [fmtPct(Number(v)), n] : [`${fmt(Number(v))} MWh`, n]);
  const anim = !reduce;
  const tick = { fontSize: narrow ? 10 : 11, fill: '#586476' };
  // Đổi tháng / chế độ thì vẽ lại từ đầu để thấy hiệu ứng
  const chartKey = `${mode}-${month}-${range ? `${rFrom}-${rTo}-${rDaily.length}` : data?.daily.length ?? 0}`;

  const dot = (color: string) => (p: { cx?: number; cy?: number; payload?: Row; index?: number }) => {
    if (p.cx == null || p.cy == null) return <g key={p.index} />;
    const pct = p.payload ? rateAll(p.payload) : null;
    const bad = pct !== null && pct > RATE_LIMIT;
    return <circle key={p.index} cx={p.cx} cy={p.cy} r={bad ? 4.5 : narrow ? 2 : 3} fill={bad ? C_WARN : '#fff'} stroke={bad ? C_WARN : color} strokeWidth={2} />;
  };

  return (
    <motion.div
      ref={boxRef}
      id={`${idPrefix}chart-self-use`}
      initial={reduce ? false : { opacity: 0, y: 26 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: '0px 0px -60px 0px' }}
      transition={{ duration: 0.55, ease: EASE }}
      className="p-4 sm:p-6 @3xl:p-8 bg-white rounded-lg border border-ink-200 shadow-sm flex flex-col col-span-1 @4xl:col-span-2 overflow-hidden hover-card"
    >
      {/* Đầu biểu đồ */}
      <div className="flex flex-col @xl:flex-row @xl:items-end justify-between gap-3 mb-5">
        <div>
          <h3 className="text-xl font-black text-slate-900 tracking-tighter leading-none">Điện tự dùng</h3>
          <p className="text-sm text-slate-500 font-medium mt-1 flex items-center gap-2">
            Đơn vị: MWh{data?.latestDate ? ` · số liệu đến ${data.latestDate.split('-').reverse().join('/')}` : ''}
            {loading && <span className="w-3 h-3 border-2 border-brand-500 border-t-transparent rounded-full animate-spin" />}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex rounded-lg border border-ink-200 bg-white p-0.5 text-[13px] font-bold" role="tablist">
            {(['day', 'month', 'range'] as const).map((m) => (
              <button key={m} role="tab" aria-selected={mode === m} onClick={() => setMode(m)}
                className={'relative z-10 px-3 py-1.5 rounded-md transition-colors ' + (mode === m ? 'text-white' : 'text-slate-600 hover:text-slate-900')}>
                {mode === m && <motion.span layoutId={`${idPrefix}su-tab`} className="absolute inset-0 -z-10 rounded-md bg-brand-600" transition={{ duration: 0.35, ease: EASE }} />}
                {m === 'month' ? 'Tháng' : m === 'day' ? 'Ngày' : 'Tuỳ chọn'}
              </button>
            ))}
          </div>
          {!range && <select value={month ?? ''} onChange={(e) => setMonth(+e.target.value)} aria-label="Chọn tháng"
            className="px-2 py-1.5 rounded-lg border border-ink-200 text-[13px] font-bold text-slate-700 bg-white">
            {Array.from({ length: 12 }, (_, i) => <option key={i + 1} value={i + 1}>Tháng {i + 1}</option>)}
          </select>}
        </div>
      </div>

      {/* 3 ô tổng — hiện lần lượt */}
      <div className={range ? 'grid grid-cols-1 gap-3 mb-6' : 'grid grid-cols-1 @lg:grid-cols-2 @3xl:grid-cols-3 gap-3 mb-6'}>
        {[
          { key: 'y', title: `Năm ${data?.year ?? ''}`, t: data ? yearT : null },
          { key: 'm', title: `Tháng ${month ?? ''}/${data?.year ?? ''}`, t: data?.daily.length ? monthT : null },
          {
            key: 'd', title: 'Ngày', t: dayRow,
            picker: daily.length > 0 && (
              <select value={day ?? ''} onChange={(e) => setDay(+e.target.value)} aria-label="Chọn ngày"
                className="ml-2 px-1.5 py-0.5 rounded border border-ink-200 text-[12px] font-bold text-slate-700 bg-white normal-case tracking-normal">
                {daily.map((r) => <option key={r.day} value={r.day}>{r.day}/{month}</option>)}
              </select>
            ),
          },
          {
            key: 'r', title: 'Tuỳ chọn', t: rTotal,
            picker: (
              <span className="ml-2 flex flex-wrap items-center gap-1 normal-case tracking-normal">
                <input type="date" aria-label="Từ ngày" value={rFrom} max={rTo || undefined} onChange={(e) => e.target.value && setRFrom(e.target.value)}
                  className="px-1 py-0.5 rounded border border-ink-200 text-[11.5px] font-bold text-slate-700 bg-white" />
                <span className="text-slate-400">–</span>
                <input type="date" aria-label="Đến ngày" value={rTo} min={rFrom || undefined} onChange={(e) => e.target.value && setRTo(e.target.value)}
                  className="px-1 py-0.5 rounded border border-ink-200 text-[11.5px] font-bold text-slate-700 bg-white" />
              </span>
            ),
          },
        ].filter((b) => (range ? b.key === 'r' : b.key !== 'r')).map((b, i) => (
          <motion.div key={b.key}
            initial={reduce ? false : { opacity: 0, y: 14 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.5, ease: EASE, delay: 0.08 + i * 0.09 }}
            className={!range && b.key === 'd' ? '@lg:col-span-2 @3xl:col-span-1' : ''}>
            <TotalBox title={b.title} t={b.t} picker={b.picker} limit={RATE_LIMIT} />
          </motion.div>
        ))}
      </div>

      {/* Chú thích */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 mb-2 text-[12.5px] font-bold text-slate-600">
        <Legend swatch={<span className="w-3 h-3 rounded-sm" style={{ background: C_IALY }} />} label="Ialy" />
        <Legend swatch={<span className="w-3 h-3 rounded-sm" style={{ background: C_MR }} />} label="Ialy MR" />
        {mode !== 'month' && <>
          <Legend swatch={<span className="w-4 border-t-2 border-dashed" style={{ borderColor: C_RATE }} />} label={narrow ? 'Tỷ lệ tự dùng' : 'Tỷ lệ tự dùng 2 nhà máy (%)'} muted />
          <Legend swatch={<span className="w-4 border-t-2 border-dashed" style={{ borderColor: C_WARN }} />} label={`Ngưỡng ${fmtPct(RATE_LIMIT)}`} muted />
          <Legend swatch={<span className="w-3 h-3 rounded-full" style={{ background: C_WARN }} />} label="Ngày vượt ngưỡng" muted />
        </>}
      </div>

      {/* Biểu đồ */}
      {error ? (
        <div className="h-[220px] flex items-center justify-center text-sm text-rose-600 text-center px-6">{error}</div>
      ) : (
        <div className="relative w-full" style={{ height: chartH }}>
          {!data && <div className="absolute inset-0 rounded-md bg-ink-50 animate-pulse" />}
          <AnimatePresence mode="wait">
            {data && (
              <motion.div key={chartKey} className="absolute inset-0"
                initial={reduce ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.25 }}>
                <ResponsiveContainer width="100%" height="100%">
                  {mode === 'month' ? (
                    <BarChart data={monthly} id={`${idPrefix}bar-self-use`} barCategoryGap={narrow ? '18%' : '28%'} margin={{ top: 8, right: 4, left: 0, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e3e9f1" />
                      <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ ...tick, fontWeight: 700 }} interval={narrow ? 1 : 0} />
                      <YAxis axisLine={false} tickLine={false} tick={tick} tickFormatter={(v) => Number(v).toLocaleString('vi-VN')} width={narrow ? 42 : 60} />
                      <Tooltip cursor={{ fill: '#f3f6fa' }} contentStyle={tooltipStyle} formatter={tooltipFmt}
                        labelFormatter={(l, p) => `Tháng ${String(l).slice(1)} · tổng ${fmt(Number(p?.[0]?.payload?.total || 0))} MWh`} />
                      <Bar dataKey="ialy" name="Ialy" stackId="a" fill={C_IALY} maxBarSize={36}
                        isAnimationActive={anim} animationBegin={100} animationDuration={800} animationEasing="ease-out" />
                      <Bar dataKey="ialyMR" name="Ialy MR" stackId="a" fill={C_MR} radius={[5, 5, 0, 0]} maxBarSize={36}
                        isAnimationActive={anim} animationBegin={450} animationDuration={800} animationEasing="ease-out" />
                    </BarChart>
                  ) : (
                    <ComposedChart data={daily} id={`${idPrefix}line-self-use`} barGap={narrow ? 1 : 2} barCategoryGap={narrow ? '18%' : '25%'}
                      margin={{ top: 14, right: narrow ? 2 : 6, left: 0, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e3e9f1" />
                      <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ ...tick, fontWeight: 700 }} interval={narrow ? 'preserveStartEnd' : 0} minTickGap={narrow ? 6 : 2} />
                      {/* Trục trái: sản lượng phát (cột); trục phải: tự dùng (đường); trục ẩn: tỷ lệ % */}
                      <YAxis yAxisId="gen" domain={[0, niceTop]} allowDecimals={false} axisLine={false} tickLine={false} tick={tick}
                        tickFormatter={(v) => (narrow ? `${Math.round(Number(v) / 1000)}k` : Number(v).toLocaleString('vi-VN'))} width={narrow ? 30 : 58}
                        label={compact ? undefined : { value: 'Sản lượng', angle: -90, position: 'insideLeft', style: { fontSize: 11, fill: '#586476' } }} />
                      <YAxis yAxisId="use" orientation="right" domain={[0, niceTop]} allowDecimals={false} axisLine={false} tickLine={false} tick={tick}
                        tickFormatter={(v) => Number(v).toLocaleString('vi-VN')} width={narrow ? 26 : 46}
                        label={compact ? undefined : { value: 'Tự dùng', angle: 90, position: 'insideRight', style: { fontSize: 11, fill: '#586476' } }} />
                      <YAxis yAxisId="pct" hide domain={[pctFloor, pctMax]} allowDataOverflow />
                      <Tooltip contentStyle={tooltipStyle} formatter={tooltipFmt}
                        labelFormatter={(l, p) => {
                          const pct = p?.[0]?.payload ? rateAll(p[0].payload as Row) : null;
                          return `Ngày ${range ? l : `${l}/${month}`} · tỷ lệ tự dùng ${fmtPct(pct)}${pct !== null && pct > RATE_LIMIT ? ' ⚠' : ''}`;
                        }} />
                      <Bar yAxisId="gen" dataKey="genIaly" name="Sản lượng Ialy" fill={C_IALY} fillOpacity={0.28} radius={[4, 4, 0, 0]} maxBarSize={22}
                        isAnimationActive={anim} animationBegin={80} animationDuration={750} animationEasing="ease-out" />
                      <Bar yAxisId="gen" dataKey="genMR" name="Sản lượng Ialy MR" fill={C_MR} fillOpacity={0.28} radius={[4, 4, 0, 0]} maxBarSize={22}
                        isAnimationActive={anim} animationBegin={200} animationDuration={750} animationEasing="ease-out" />
                      <Line yAxisId="use" type="monotone" dataKey="ialy" name="Tự dùng Ialy" stroke={C_IALY} strokeWidth={narrow ? 1.8 : 2.2} dot={dot(C_IALY)} activeDot={{ r: 5 }}
                        isAnimationActive={anim} animationBegin={450} animationDuration={1100} animationEasing="ease-in-out" />
                      <Line yAxisId="use" type="monotone" dataKey="ialyMR" name="Tự dùng Ialy MR" stroke={C_MR} strokeWidth={narrow ? 1.8 : 2.2} dot={dot(C_MR)} activeDot={{ r: 5 }}
                        isAnimationActive={anim} animationBegin={600} animationDuration={1100} animationEasing="ease-in-out" />
                      <ReferenceLine yAxisId="pct" y={RATE_LIMIT} stroke={C_WARN} strokeDasharray="5 4" />
                      <Line yAxisId="pct" type="monotone" dataKey="pct" name="Tỷ lệ tự dùng" stroke={C_RATE} strokeWidth={1.8} strokeDasharray="4 3" activeDot={{ r: 4 }}
                        isAnimationActive={anim} animationBegin={900} animationDuration={1000} animationEasing="ease-out"
                        dot={(p: any) => {
                          if (p.cx == null || p.cy == null) return <g key={p.index} />;
                          const bad = Number(p.value) > RATE_LIMIT;
                          return <circle key={p.index} cx={p.cx} cy={p.cy} r={bad ? 4 : 2.5} fill={bad ? C_WARN : C_RATE} />;
                        }}>
                        <LabelList dataKey="pct" content={(p: any) => {
                          const v = Number(p.value);
                          if (!Number.isFinite(v) || p.x == null) return null;
                          const bad = v > RATE_LIMIT;
                          if (!bad && p.index % labelEvery !== 0 && p.index !== daily.length - 1) return null;
                          return (
                            <text x={p.x} y={p.y - 8} textAnchor="middle" fontSize={narrow ? 9.5 : 10.5} fontWeight={700} fill={bad ? C_WARN : C_RATE}
                              style={anim ? { opacity: 0, animation: `su-fade .5s ease-out ${1.3 + p.index * 0.025}s forwards` } : undefined}>
                              {fmt2(v)}
                            </text>
                          );
                        }} />
                      </Line>
                    </ComposedChart>
                  )}
                </ResponsiveContainer>
              </motion.div>
            )}
          </AnimatePresence>
          <style>{'@keyframes su-fade{to{opacity:1}}'}</style>
        </div>
      )}

      {/* Cảnh báo tỷ lệ tự dùng 2 nhà máy trong tháng */}
      {!error && data && latest && (
        <motion.div key={`warn-${month}`}
          initial={reduce ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.45, ease: EASE, delay: reduce ? 0 : 0.5 }}
          className={'mt-4 rounded-md border px-3 py-2 text-[13px] ' + (latestOver ? 'border-red-200 bg-red-50 text-red-800' : 'border-emerald-200 bg-emerald-50 text-emerald-800')}>
          {latestOver
            ? <>⚠ Ngày {latest.day}/{month}: tỷ lệ tự dùng 2 nhà máy <b>{fmtPct(latest.pct)}</b>, vượt ngưỡng {fmtPct(RATE_LIMIT)}</>
            : <>✓ Ngày {latest.day}/{month}: tỷ lệ tự dùng 2 nhà máy {fmtPct(latest.pct)}, đảm bảo yêu cầu.</>}
        </motion.div>
      )}
    </motion.div>
  );
}

function Legend({ swatch, label, muted }: { swatch: React.ReactNode; label: string; muted?: boolean }) {
  return <span className={'flex items-center gap-1.5 ' + (muted ? 'text-slate-500 font-semibold' : '')}>{swatch}{label}</span>;
}

function TotalBox({ title, t, picker, limit: RATE_LIMIT }: { title: string; t: Row | null; picker?: React.ReactNode; limit: number }) {
  const pct = t ? rateAll(t) : null;
  const bad = pct !== null && pct > RATE_LIMIT;
  return (
    <div className="h-full rounded-lg border border-ink-100 bg-ink-50/60 px-4 py-3">
      <div className="flex flex-wrap items-center gap-y-1 text-[12px] font-bold uppercase tracking-wider text-brand-700">{title}{picker}</div>
      {t ? (
        <>
          <p className="mt-1 text-[22px] font-extrabold text-ink-900 tabular-nums leading-tight">
            <Tween value={t.ialy + t.ialyMR} /> <span className="text-[12px] font-semibold text-ink-400">MWh</span>
          </p>
          <p className="mt-1 text-[12.5px] text-slate-600 flex flex-wrap gap-x-3">
            <span><span className="inline-block w-2 h-2 rounded-full mr-1" style={{ background: C_IALY }} />Ialy <b className="text-ink-900 tabular-nums"><Tween value={t.ialy} /></b></span>
            <span><span className="inline-block w-2 h-2 rounded-full mr-1" style={{ background: C_MR }} />Ialy MR <b className="text-ink-900 tabular-nums"><Tween value={t.ialyMR} /></b></span>
          </p>
          <p className="mt-1.5 pt-1.5 border-t border-ink-100 text-[12px] text-slate-500">
            Tỷ lệ tự dùng 2 nhà máy:{' '}
            <span className={'inline-flex items-center px-1.5 rounded tabular-nums ' + (bad ? 'bg-red-50 text-red-700 font-bold' : 'text-ink-700 font-semibold')}
              title={bad ? `Vượt ngưỡng ${fmtPct(RATE_LIMIT)}` : undefined}>
              {pct === null ? '–' : <><Tween value={pct} format={fmt2} />%</>}{bad ? ' ⚠' : ''}
            </span>
          </p>
        </>
      ) : (
        <p className="mt-1 text-[13px] text-slate-400">Chưa có số liệu</p>
      )}
    </div>
  );
}
