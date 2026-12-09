// Tab HSE: sự kiện giám sát an toàn bằng AI qua camera (dữ liệu AIHSE trên OneDrive — /api/aihse).
// Chọn khoảng thời gian, lọc theo nhóm, ô đếm theo nhóm (kèm số camera), biểu đồ sự kiện theo ngày,
// bấm một cột để xem danh sách sự kiện của ngày đó.
import React, { useEffect, useMemo, useState } from 'react';
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { RefreshCw, ShieldAlert } from 'lucide-react';
import { cn } from '../lib/utils';

type TypeId = 'camera-status' | 'camera-tamper' | 'uniform' | 'area-safety' | 'smoke-alarm' | 'fall-detection' | 'fence' | 'crowd' | 'area';
const TYPES: { id: TypeId; label: string; short: string; color: string }[] = [
  { id: 'camera-status', label: 'Trạng thái camera', short: 'Camera', color: '#3aa0db' },
  { id: 'camera-tamper', label: 'Camera bị che', short: 'Bị che', color: '#e5484d' },
  { id: 'uniform', label: 'Giám sát trang phục', short: 'Trang phục', color: '#8b5cf6' },
  { id: 'area-safety', label: 'An toàn khu vực thi công', short: 'Thi công', color: '#f5a524' },
  { id: 'smoke-alarm', label: 'Cảnh báo khói lửa', short: 'Khói lửa', color: '#dc2626' },
  { id: 'fall-detection', label: 'Tư thế bất thường / người ngã', short: 'Người ngã', color: '#12a37a' },
  { id: 'fence', label: 'Giám sát hàng rào', short: 'Hàng rào', color: '#0ea5e9' },
  { id: 'crowd', label: 'Đông đúc', short: 'Đông đúc', color: '#ec4899' },
  { id: 'area', label: 'Giám sát khu vực', short: 'Khu vực', color: '#64748b' },
];
const META = Object.fromEntries(TYPES.map((t) => [t.id, t])) as Record<string, (typeof TYPES)[number]>;

type Summary = {
  from: string; to: string; generatedAt: string | null; approx: boolean; camerasAffected: number; total: number;
  kpi: Record<string, { events: number; cameras: number }>; days: { date: string; byType: Record<string, number> }[]; error?: string;
};
type Ev = { time: string; type: string; label: string; state: string; level: number; device: string; host: string; title: string; reason: string; code: string; id: string };

const pad = (n: number) => String(n).padStart(2, '0');
const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const addDays = (s: string, n: number) => { const d = new Date(`${s}T00:00:00`); d.setDate(d.getDate() + n); return ymd(d); };
const dm = (s: string) => `${s.slice(8, 10)}/${s.slice(5, 7)}`;
const fmtDateVN = (s: string) => `${s.slice(8, 10)}/${s.slice(5, 7)}/${s.slice(0, 4)}`;
const hm = (iso: string) => (iso.match(/T(\d{2}:\d{2}(:\d{2})?)/)?.[1] || iso);

type Preset = 'today' | '7' | '30' | '90' | 'month' | '12m';
const PRESETS: { id: Preset; label: string }[] = [
  { id: 'today', label: 'Hôm nay' }, { id: '7', label: '7 ngày' }, { id: '30', label: '30 ngày' },
  { id: '90', label: '90 ngày' }, { id: 'month', label: 'Tháng này' }, { id: '12m', label: '12 tháng' },
];
function presetRange(p: Preset): [string, string] {
  const today = ymd(new Date());
  if (p === 'today') return [today, today];
  if (p === 'month') return [`${today.slice(0, 8)}01`, today];
  if (p === '12m') return [addDays(today, -364), today];
  return [addDays(today, -(Number(p) - 1)), today];
}

export function HseDashboard() {
  const [preset, setPreset] = useState<Preset | null>('today');
  const [[from, to], setRange] = useState<[string, string]>(() => presetRange('today'));
  const [draft, setDraft] = useState<[string, string]>([from, to]);
  const [data, setData] = useState<Summary | null>(null);
  const [loading, setLoading] = useState(true);
  const [hidden, setHidden] = useState<Set<TypeId>>(new Set()); // nhóm bị tắt bằng chip lọc
  const [day, setDay] = useState<string | null>(null);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let off = false;
    setLoading(true);
    fetch(`/api/aihse?from=${from}&to=${to}`)
      .then(async (r) => { const j = await r.json(); if (!r.ok) throw new Error(j.error || 'Lỗi'); return j as Summary; })
      .then((j) => { if (!off) { setData(j); setDay((d) => (d && d >= from && d <= to ? d : null)); } })
      .catch((e) => { if (!off) setData({ error: e instanceof Error ? e.message : 'Không tải được dữ liệu' } as Summary); })
      .finally(() => { if (!off) setLoading(false); });
    return () => { off = true; };
  }, [from, to, tick]);

  const pick = (p: Preset) => { const r = presetRange(p); setPreset(p); setRange(r); setDraft(r); };
  const apply = () => { if (draft[0] && draft[1]) { setPreset(null); setRange(draft[0] <= draft[1] ? draft : [draft[1], draft[0]]); } };
  const toggle = (t: TypeId) => setHidden((h) => { const n = new Set(h); n.has(t) ? n.delete(t) : n.add(t); return n; });

  // Đủ mọi ngày trong khoảng (ngày không có sự kiện = 0) để trục ngày liền mạch; khoảng rất dài thì chỉ các ngày có dữ liệu.
  const chartRows = useMemo(() => {
    if (!data?.days) return [];
    const map = new Map(data.days.map((d) => [d.date, d.byType]));
    const span = Math.round((Date.parse(to) - Date.parse(from)) / 86400000) + 1;
    const dates = span <= 120 ? Array.from({ length: span }, (_, i) => addDays(from, i)) : data.days.map((d) => d.date);
    return dates.map((date) => {
      const byType = map.get(date) || {};
      const row: Record<string, number | string> = { date, total: 0 };
      for (const t of TYPES) { const n = hidden.has(t.id) ? 0 : byType[t.id] || 0; row[t.id] = n; (row.total as number) += n; }
      return row;
    });
  }, [data, from, to, hidden]);
  const shownTypes = TYPES.filter((t) => !hidden.has(t.id) && (data?.kpi?.[t.id]?.events || 0) > 0);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-xl font-black text-slate-900 tracking-tighter flex flex-wrap items-center gap-x-2 gap-y-0.5"><ShieldAlert size={20} className="text-brand-600 shrink-0" />Giám sát HSE bằng AI
            <span className="text-[13px] font-medium text-slate-500 tracking-normal">(Địa chỉ máy chủ: https://10.70.248.160)</span>
          </h2>
        </div>
        <button onClick={() => setTick((t) => t + 1)} className="flex items-center gap-2 px-3 py-2 rounded-md border border-ink-200 bg-white text-[13px] font-semibold text-ink-600 hover:bg-ink-50">
          <RefreshCw size={14} className={loading ? 'animate-spin' : ''} /> Làm mới
        </button>
      </div>

      {/* Khoảng thời gian */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {PRESETS.map((p) => (
            <button key={p.id} onClick={() => pick(p.id)}
              className={cn('px-4 py-2 rounded-full text-[13.5px] font-semibold border transition-colors', preset === p.id ? 'bg-brand-600 border-brand-600 text-white' : 'bg-white border-ink-200 text-ink-600 hover:border-brand-400')}>
              {p.label}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2 text-[13px] text-ink-500">
          Từ <input type="date" value={draft[0]} max={draft[1]} onChange={(e) => setDraft([e.target.value, draft[1]])} className="h-10 px-3 rounded-lg border border-ink-200 bg-white text-ink-800" />
          Đến <input type="date" value={draft[1]} min={draft[0]} onChange={(e) => setDraft([draft[0], e.target.value])} className="h-10 px-3 rounded-lg border border-ink-200 bg-white text-ink-800" />
          <button onClick={apply} className="h-10 px-4 rounded-lg border border-ink-200 bg-white font-semibold text-ink-800 hover:bg-ink-50">Áp dụng</button>
        </div>
      </div>

      {data?.error ? (
        <p className="p-6 rounded-lg border border-rose-200 bg-rose-50 text-[14px] text-rose-700">{data.error}</p>
      ) : (
        <>
          {/* Chip lọc nhóm */}
          <div className="flex flex-wrap gap-2">
            {TYPES.map((t) => {
              const off = hidden.has(t.id);
              return (
                <button key={t.id} onClick={() => toggle(t.id)} aria-pressed={!off} title={off ? 'Bấm để hiện lại trên biểu đồ' : 'Bấm để ẩn khỏi biểu đồ'}
                  className={cn('flex items-center gap-2 px-3.5 py-1.5 rounded-full border text-[13.5px] font-semibold transition-colors', off ? 'bg-ink-50 border-ink-200 text-ink-400 line-through' : 'bg-white border-ink-200 text-ink-800 hover:border-brand-400')}>
                  <span className="w-2.5 h-2.5 rounded-full" style={{ background: off ? '#cbd5e1' : t.color }} />{t.short}
                  <span className="text-ink-400 font-medium tabular-nums">{data?.kpi?.[t.id]?.events ?? 0}</span>
                </button>
              );
            })}
          </div>

          {/* Ô đếm */}
          <div className={cn('grid grid-cols-2 @2xl:grid-cols-4 @5xl:grid-cols-7 gap-3 transition-opacity', loading && 'opacity-60')}>
            <Kpi label="Tổng sự kiện" value={data?.total ?? 0} hint={`${data?.camerasAffected ?? 0} camera bị ảnh hưởng`} color="#1566b8" />
            {TYPES.map((t) => {
              const k = data?.kpi?.[t.id] || { events: 0, cameras: 0 };
              return <Kpi key={t.id} label={t.label} value={k.events} hint={`${data?.approx && k.cameras ? 'ít nhất ' : ''}${k.cameras} camera`} color={t.color} dim={hidden.has(t.id)} />;
            })}
          </div>

          {/* Sự kiện theo ngày */}
          <div className="p-5 bg-white rounded-xl border border-ink-200">
            <div className="flex flex-wrap items-start justify-between gap-3 mb-3">
              <h3 className="text-[16px] font-bold text-slate-900">Sự kiện theo ngày</h3>
              <div className="flex flex-wrap gap-x-4 gap-y-1 text-[12.5px] text-slate-600">
                {shownTypes.map((t) => <span key={t.id} className="flex items-center gap-1.5"><i className="w-3 h-3 rounded-sm" style={{ background: t.color }} />{t.label}</span>)}
              </div>
            </div>
            {chartRows.length === 0 || !data?.total ? (
              <p className="py-16 text-center text-[14px] text-slate-400">Không có sự kiện trong khoảng thời gian này.</p>
            ) : (
              <div className="h-[300px] [&_*:focus]:outline-none">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartRows} margin={{ top: 8, right: 8, bottom: 0, left: 0 }} barCategoryGap="18%"
                    onClick={(s: any) => { const d = s?.activeLabel ?? s?.activePayload?.[0]?.payload?.date; if (d) setDay(String(d)); }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e3e9f1" />
                    <XAxis dataKey="date" tickFormatter={dm} tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: '#586476' }} interval="preserveStartEnd" minTickGap={14} />
                    <YAxis allowDecimals={false} tickLine={false} axisLine={false} width={40} tick={{ fontSize: 11, fill: '#586476' }} />
                    <Tooltip cursor={{ fill: '#f3f6fa' }} content={<DayTip />} />
                    {shownTypes.map((t, i) => (
                      <Bar key={t.id} dataKey={t.id} stackId="d" fill={t.color} maxBarSize={36} cursor="pointer" radius={i === shownTypes.length - 1 ? [3, 3, 0, 0] : 0}>
                        {chartRows.map((r) => <Cell key={String(r.date)} fillOpacity={day && day !== r.date ? 0.45 : 1} />)}
                      </Bar>
                    ))}
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
            <p className="mt-2 text-[12.5px] text-slate-500">Bấm vào một cột để xem chi tiết sự kiện của ngày đó.</p>
          </div>

          {data?.days && <Matrix days={data.days} hidden={hidden} onPick={setDay} />}
          {day && <DayEvents date={day} hidden={hidden} onClose={() => setDay(null)} />}
        </>
      )}
    </div>
  );
}

function Kpi({ label, value, hint, color, dim }: { label: string; value: number; hint: string; color: string; dim?: boolean; key?: string }) {
  return (
    <div className={cn('rounded-xl border border-ink-200 bg-white px-4 py-3 shadow-sm', dim && 'opacity-50')} style={{ borderLeft: `4px solid ${color}` }}>
      <p className="text-[12px] font-bold uppercase tracking-wide text-slate-500 leading-tight min-h-[30px]">{label}</p>
      <p className="mt-1 text-[28px] font-extrabold text-ink-900 tabular-nums leading-tight">{value.toLocaleString('vi-VN')}</p>
      <p className="text-[12px] text-slate-500">{hint}</p>
    </div>
  );
}

function DayTip({ active, payload, label }: { active?: boolean; payload?: { dataKey: string; value: number }[]; label?: string }) {
  if (!active || !payload?.length) return null;
  const rows = payload.filter((p) => p.value > 0);
  const total = rows.reduce((a, p) => a + p.value, 0);
  return (
    <div className="rounded-lg border border-ink-200 bg-white px-3 py-2 text-[13px] shadow-lg">
      <p className="font-bold text-slate-900">{label ? fmtDateVN(label) : ''} · {total} sự kiện</p>
      {rows.map((p) => <p key={p.dataKey} className="flex items-center gap-1.5 text-slate-600"><i className="w-2.5 h-2.5 rounded-sm" style={{ background: META[p.dataKey]?.color }} />{META[p.dataKey]?.label || p.dataKey}: <b className="text-slate-900">{p.value}</b></p>)}
      <p className="mt-1 text-[11.5px] text-slate-400">Bấm để xem chi tiết</p>
    </div>
  );
}

/** Khung trượt bên phải: tổng hợp nhóm của ngày (sự kiện, camera) → "Xem chi tiết" ra danh sách sự kiện của nhóm. */
function DayEvents({ date, hidden, onClose }: { date: string; hidden: Set<TypeId>; onClose: () => void }) {
  const [events, setEvents] = useState<Ev[] | null>(null);
  const [err, setErr] = useState('');
  const [type, setType] = useState<string>('');
  useEffect(() => {
    let off = false;
    setEvents(null); setErr(''); setType('');
    fetch(`/api/aihse/day?date=${date}`).then((r) => r.json()).then((j) => { if (!off) j.error ? setErr(j.error) : setEvents(j.events || []); })
      .catch(() => { if (!off) setErr('Không tải được sự kiện'); });
    return () => { off = true; };
  }, [date]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') (type ? setType('') : onClose()); };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [type, onClose]);

  // Tổng hợp theo nhóm: số sự kiện và số camera khác nhau
  const groups = useMemo(() => {
    const m = new Map<string, { n: number; cams: Set<string> }>();
    for (const e of events || []) {
      if (hidden.has(e.type as TypeId)) continue;
      const g = m.get(e.type) || { n: 0, cams: new Set<string>() };
      g.n++; if (e.device) g.cams.add(e.device);
      m.set(e.type, g);
    }
    return [...m].sort((a, b) => b[1].n - a[1].n);
  }, [events, hidden]);
  const list = (events || []).filter((e) => e.type === type);
  const meta = META[type];

  return (
    <div className="fixed inset-0 z-[350]" role="dialog" aria-modal="true" aria-label={`Sự kiện ngày ${fmtDateVN(date)}`}>
      <div className="absolute inset-0 bg-black/40" onClick={onClose} />
      <div className="absolute right-0 top-0 h-full w-full max-w-[760px] bg-white shadow-2xl flex flex-col">
        <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-ink-100">
          <div className="min-w-0">
            <p className="text-[17px] font-bold text-slate-900">Ngày {fmtDateVN(date)}</p>
            <p className="text-[13px] text-slate-500">
              {type ? <>{meta?.label || type} · {list.length} sự kiện</> : 'Tổng hợp sự kiện theo nhóm'}
            </p>
          </div>
          <div className="flex items-center gap-1">
            {type && <button onClick={() => setType('')} className="h-9 px-3 rounded-lg border border-ink-200 text-[13px] font-semibold text-ink-700 hover:bg-ink-50">← Các nhóm</button>}
            <button onClick={onClose} className="w-9 h-9 flex items-center justify-center rounded-lg hover:bg-ink-100 text-[20px] leading-none" aria-label="Đóng">×</button>
          </div>
        </div>
        <div className="flex-1 overflow-auto">
          {err ? <p className="p-5 text-[14px] text-rose-700">{err}</p> : events === null ? (
            <div className="h-32 flex items-center justify-center"><div className="w-7 h-7 border-2 border-ink-200 border-t-brand-600 rounded-full animate-spin" /></div>
          ) : !type ? (
            groups.length === 0 ? <p className="p-8 text-center text-[14px] text-slate-400">Không có sự kiện.</p> : (
              <table className="w-full text-[13.5px]">
                <thead className="bg-ink-50 text-left text-[12px] text-slate-500">
                  <tr><th className="px-5 py-2.5 font-semibold">Nhóm</th><th className="px-3 py-2.5 font-semibold text-right">Sự kiện</th><th className="px-3 py-2.5 font-semibold text-right">Camera</th><th /></tr>
                </thead>
                <tbody className="divide-y divide-ink-100">
                  {groups.map(([t, g]) => (
                    <tr key={t}>
                      <td className="px-5 py-3"><span className="inline-flex items-center gap-2"><i className="w-2.5 h-2.5 rounded-full" style={{ background: META[t]?.color || '#94a3b8' }} />{META[t]?.label || t}</span></td>
                      <td className="px-3 py-3 text-right tabular-nums">{g.n}</td>
                      <td className="px-3 py-3 text-right tabular-nums">{g.cams.size}</td>
                      <td className="px-4 py-2 text-right"><button onClick={() => setType(t)} className="h-9 px-4 rounded-lg border border-ink-200 font-semibold text-ink-800 hover:border-brand-400 hover:bg-brand-50">Xem chi tiết</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )
          ) : (
            <table className="w-full text-[13px]">
              <thead className="sticky top-0 bg-ink-50 text-left text-[12px] text-slate-500">
                <tr><th className="px-4 py-2 font-semibold">Giờ</th><th className="px-4 py-2 font-semibold">Nội dung</th><th className="px-4 py-2 font-semibold">Camera</th><th className="px-4 py-2 font-semibold">Mức</th></tr>
              </thead>
              <tbody className="divide-y divide-ink-100">
                {list.map((e) => (
                  <tr key={e.id || e.time + e.device} className="align-top hover:bg-ink-50/60">
                    <td className="px-4 py-2 tabular-nums whitespace-nowrap">{hm(e.time)}</td>
                    <td className="px-4 py-2">{e.state || e.title || e.label}{e.title && e.state ? <span className="block text-[12px] text-slate-500">{e.title}</span> : null}</td>
                    <td className="px-4 py-2">{e.device}<span className="block text-[11.5px] text-slate-400">{e.host}</span></td>
                    <td className="px-4 py-2">{e.level >= 2 ? <span className="px-2 py-0.5 rounded-full bg-red-50 text-red-700 text-[11.5px] font-bold">Nặng</span> : <span className="px-2 py-0.5 rounded-full bg-ink-100 text-ink-600 text-[11.5px] font-semibold">Nhẹ</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}

/** Ma trận ngày × nhóm (mới nhất trước); bấm một dòng để mở chi tiết ngày đó. */
function Matrix({ days, hidden, onPick }: { days: { date: string; byType: Record<string, number> }[]; hidden: Set<TypeId>; onPick: (d: string) => void }) {
  const cols = TYPES.filter((t) => !hidden.has(t.id));
  const rows = [...days].reverse();
  if (!rows.length) return null;
  return (
    <div className="bg-white rounded-xl border border-ink-200 overflow-hidden">
      <h3 className="px-5 py-3 text-[16px] font-bold text-slate-900">Ma trận sự kiện theo ngày × nhóm</h3>
      <div className="overflow-x-auto max-h-[420px]">
        <table className="w-full text-[13px] whitespace-nowrap">
          <thead className="sticky top-0 bg-ink-50 text-[12px] text-slate-500">
            <tr><th className="px-4 py-2 text-left font-semibold">Ngày</th>{cols.map((t) => <th key={t.id} className="px-3 py-2 text-right font-semibold">{t.short}</th>)}<th className="px-4 py-2 text-right font-semibold">Tổng</th></tr>
          </thead>
          <tbody className="divide-y divide-ink-100">
            {rows.map((d) => {
              const total = cols.reduce((a, t) => a + (d.byType[t.id] || 0), 0);
              return (
                <tr key={d.date} onClick={() => onPick(d.date)} className="cursor-pointer hover:bg-brand-50/60">
                  <td className="px-4 py-2 font-semibold text-brand-700">{fmtDateVN(d.date)}</td>
                  {cols.map((t) => <td key={t.id} className="px-3 py-2 text-right tabular-nums">{d.byType[t.id] || <span className="text-ink-300">·</span>}</td>)}
                  <td className="px-4 py-2 text-right font-bold tabular-nums">{total}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
