// Tab "Khiếm khuyết": khiếm khuyết thiết bị xuất từ PMIS (/api/pmis-defects — file "Khiếm khuyết Pmis.xlsx" trên OneDrive EVN).
// Ô đếm theo trạng thái, biểu đồ theo thiết bị/khu vực, bảng danh sách có tìm kiếm và lọc trạng thái.
import React, { useEffect, useMemo, useState } from 'react';
import { BarChart, Bar, Cell, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, LabelList } from 'recharts';
import { RefreshCw, Search, X } from 'lucide-react';
import { cn } from '../lib/utils';
import { normalizeVi } from '../lib/text';

type Defect = {
  code: string; desc: string; unit: string; occurredAt: string | null; status: string;
  creator: string; detectedAt: string | null; updatedAt: string | null; doneAt: string | null;
  severity?: string;
};

// Mức độ: "Đặc biệt nghiêm trọng" tô đỏ, "Nghiêm trọng" tô vàng (cả dòng và nhãn); mức khác chỉ hiện nhãn xám.
type Sev = 'dbnt' | 'nt';
const SEV_LABEL: Record<Sev, string> = { dbnt: 'Đặc biệt nghiêm trọng', nt: 'Nghiêm trọng' };
function sevLevel(sev?: string): Sev | null {
  const v = (sev || '').normalize('NFC').toLowerCase();
  return v.includes('đặc biệt') ? 'dbnt' : v.includes('nghiêm trọng') ? 'nt' : null;
}
function severityStyle(sev?: string): { row: string; chip: string } | null {
  const v = (sev || '').normalize('NFC').toLowerCase();
  if (!v) return null;
  if (v.includes('đặc biệt')) return { row: 'bg-red-50 border-l-4 border-l-red-500', chip: 'bg-red-600 text-white border-red-600' };
  if (v.includes('nghiêm trọng')) return { row: 'bg-amber-50 border-l-4 border-l-amber-400', chip: 'bg-amber-300 text-amber-950 border-amber-400' };
  return { row: '', chip: 'bg-ink-100 text-ink-700 border-ink-200' };
}

// Màu theo trạng thái (chữ luôn kèm nhãn, không chỉ dựa vào màu)
const STATUS_STYLE: Record<string, { dot: string; chip: string }> = {
  'Mới': { dot: '#c2382c', chip: 'bg-red-50 text-red-700 border-red-200' },
  'Đang xử lý': { dot: '#1566b8', chip: 'bg-blue-50 text-blue-700 border-blue-200' },
  'Chờ vật tư': { dot: '#d97400', chip: 'bg-amber-50 text-amber-800 border-amber-200' },
  'Chờ dừng máy': { dot: '#6b4fbb', chip: 'bg-violet-50 text-violet-700 border-violet-200' },
};
const styleOf = (s: string) => STATUS_STYLE[s] || { dot: '#7a8696', chip: 'bg-ink-50 text-ink-600 border-ink-200' };
const STATUS_ORDER = ['Mới', 'Đang xử lý', 'Chờ vật tư', 'Chờ dừng máy'];

// Khu vực: IMR, H5, H6 (và mục có chữ "MR") thuộc Ialy mở rộng; còn lại là Ialy.
type Area = 'ialy' | 'mr';
const AREAS: { id: Area; label: string; color: string }[] = [
  { id: 'ialy', label: 'Ialy', color: '#1566b8' },
  { id: 'mr', label: 'Ialy mở rộng', color: '#e07d00' },
];
const areaOf = (unit: string): Area => (/^(IMR|H5|H6)$/i.test(unit) || /\bMR\b/i.test(unit) ? 'mr' : 'ialy');
// Đã hoàn thành: có ngày ở cột "Ngày hoàn thành", hoặc trạng thái PMIS ghi hoàn thành/đã xử lý/đóng.
const isDone = (d: { doneAt: string | null; status: string }) => !!d.doneAt || /hoàn thành|đã xử lý|đã đóng|^đóng/i.test(d.status);
const DONE = '__done__';
const areaMeta = (a: Area) => AREAS.find((x) => x.id === a)!;

const fmtDate = (iso: string | null, time = false) => {
  if (!iso) return '—';
  const [d, t] = iso.split('T');
  const [y, m, dd] = d.split('-');
  return `${dd}/${m}/${y}${time && t && t !== '00:00:00' ? ' ' + t.slice(0, 5) : ''}`;
};
// Tháng phát sinh (yyyy-mm) theo ngày xảy ra; thiếu thì lấy ngày phát hiện.
const monthOf = (d: { occurredAt: string | null; detectedAt: string | null }) => (d.occurredAt || d.detectedAt || '').slice(0, 7);
const monthLabel = (ym: string) => `Tháng ${+ym.slice(5, 7)}/${ym.slice(0, 4)}`;
const ageDays = (iso: string | null) => (iso ? Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 86400000)) : null);

// Thứ tự cố định của biểu đồ theo thiết bị / khu vực; mục không có trong danh sách xếp trước "Khác".
const UNIT_ORDER = ['H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'GM', 'TTĐK', 'TCT', 'GBA', 'IMR', 'CNN', 'OPY'];
// Màu đoạn trên thanh theo mức độ (khớp với ô đếm và màu dòng trong bảng)
type UnitRow = { name: string; normal: number; nt: number; dbnt: number; value: number };
const SEG: { key: 'normal' | 'nt' | 'dbnt'; label: string; color: string; text: string }[] = [
  { key: 'normal', label: 'Bình thường', color: '#1566b8', text: '#fff' },
  { key: 'nt', label: 'Nghiêm trọng', color: '#f5b31c', text: '#3d2a00' },
  { key: 'dbnt', label: 'Đặc biệt nghiêm trọng', color: '#d92d20', text: '#fff' },
];

/** Tổng số ghi ở trục phải (đoạn cuối có thể rộng 0 nên không gắn nhãn vào thanh được). */
function TotalTick({ x, y, payload, rows }: { x?: number; y?: number; payload?: { value: string }; rows: UnitRow[] }) {
  const r = rows.find((u) => u.name === payload?.value);
  return <text x={(x || 0) + 4} y={y} dy={4} fontSize={12} fontWeight={700} fill="#131a26">{r?.value ?? ''}</text>;
}

function UnitTooltip({ active, payload }: { active?: boolean; payload?: { payload: UnitRow }[] }) {
  const r = active && payload?.[0]?.payload;
  if (!r) return null;
  return (
    <div className="rounded-lg border border-ink-200 bg-white px-3 py-2 text-[13px] shadow-lg">
      <p className="font-bold text-slate-900">{r.name} · {r.value} chưa hoàn thành</p>
      {SEG.map((g) => (
        <p key={g.key} className="flex items-center gap-1.5 text-slate-600">
          <i className="w-2.5 h-2.5 rounded-sm" style={{ background: g.color }} />{g.label}: <b className="text-slate-900">{r[g.key]}</b>
        </p>
      ))}
    </div>
  );
}

const unitRank = (name: string) => {
  const k = UNIT_ORDER.indexOf(name.toUpperCase());
  return k >= 0 ? k : name === 'Khác' ? UNIT_ORDER.length + 1 : UNIT_ORDER.length;
};

export function PmisDefectsBoard() {
  const [items, setItems] = useState<Defect[] | null>(null);
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState('');
  const [status, setStatus] = useState<string | null>(null);
  const [unit, setUnit] = useState<string | null>(null);
  const [area, setArea] = useState<Area | null>(null);
  const [sev, setSev] = useState<Sev | null>(null);
  const [month, setMonth] = useState<string | null>(null); // null = tất cả các tháng

  const load = () => {
    setLoading(true); setError('');
    fetch('/api/pmis-defects')
      .then(async (r) => { const d = await r.json(); if (!r.ok) throw new Error(d.error || 'Lỗi'); return d; })
      .then((d: { items: Defect[]; updatedAt: string | null }) => { setItems(d.items || []); setUpdatedAt(d.updatedAt); })
      .catch((e) => setError(e instanceof Error ? e.message : 'Không tải được dữ liệu'))
      .finally(() => setLoading(false));
  };
  useEffect(load, []);

  // Các tháng có khiếm khuyết phát sinh (mới nhất trước) và số lượng mỗi tháng
  const months = useMemo(() => {
    const m = new Map<string, number>();
    (items || []).forEach((d) => { const k = monthOf(d); if (/^\d{4}-\d{2}$/.test(k)) m.set(k, (m.get(k) || 0) + 1); });
    return [...m].sort((a, b) => b[0].localeCompare(a[0]));
  }, [items]);
  // Mọi số liệu bên dưới (ô đếm, biểu đồ, danh sách) theo tháng đang chọn
  const scoped = useMemo(() => (items || []).filter((d) => !month || monthOf(d) === month), [items, month]);
  const allOpen = useMemo(() => scoped.filter((d) => !isDone(d)), [scoped]);
  const doneCount = useMemo(() => scoped.filter((d) => isDone(d) && (!area || areaOf(d.unit) === area)).length, [scoped, area]);
  const areaCount = useMemo(() => {
    const c: Record<Area, number> = { ialy: 0, mr: 0 };
    allOpen.forEach((d) => { c[areaOf(d.unit)]++; });
    return c;
  }, [allOpen]);
  // Ô đếm, biểu đồ và danh sách đều theo khu vực đang chọn
  const open = useMemo(() => allOpen.filter((d) => !area || areaOf(d.unit) === area), [allOpen, area]);
  const byStatus = useMemo(() => {
    const m = new Map<string, number>();
    open.forEach((d) => m.set(d.status, (m.get(d.status) || 0) + 1));
    return [...m].sort((a, b) => (STATUS_ORDER.indexOf(a[0]) + 99) % 99 - (STATUS_ORDER.indexOf(b[0]) + 99) % 99);
  }, [open]);
  // Ô mức độ: đếm khiếm khuyết CHƯA hoàn thành theo mức độ (khu vực đang chọn)
  const sevCount = useMemo(() => {
    const c: Record<Sev, number> = { dbnt: 0, nt: 0 };
    open.forEach((d) => { const l = sevLevel(d.severity); if (l) c[l]++; });
    return c;
  }, [open]);
  // Mỗi thiết bị / khu vực: số chưa hoàn thành chia theo mức độ (bình thường · nghiêm trọng · đặc biệt nghiêm trọng)
  const byUnit = useMemo(() => {
    const m = new Map<string, UnitRow>();
    open.forEach((d) => {
      const r = m.get(d.unit) || { name: d.unit, normal: 0, nt: 0, dbnt: 0, value: 0 };
      const l = sevLevel(d.severity);
      if (l) r[l]++; else r.normal++;
      r.value++;
      m.set(d.unit, r);
    });
    return [...m.values()].sort((a, b) => unitRank(a.name) - unitRank(b.name) || a.name.localeCompare(b.name, 'vi'));
  }, [open]);

  const list = useMemo(() => {
    const n = normalizeVi(q);
    return scoped
      .filter((d) => (!area || areaOf(d.unit) === area) && (!status || (status === DONE ? isDone(d) : d.status === status && !isDone(d))) && (!unit || d.unit === unit) && (!sev || (sevLevel(d.severity) === sev && (status === DONE || !isDone(d)))))
      .filter((d) => !n || normalizeVi(`${d.code} ${d.desc} ${d.creator}`).includes(n))
      // Chưa hoàn thành lên trước, đã hoàn thành xuống cuối; trong mỗi nhóm "Mới" lên đầu, sau đó mới nhất trước
      .sort((a, b) => Number(isDone(a)) - Number(isDone(b)) || Number(b.status === 'Mới') - Number(a.status === 'Mới') || (b.occurredAt || '').localeCompare(a.occurredAt || ''));
  }, [scoped, q, status, unit, area, sev]);
  // Chia danh sách theo khu vực (Ialy trước, Ialy mở rộng sau)
  const groups = useMemo(() => AREAS.map((a) => ({ ...a, rows: list.filter((d) => areaOf(d.unit) === a.id) })).filter((g) => g.rows.length), [list]);

  if (loading && !items) {
    return <div className="h-64 flex items-center justify-center"><div className="w-8 h-8 border-2 border-ink-200 border-t-brand-600 rounded-full animate-spin" /></div>;
  }
  if (error && !items) {
    return (
      <div className="p-6 rounded-lg border border-rose-200 bg-rose-50 text-[14px] text-rose-700 flex items-center justify-between gap-3">
        <span>{error}</span>
        <button onClick={load} className="px-3 py-1.5 rounded-md bg-white border border-rose-200 font-semibold">Thử lại</button>
      </div>
    );
  }

  const total = open.length;
  return (
    <div className="space-y-6">
      <div className="flex flex-col @2xl:flex-row @2xl:items-end justify-between gap-3">
        <div>
          <h2 className="text-xl font-black text-slate-900 tracking-tighter">Khiếm khuyết thiết bị (PMIS)</h2>
          <p className="text-sm text-slate-500 mt-1">
            {month && <b className="text-ink-700">{monthLabel(month)}: phát sinh {total + doneCount} · </b>}
            {total} chưa hoàn thành · {doneCount} đã hoàn thành{updatedAt ? ` · cập nhật ${fmtDate(updatedAt)}` : ''}
          </p>
        </div>
        <div className="self-start flex flex-wrap items-center gap-2">
          <select value={month || ''} onChange={(e) => { setMonth(e.target.value || null); setUnit(null); }} aria-label="Xem khiếm khuyết theo tháng phát sinh"
            className="px-3 py-2 rounded-md border border-ink-200 bg-white text-[13px] font-semibold text-ink-700 focus:outline-none focus:ring-2 focus:ring-brand-500/20 cursor-pointer">
            <option value="">Tất cả các tháng</option>
            {months.map(([m, n]) => <option key={m} value={m}>{monthLabel(m)} ({n})</option>)}
          </select>
          <button onClick={load} className="flex items-center gap-2 px-3 py-2 rounded-md border border-ink-200 bg-white text-[13px] font-semibold text-ink-600 hover:bg-ink-50">
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} /> Làm mới
          </button>
        </div>
      </div>

      {/* Chọn khu vực */}
      <div className="flex flex-wrap bg-ink-100 p-1 rounded-lg w-fit max-w-full border border-ink-200" role="tablist">
        {[{ id: null as Area | null, label: 'Tất cả', color: '#475467', n: allOpen.length }, ...AREAS.map((a) => ({ ...a, n: areaCount[a.id] }))].map((a) => (
          <button key={a.label} role="tab" aria-selected={area === a.id}
            onClick={() => { setArea(a.id); setUnit(null); }}
            className={cn('flex items-center gap-2 px-4 py-2 rounded-md text-[13.5px] font-semibold transition-all', area === a.id ? 'bg-white text-brand-700 shadow-sm' : 'text-ink-500 hover:text-ink-800')}>
            <span className="w-2.5 h-2.5 rounded-full" style={{ background: a.color }} />{a.label}
            <span className="px-1.5 rounded bg-ink-100 text-[11.5px] tabular-nums">{a.n}</span>
          </button>
        ))}
      </div>

      {/* Ô đếm theo trạng thái — bấm để lọc bảng */}
      <div className="grid grid-cols-2 @2xl:grid-cols-3 @4xl:grid-cols-4 gap-3">
        {byStatus.map(([s, n]) => (
          <button
            key={s}
            onClick={() => setStatus(status === s ? null : s)}
            className={cn('text-left rounded-lg border bg-white px-4 py-3 transition-colors hover:border-brand-400', status === s ? 'border-brand-500 ring-2 ring-brand-500/15' : 'border-ink-200')}
          >
            <span className="flex items-center gap-2 text-[12px] font-bold uppercase tracking-wider text-slate-500">
              <span className="w-2.5 h-2.5 rounded-full" style={{ background: styleOf(s).dot }} />{s}
            </span>
            <span className="mt-1 block text-[30px] font-extrabold text-ink-900 tabular-nums leading-tight">{n}</span>
          </button>
        ))}
        {/* Đã hoàn thành: vẫn đếm, bấm để xem danh sách đã xong */}
        <button
          onClick={() => setStatus(status === DONE ? null : DONE)}
          className={cn('text-left rounded-lg border px-4 py-3 transition-colors hover:border-emerald-400', status === DONE ? 'border-emerald-500 ring-2 ring-emerald-500/15 bg-emerald-50' : 'border-emerald-200 bg-emerald-50/50')}
        >
          <span className="flex items-center gap-2 text-[12px] font-bold uppercase tracking-wider text-emerald-700">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-600" />Đã hoàn thành
          </span>
          <span className="mt-1 block text-[30px] font-extrabold text-emerald-800 tabular-nums leading-tight">{doneCount}</span>
        </button>
        {/* Mức độ: Nghiêm trọng (vàng) · Đặc biệt nghiêm trọng (đỏ) — bấm để lọc */}
        {(['nt', 'dbnt'] as const).map((k) => {
          const red = k === 'dbnt';
          const on = sev === k;
          return (
            <button key={k} onClick={() => setSev(on ? null : k)}
              className={cn('text-left rounded-lg border px-4 py-3 transition-colors',
                red ? (on ? 'border-red-500 ring-2 ring-red-500/20 bg-red-100' : 'border-red-200 bg-red-50 hover:border-red-400')
                    : (on ? 'border-amber-500 ring-2 ring-amber-500/20 bg-amber-100' : 'border-amber-200 bg-amber-50 hover:border-amber-400'))}>
              <span className={cn('flex items-center gap-2 text-[12px] font-bold uppercase tracking-wider', red ? 'text-red-700' : 'text-amber-800')}>
                <span className={cn('w-2.5 h-2.5 rounded-full', red ? 'bg-red-600' : 'bg-amber-400')} />{SEV_LABEL[k]}
              </span>
              <span className={cn('mt-1 block text-[30px] font-extrabold tabular-nums leading-tight', red ? 'text-red-700' : 'text-amber-900')}>{sevCount[k]}</span>
            </button>
          );
        })}
      </div>

      {/* Theo thiết bị / khu vực */}
      <div className="p-5 bg-white rounded-lg border border-ink-200">
        <h3 className="text-[15px] font-bold text-slate-800">Theo thiết bị / khu vực</h3>
        <p className="text-[12.5px] text-slate-500 mb-2">Số khiếm khuyết chưa hoàn thành, chia theo mức độ</p>
        <div className="flex flex-wrap gap-x-4 gap-y-1 mb-3 text-[12px] font-semibold text-slate-600">
          {SEG.map((g) => <span key={g.key} className="flex items-center gap-1.5"><i className="w-3 h-3 rounded-sm" style={{ background: g.color }} />{g.label}</span>)}
        </div>
        <div style={{ height: Math.max(180, byUnit.length * 30 + 30) }}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={byUnit} layout="vertical" margin={{ top: 0, right: 4, bottom: 0, left: 0 }} barCategoryGap={6}>
              <CartesianGrid horizontal={false} stroke="#e3e9f1" />
              <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11, fill: '#7a8696' }} axisLine={false} tickLine={false} />
              <YAxis yAxisId="l" type="category" dataKey="name" width={70} interval={0} tick={{ fontSize: 12, fill: '#222c3a', fontWeight: 600 }} axisLine={false} tickLine={false} />
              <YAxis yAxisId="r" orientation="right" type="category" dataKey="name" width={32} interval={0} tick={<TotalTick rows={byUnit} />} axisLine={false} tickLine={false} />
              {/* Có 2 trục tên nên chú thích phải bám trục "l", nếu không sẽ trỏ sai dòng */}
              <Tooltip axisId="l" cursor={{ fill: '#f3f6fa' }} content={<UnitTooltip />} />
              {SEG.map((g, i) => (
                <Bar key={g.key} yAxisId="l" dataKey={g.key} stackId="sev" fill={g.color} maxBarSize={20} cursor="pointer"
                  radius={i === 0 ? [4, 0, 0, 4] : i === SEG.length - 1 ? [0, 4, 4, 0] : 0}
                  onClick={(d: any) => { const n = d?.name ?? d?.payload?.name; if (n) setUnit(unit === n ? null : n); }}>
                  {/* Đang lọc một thiết bị thì làm mờ các dòng khác */}
                  {byUnit.map((u) => <Cell key={u.name} fillOpacity={unit && unit !== u.name ? 0.35 : 1} />)}
                  <LabelList dataKey={g.key} position="center" formatter={(v: unknown) => (Number(v) > 0 ? String(v) : '')} style={{ fill: g.text, fontSize: 11, fontWeight: 700 }} />
                </Bar>
              ))}
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Danh sách */}
      <div className="bg-white rounded-lg border border-ink-200 overflow-hidden">
        <div className="p-4 border-b border-ink-100 flex flex-col @xl:flex-row @xl:items-center gap-3">
          <div className="relative flex-1">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-400" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm mã, mô tả, người tạo…"
              className="w-full pl-9 pr-3 py-2 rounded-md border border-ink-200 text-[14px] outline-none focus:border-brand-500" />
          </div>
          <div className="flex flex-wrap items-center gap-2 text-[12.5px]">
            {month && <button onClick={() => setMonth(null)} className="flex items-center gap-1 px-2.5 py-1 rounded-full border border-brand-300 bg-brand-50 text-brand-700 font-semibold">{monthLabel(month)} <X size={12} /></button>}
            {sev && <button onClick={() => setSev(null)} className={cn('flex items-center gap-1 px-2.5 py-1 rounded-full border font-semibold', sev === 'dbnt' ? 'border-red-300 bg-red-50 text-red-700' : 'border-amber-300 bg-amber-50 text-amber-800')}>{SEV_LABEL[sev]} <X size={12} /></button>}
            {status && <button onClick={() => setStatus(null)} className="flex items-center gap-1 px-2.5 py-1 rounded-full border border-brand-300 bg-brand-50 text-brand-700 font-semibold">{status === DONE ? 'Đã hoàn thành' : status} <X size={12} /></button>}
            {unit && <button onClick={() => setUnit(null)} className="flex items-center gap-1 px-2.5 py-1 rounded-full border border-brand-300 bg-brand-50 text-brand-700 font-semibold">{unit} <X size={12} /></button>}
            <span className="text-slate-500">{list.length} dòng</span>
          </div>
        </div>
        {groups.map((g) => (
          <section key={g.id}>
            <h4 className="px-4 py-2 bg-ink-50 border-b border-ink-100 text-[13px] font-bold uppercase tracking-wide flex items-center gap-2" style={{ color: g.color }}>
              <span className="w-2.5 h-2.5 rounded-full" style={{ background: g.color }} />{g.label}
              <span className="text-slate-500 font-semibold normal-case tracking-normal">· {g.rows.length} khiếm khuyết</span>
            </h4>
            <ul className="divide-y divide-ink-100 border-b border-ink-100">
              {g.rows.map((d) => {
                const age = ageDays(d.occurredAt);
                const sev = severityStyle(d.severity);
                return (
                  <li key={d.code + d.occurredAt} className={cn('px-4 py-3 flex flex-col @3xl:flex-row @3xl:items-start gap-2 @3xl:gap-4', sev?.row)}>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2 mb-1">
                        <span className="text-[12px] font-bold text-brand-700 tabular-nums">{d.code}</span>
                        <span className="px-1.5 py-0.5 rounded bg-ink-100 text-[11px] font-bold text-ink-700">{d.unit}</span>
                        <span className={cn('px-2 py-0.5 rounded-full border text-[11.5px] font-semibold', styleOf(d.status).chip)}>{d.status}</span>
                        {sev && <span className={cn('px-2 py-0.5 rounded-full border text-[11.5px] font-bold', sev.chip)}>{d.severity}</span>}
                      </div>
                      <p className="text-[14px] text-ink-800 leading-snug break-words">{d.desc}</p>
                    </div>
                    <div className="shrink-0 @3xl:w-52 text-[12.5px] text-slate-500 @3xl:text-right space-y-0.5">
                      <div>Xảy ra: <b className="text-ink-700">{fmtDate(d.occurredAt, true)}</b></div>
                      {age !== null && !isDone(d) && <div className={age > 90 ? 'text-red-600 font-semibold' : ''}>Tồn {age} ngày</div>}
                      {isDone(d) && <div className="text-emerald-700 font-semibold">Hoàn thành{d.doneAt ? ` ${fmtDate(d.doneAt)}` : ''}</div>}
                      <div>Người tạo: {d.creator || '—'}</div>
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
        {list.length === 0 && <p className="px-4 py-10 text-center text-[14px] text-slate-400">Không có khiếm khuyết nào khớp.</p>}
      </div>
    </div>
  );
}
