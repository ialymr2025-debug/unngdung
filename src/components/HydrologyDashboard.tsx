// Thủy văn hồ Ialy — đọc /api/hydrology (file Thủy văn.xlsx, thư mục "thông số tự động" trên OneDrive EVN).
// Ô số lần đo mới nhất; mực nước thượng lưu (vùng mặt nước, trục ôm sát mực nước) và cột tích / rút
// (về hồ trừ tổng xả) chung một trục giờ; bảng từng lần đo.
import { useEffect, useMemo, useState } from 'react';
import { ComposedChart, Area, Line, Bar, Cell, LabelList, ReferenceLine, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { Waves, RefreshCw, ArrowUp, ArrowDown, Minus } from 'lucide-react';
import { cn } from '../lib/utils';

type Row = {
  t: string; mntl: number | null; mnhl: number | null; mnqt: number | null; mnMin: number | null; mnMax: number | null;
  qve: number | null; qmay: number | null; qxa: number | null; qra: number | null; cua: number | null;
  dt: number | null; dtqt: number | null; dctt: number | null;
};
type Data = { from: string; to: string; rows: Row[]; latest: Row | null; prevDay: Row | null; first: string | null; last: string | null; error?: string };

const C_REAL = '#1566b8', C_QT = '#e07d00', C_FILL = '#1566b8', C_DRAW = '#e07d00', C_SPILL = '#d92d20';
// Cách MIN/MAX dưới mức này (m) thì cảnh báo vàng
const NEAR_M = 0.3;
const f = (v: number | null | undefined, d = 2) => (v == null ? '–' : v.toLocaleString('vi-VN', { maximumFractionDigits: d }));
const vnDate = (iso: string) => `${+iso.slice(8, 10)}/${+iso.slice(5, 7)}/${iso.slice(0, 4)}`;
const isoAdd = (iso: string, days: number) => { const d = new Date(`${iso}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + days); return d.toISOString().slice(0, 10); };
const avg = (xs: (number | null)[]) => { const v = xs.filter((x): x is number => x != null); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };

// Chênh lệch về hồ − tổng xả (chạy máy + xả tràn): dương là hồ tích, âm là hồ rút
const netOf = (r: Pick<Row, 'qve' | 'qmay' | 'qxa'> | null) =>
  !r || r.qve == null || (r.qmay == null && r.qxa == null) ? null : r.qve - (r.qmay || 0) - (r.qxa || 0);
const signed = (v: number) => { const n = Math.round(v); return n > 0 ? `+${f(n, 0)}` : n < 0 ? `−${f(-n, 0)}` : '0'; };
// Lề trái (bề rộng trục số) và lề phải chung cho hai biểu đồ, để các giờ thẳng hàng nhau
const AXIS_W = 52, RIGHT = 8;
// Tối đa ngần này cột thì ghi số trên cột
const MAX_NUM_COLS = 13;

type Level = 'ok' | 'near' | 'out';
function levelOf(r: Row | null): Level {
  if (!r || r.mntl == null) return 'ok';
  if ((r.mnMax != null && r.mntl > r.mnMax) || (r.mnMin != null && r.mntl < r.mnMin)) return 'out';
  if ((r.mnMax != null && r.mnMax - r.mntl < NEAR_M) || (r.mnMin != null && r.mntl - r.mnMin < NEAR_M)) return 'near';
  return 'ok';
}
const LEVEL_CLS: Record<Level, string> = {
  ok: 'bg-emerald-50 border-emerald-200 text-emerald-800',
  near: 'bg-amber-50 border-amber-200 text-amber-800',
  out: 'bg-rose-50 border-rose-200 text-rose-800',
};

const PRESETS = [
  { k: '1', label: '24 giờ', days: 2 },
  { k: '7', label: '7 ngày', days: 7 },
  { k: '30', label: '30 ngày', days: 30 },
  { k: 'm', label: 'Tháng này', days: 0 },
  { k: 'c', label: 'Tuỳ chọn', days: -1 },
] as const;

export function HydrologyDashboard() {
  const [preset, setPreset] = useState<(typeof PRESETS)[number]['k']>('1');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [data, setData] = useState<Data | null>(null);
  const [loading, setLoading] = useState(true);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let off = false;
    setLoading(true);
    const q = from && to ? `?from=${from}&to=${to}` : '';
    fetch(`/api/hydrology${q}`).then((r) => r.json())
      .then((d: Data) => {
        if (off) return;
        setData(d);
        // Lần đầu: đặt khoảng theo nút đang chọn, tính lùi từ ngày có số liệu mới nhất
        if (!from && d.last) applyPreset(preset, d.last);
      })
      .catch(() => { if (!off) setData({ from: '', to: '', rows: [], latest: null, prevDay: null, first: null, last: null, error: 'Không tải được dữ liệu' }); })
      .finally(() => { if (!off) setLoading(false); });
    return () => { off = true; };
  }, [from, to, tick]); // eslint-disable-line react-hooks/exhaustive-deps

  function applyPreset(k: (typeof PRESETS)[number]['k'], last = data?.last) {
    setPreset(k);
    if (!last || k === 'c') return;
    const p = PRESETS.find((x) => x.k === k)!;
    setTo(last);
    setFrom(k === 'm' ? `${last.slice(0, 8)}01` : isoAdd(last, -(p.days - 1)));
  }

  const allRows = data?.rows || [];
  // Nút "24 giờ": chỉ giữ 24 giờ tính lùi từ lần đo mới nhất
  const rows = useMemo(() => {
    if (preset !== '1' || !allRows.length) return allRows;
    const lastT = Date.parse(`${allRows[allRows.length - 1].t}:00Z`);
    return allRows.filter((r) => lastT - Date.parse(`${r.t}:00Z`) < 24 * 3600_000);
  }, [allRows, preset]);
  const days = from && to ? (Date.parse(to) - Date.parse(from)) / 86400000 + 1 : 1;
  const hourly = days <= 3;
  // Khoảng ngắn: từng lần đo; khoảng dài: mỗi ngày một điểm (mực nước lần đo cuối ngày, lưu lượng trung bình ngày)
  const series = useMemo(() => {
    const out = hourly ? rows.map((r) => ({ ...r, label: `${r.t.slice(11, 16)} ${+r.t.slice(8, 10)}/${+r.t.slice(5, 7)}` })) : (() => {
      const m = new Map<string, Row[]>();
      for (const r of rows) { const d = r.t.slice(0, 10); if (!m.has(d)) m.set(d, []); m.get(d)!.push(r); }
      return [...m].map(([d, rs]) => {
        const lastR = rs[rs.length - 1];
        return { ...lastR, qve: avg(rs.map((r) => r.qve)), qmay: avg(rs.map((r) => r.qmay)), qxa: avg(rs.map((r) => r.qxa)), qra: avg(rs.map((r) => r.qra)),
          cua: Math.max(0, ...rs.map((r) => r.cua || 0)), label: `${+d.slice(8, 10)}/${+d.slice(5, 7)}` };
      });
    })();
    return out.map((r) => ({ ...r, net: netOf(r) }));
  }, [rows, hourly]);
  const showNums = series.length > 0 && series.length <= MAX_NUM_COLS;

  // Trục mực nước ôm sát mực nước thực tế (như nhìn mặt hồ): chênh vài cm cũng thấy lên xuống.
  // Đường quy trình nằm ngoài khoảng này thì không vẽ, chỉ ghi số ở chú thích.
  const lvVals = series.map((r) => r.mntl).filter((v): v is number => v != null);
  const lvLo = lvVals.length ? Math.min(...lvVals) : 0, lvHi = lvVals.length ? Math.max(...lvVals) : 0;
  const pad = Math.max((lvHi - lvLo) * 0.25, 0.05);
  const step = lvHi - lvLo + 2 * pad > 1 ? 0.5 : 0.05;
  const yMin = lvVals.length ? Math.floor((lvLo - pad) / step) * step : 'auto';
  const yMax = lvVals.length ? Math.ceil((lvHi + pad) / step) * step : 'auto';
  // Vạch chia đều theo bội của step, tối đa khoảng 6 vạch
  const lvTicks: number[] = [];
  if (typeof yMin === 'number' && typeof yMax === 'number') {
    const n = Math.round((yMax - yMin) / step), every = Math.max(1, Math.ceil(n / 5));
    for (let i = 0; i <= n; i += every) lvTicks.push(+(yMin + i * step).toFixed(2));
  }
  const qtVals = series.map((r) => r.mnqt).filter((v): v is number => v != null);
  const qtInView = typeof yMin === 'number' && typeof yMax === 'number' && qtVals.some((v) => v >= yMin && v <= yMax);
  const qtLast = qtVals[qtVals.length - 1];

  const L = data?.latest || null;
  const P = data?.prevDay || null;
  const lv = levelOf(L);
  const dMntl = L?.mntl != null && P?.mntl != null ? L.mntl - P.mntl : null;
  const dev = L?.mntl != null && L?.mnqt != null ? L.mntl - L.mnqt : null;
  const filling = netOf(L);
  const spillRows = rows.filter((r) => (r.qxa || 0) > 0).length;

  const tableRows = [...rows].reverse().slice(0, 300);
  const tick10 = { fontSize: 10.5, fill: '#586476' };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-xl font-black text-slate-900 tracking-tighter flex items-center gap-2"><Waves size={20} className="text-brand-600 shrink-0" />Thủy văn hồ Ialy</h2>
          <p className="text-[13px] text-slate-500 mt-0.5">{L ? `Lần đo mới nhất ${L.t.slice(11, 16)} ngày ${vnDate(L.t)}` : 'Đang tải…'}</p>
        </div>
        <button onClick={() => setTick((t) => t + 1)} className="flex items-center gap-2 px-3 py-2 rounded-md border border-ink-200 bg-white text-[13px] font-semibold text-ink-600 hover:bg-ink-50">
          <RefreshCw size={14} className={loading ? 'animate-spin' : ''} /> Làm mới
        </button>
      </div>

      {data?.error ? <p className="p-6 text-center text-sm text-rose-700 bg-rose-50 rounded-lg border border-rose-200">{data.error}</p> : <>
        {/* Ô số lần đo mới nhất */}
        <div className="grid grid-cols-1 @lg:grid-cols-2 @4xl:grid-cols-4 gap-3">
          <div className="rounded-lg border border-ink-200 bg-white px-4 py-3">
            <p className="text-xs font-bold text-slate-500">Mực nước thượng lưu</p>
            <p className="text-2xl font-black text-slate-900 mt-1 tabular-nums">{f(L?.mntl)} <span className="text-sm font-bold text-slate-400">m</span></p>
            <p className={cn('text-xs font-semibold flex items-center gap-1', dMntl == null ? 'text-slate-400' : dMntl > 0 ? 'text-emerald-700' : dMntl < 0 ? 'text-rose-700' : 'text-slate-500')}>
              {dMntl == null ? 'Chưa có số cùng giờ hôm qua' : <>{dMntl > 0 ? <ArrowUp size={13} /> : dMntl < 0 ? <ArrowDown size={13} /> : <Minus size={13} />}{dMntl > 0 ? '+' : ''}{f(dMntl, 3)} m so với cùng giờ hôm qua</>}
            </p>
          </div>
          <div className={cn('rounded-lg border px-4 py-3', LEVEL_CLS[lv])}>
            <p className="text-xs font-bold">So với quy trình {f(L?.mnqt)} m</p>
            <p className="text-2xl font-black mt-1 tabular-nums">{dev == null ? '–' : `${dev > 0 ? '+' : ''}${f(dev)} m`}</p>
            <p className="text-xs font-semibold">
              {lv === 'out' ? '⚠ Ngoài giới hạn ' : lv === 'near' ? '⚠ Sát giới hạn · ' : ''}
              MIN {f(L?.mnMin)} · MAX {f(L?.mnMax)}
              {L?.mntl != null && L?.mnMax != null && L.mntl <= L.mnMax ? ` · còn ${f(L.mnMax - L.mntl)} m tới MAX` : ''}
            </p>
          </div>
          <div className="rounded-lg border border-ink-200 bg-white px-4 py-3">
            <p className="text-xs font-bold text-slate-500">Q về hồ / Tổng xả</p>
            <p className="text-2xl font-black text-slate-900 mt-1 tabular-nums">{f(L?.qve, 0)} / {f(L?.qra, 0)} <span className="text-sm font-bold text-slate-400">m³/s</span></p>
            <p className={cn('text-xs font-semibold', filling == null ? 'text-slate-400' : filling > 0 ? 'text-emerald-700' : filling < 0 ? 'text-amber-700' : 'text-slate-500')}>
              {filling == null ? '–' : filling > 0 ? 'Hồ đang tích nước' : filling < 0 ? 'Hồ đang hạ nước' : 'Về bằng xả'}
              {L ? ` · chạy máy ${f(L.qmay, 0)}, xả tràn ${f(L.qxa, 0)}` : ''}
            </p>
          </div>
          <div className="rounded-lg border border-ink-200 bg-white px-4 py-3">
            <p className="text-xs font-bold text-slate-500">Dung tích hữu ích</p>
            <p className="text-2xl font-black text-slate-900 mt-1 tabular-nums">{f(L?.dt, 1)} <span className="text-sm font-bold text-slate-400">tr.m³</span></p>
            <p className="text-xs font-semibold text-slate-500">Quy trình {f(L?.dtqt, 1)} · hạ lưu {f(L?.mnhl)} m · cửa xả mặt {f(L?.cua, 0)}</p>
          </div>
        </div>

        {/* Chọn khoảng thời gian */}
        <div className="flex flex-wrap items-center gap-2">
          {PRESETS.map((p) => (
            <button key={p.k} onClick={() => applyPreset(p.k)}
              className={cn('px-3.5 py-1.5 rounded-full border text-[13px] font-bold transition-colors',
                preset === p.k ? 'bg-brand-600 border-brand-600 text-white' : 'bg-white border-ink-200 text-ink-600 hover:border-brand-400')}>{p.label}</button>
          ))}
          <span className="flex items-center gap-1.5 text-[13px] text-slate-500 ml-1">
            Từ <input type="date" value={from} min={data?.first || undefined} max={to || undefined} onChange={(e) => { if (e.target.value) { setPreset('c'); setFrom(e.target.value); } }}
              className="px-2 py-1 rounded-md border border-ink-200 bg-white text-[13px] font-semibold text-slate-700" />
            đến <input type="date" value={to} min={from || undefined} max={data?.last || undefined} onChange={(e) => { if (e.target.value) { setPreset('c'); setTo(e.target.value); } }}
              className="px-2 py-1 rounded-md border border-ink-200 bg-white text-[13px] font-semibold text-slate-700" />
          </span>
          {spillRows > 0 && <span className="ml-auto px-2.5 py-1 rounded-full bg-rose-50 text-rose-700 text-[12px] font-bold">⚠ {spillRows} lần đo có xả tràn</span>}
        </div>

        {/* Mực nước và lưu lượng chung một trục giờ */}
        <div className={cn('bg-white rounded-lg border border-ink-200 p-4 sm:p-5 transition-opacity', loading && 'opacity-60')}>
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 pb-3 mb-4 border-b border-ink-100">
            <p className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
              <span className="text-lg font-black text-slate-900 tabular-nums">
                {filling == null ? 'Chưa đủ số liệu lưu lượng' : Math.round(filling) === 0 ? 'Về hồ bằng xả'
                  : <><span style={{ color: filling > 0 ? C_FILL : C_DRAW }}>{filling > 0 ? '▲' : '▼'}</span> Hồ đang {filling > 0 ? 'tích' : 'rút'} {f(Math.abs(filling), 0)} m³/s</>}
              </span>
              {L && <span className="text-[13px] text-slate-500">lúc {L.t.slice(11, 16)} ngày {vnDate(L.t)}</span>}
            </p>
            <p className="text-[12px] text-slate-500">{hourly ? 'Từng lần đo' : 'Mỗi ngày: mực nước lần đo cuối, lưu lượng trung bình'}</p>
          </div>

          <div className="flex flex-wrap items-baseline gap-x-5 gap-y-1 mb-1">
            <h3 className="text-[16px] font-bold text-slate-900">Mực nước thượng lưu so với quy trình (m)</h3>
            <div className="flex flex-wrap gap-x-4 gap-y-1 text-[12px] font-semibold text-slate-600">
              <span className="flex items-center gap-1.5"><i className="w-4 h-0.5" style={{ background: C_REAL }} />Thực tế</span>
              <span className="flex items-center gap-1.5"><i className="w-4 border-t-2 border-dashed" style={{ borderColor: C_QT }} />Theo quy trình{qtLast != null && !qtInView && <span className="font-medium text-slate-500">: {f(qtLast)} m</span>}
              </span>
            </div>
          </div>
          <div className="h-[210px]">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={series} syncId="hydro" margin={{ top: 8, right: RIGHT, left: 0, bottom: 8 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e3e9f1" />
                <XAxis dataKey="label" scale="band" hide />
                <defs>
                  <linearGradient id="hydro-water" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={C_REAL} stopOpacity={0.35} />
                    <stop offset="100%" stopColor={C_REAL} stopOpacity={0.05} />
                  </linearGradient>
                </defs>
                <YAxis domain={[yMin, yMax]} ticks={lvTicks.length ? lvTicks : undefined} interval={0} allowDataOverflow tick={tick10} tickLine={false} axisLine={false} width={AXIS_W} tickFormatter={(v) => Number(v).toFixed(2).replace('.', ',')} />
                <Tooltip content={<LevelTip />} />
                {qtInView && <Line dataKey="mnqt" stroke={C_QT} strokeWidth={2} strokeDasharray="6 4" dot={false} type="stepAfter" isAnimationActive={false} />}
                {/* Mặt nước hồ: vùng tô từ đáy khung lên tới mực nước thực tế */}
                <Area dataKey="mntl" baseValue={typeof yMin === 'number' ? yMin : 'dataMin'} stroke={C_REAL} strokeWidth={2.2} fill="url(#hydro-water)"
                  dot={showNums ? { r: 3, fill: C_REAL, fillOpacity: 1, strokeWidth: 0 } : false} activeDot={{ r: 4 }} type="monotone" isAnimationActive={false} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>

          <div className="flex flex-wrap items-baseline gap-x-5 gap-y-1 mt-4 mb-1">
            <h3 className="text-[16px] font-bold text-slate-900">Lưu lượng về hồ và xả (m³/s)</h3>
            <div className="flex flex-wrap gap-x-4 gap-y-1 text-[12px] font-semibold text-slate-600">
              {spillRows > 0 && <span className="flex items-center gap-1.5"><i className="w-3 h-3 rounded-sm" style={{ background: C_SPILL }} />Có xả tràn</span>}
            </div>
          </div>
          <div className="h-[220px]">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={series} syncId="hydro" margin={{ top: 4, right: RIGHT, left: 0, bottom: 0 }} barCategoryGap="20%">
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e3e9f1" />
                <XAxis dataKey="label" scale="band" tick={tick10} tickLine={false} axisLine={false} interval="preserveStartEnd" minTickGap={12} />
                <YAxis tick={tick10} tickLine={false} axisLine={false} width={AXIS_W} padding={showNums ? { top: 16, bottom: 16 } : undefined} tickFormatter={(v) => signed(Number(v))} />
                <Tooltip content={<FlowTip />} cursor={{ fill: '#f3f6fa' }} />
                <Bar dataKey="net" maxBarSize={30} minPointSize={1} radius={[3, 3, 0, 0]} isAnimationActive={false}>
                  {series.map((r) => <Cell key={r.t} fill={(r.qxa || 0) > 0 ? C_SPILL : (r.net || 0) < 0 ? C_DRAW : C_FILL} />)}
                  {showNums && <LabelList dataKey="net" content={<NetLabel />} />}
                </Bar>
                <ReferenceLine y={0} stroke="#8a97a8" />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Bảng từng lần đo */}
        <div className="bg-white rounded-lg border border-ink-200 overflow-hidden">
          <h3 className="px-4 sm:px-5 py-3 text-[16px] font-bold text-slate-900">Số liệu từng lần đo {rows.length > 300 && <span className="text-[12px] font-medium text-slate-500">(300 lần đo gần nhất)</span>}</h3>
          <div className="overflow-x-auto max-h-[420px]">
            <table className="w-full text-[12.5px] whitespace-nowrap">
              <thead className="sticky top-0 bg-ink-50 text-[11.5px] text-slate-500">
                <tr>
                  {['Thời gian', 'MN thượng lưu', 'MN quy trình', 'Chênh lệch', 'MN hạ lưu', 'Q về', 'Q chạy máy', 'Q xả tràn', 'Cửa xả', 'Dung tích HI'].map((h, i) => (
                    <th key={h} className={cn('px-3 py-2 font-semibold', i ? 'text-right' : 'text-left')}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-ink-100">
                {tableRows.map((r) => {
                  const lvr = levelOf(r);
                  const d = r.mntl != null && r.mnqt != null ? r.mntl - r.mnqt : null;
                  const spill = (r.qxa || 0) > 0;
                  return (
                    <tr key={r.t} className={cn(lvr === 'out' || spill ? 'bg-rose-50/70' : lvr === 'near' ? 'bg-amber-50/60' : '')}>
                      <td className="px-3 py-1.5 tabular-nums">{r.t.slice(11, 16)} {vnDate(r.t)}</td>
                      <td className="px-3 py-1.5 text-right tabular-nums font-semibold">{f(r.mntl, 3)}</td>
                      <td className="px-3 py-1.5 text-right tabular-nums">{f(r.mnqt)}</td>
                      <td className={cn('px-3 py-1.5 text-right tabular-nums', d != null && d < 0 ? 'text-rose-700' : 'text-slate-700')}>{d == null ? '–' : `${d > 0 ? '+' : ''}${f(d)}`}</td>
                      <td className="px-3 py-1.5 text-right tabular-nums">{f(r.mnhl)}</td>
                      <td className="px-3 py-1.5 text-right tabular-nums">{f(r.qve, 0)}</td>
                      <td className="px-3 py-1.5 text-right tabular-nums">{f(r.qmay, 0)}</td>
                      <td className={cn('px-3 py-1.5 text-right tabular-nums', spill && 'text-rose-700 font-bold')}>{f(r.qxa, 0)}</td>
                      <td className="px-3 py-1.5 text-right tabular-nums">{f(r.cua, 0)}</td>
                      <td className="px-3 py-1.5 text-right tabular-nums">{f(r.dt, 1)}</td>
                    </tr>
                  );
                })}
                {!tableRows.length && <tr><td colSpan={10} className="px-4 py-8 text-center text-slate-400">Không có số liệu trong khoảng này.</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      </>}
    </div>
  );
}

type TipP = { active?: boolean; payload?: { payload: Row & { label: string } }[] };
function LevelTip({ active, payload }: TipP) {
  const r = active && payload?.[0]?.payload;
  if (!r) return null;
  const d = r.mntl != null && r.mnqt != null ? r.mntl - r.mnqt : null;
  return (
    <div className="rounded-xl border border-ink-200 bg-white px-3 py-2 text-[13px] shadow-lg">
      <p className="font-bold text-slate-900">{r.label}</p>
      <p className="text-slate-600">Thực tế: <b className="text-slate-900">{f(r.mntl, 3)} m</b></p>
      <p className="text-slate-600">Quy trình: <b className="text-slate-900">{f(r.mnqt)} m</b>{d != null && <span className={d < 0 ? 'text-rose-700' : 'text-slate-500'}> ({d > 0 ? '+' : ''}{f(d)})</span>}</p>
      <p className="text-slate-500">MIN {f(r.mnMin)} · MAX {f(r.mnMax)}</p>
    </div>
  );
}
// Số tích / rút đặt trên đầu cột dương, dưới đáy cột âm
function NetLabel(p: { x?: number | string; y?: number | string; width?: number | string; height?: number | string; value?: number | string | null }) {
  if (p.value == null) return null;
  const v = Number(p.value), y = Number(p.y), h = Number(p.height);
  const top = Math.min(y, y + h), bottom = Math.max(y, y + h);
  return <text x={Number(p.x) + Number(p.width) / 2} y={v < 0 ? bottom + 13 : top - 5} textAnchor="middle" fontSize={Number(p.width) < 18 ? 9 : 11.5} fontWeight={700} fill="#334155">{signed(v)}</text>;
}
function FlowTip({ active, payload }: TipP) {
  const r = active && payload?.[0]?.payload;
  if (!r) return null;
  const net = netOf(r);
  return (
    <div className="rounded-xl border border-ink-200 bg-white px-3 py-2 text-[13px] shadow-lg">
      <p className="font-bold text-slate-900">{r.label}</p>
      <p className="text-slate-600">Về hồ: <b className="text-slate-900">{f(r.qve, 0)} m³/s</b></p>
      <p className="text-slate-600">Chạy máy: <b className="text-slate-900">{f(r.qmay, 0)} m³/s</b></p>
      <p className="text-slate-600">Xả tràn: <b className={(r.qxa || 0) > 0 ? 'text-rose-700' : 'text-slate-900'}>{f(r.qxa, 0)} m³/s</b>{(r.qxa || 0) > 0 && (r.cua || 0) > 0 ? ` · ${f(r.cua, 0)} cửa` : ''}</p>
      <p className="text-slate-900 font-bold border-t border-ink-200 mt-1 pt-1">Tổng xả: {f((r.qmay || 0) + (r.qxa || 0), 0)} m³/s</p>
      {net != null && <p className="text-slate-900 font-bold">{Math.round(net) === 0 ? 'Về hồ bằng xả' : `${net > 0 ? 'Hồ tích' : 'Hồ rút'}: ${f(Math.abs(net), 0)} m³/s`}</p>}
    </div>
  );
}
