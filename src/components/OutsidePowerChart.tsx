// Tự dùng 35kV mua ngoài (trạm F4 Ialy MR) — đọc /api/outside-power (file "Tự dùng mua ngoài.xlsx" trên OneDrive EVN).
// Cột điện theo hoá đơn từng tháng; tháng đang chạy (chưa có hoá đơn) là cột lũy kế mới nhất (số đọc công tơ về 0 đầu tháng).
import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { PeriodToggle } from './PeriodToggle';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell, LabelList,
} from 'recharts';

// kwh null = không biết; from = ngày trước thiếu số liệu nên kwh gộp từ ngày `from` tới ngày này (máy chủ tính từ lũy kế).
type Day = { date: string; day: number; kwh: number | null; cum: number; bt: number; cd: number; td: number; from?: number };
type Month = { month: string; kwh: number; cost: number };
type Bar = Month & { running: boolean; upTo?: string };
// ignored: các dòng trong file có ngày chưa tới (gõ nhầm) mà máy chủ đã bỏ qua — báo để sửa file.
type Data = { month: string | null; months: string[]; daily: Day[]; monthly: Month[]; error?: string; ignored?: string[]; range?: Day[] };

const C_MAIN = '#1566b8';
const C_PREV = '#e07d00';
const fmt = (v: number) => v.toLocaleString('vi-VN', { maximumFractionDigits: 1 });
const label = (ym: string) => `${+ym.slice(5, 7)}/${ym.slice(0, 4)}`;
const short = (ym: string) => `T${+ym.slice(5, 7)}`;
const prevOf = (ym: string) => {
  const y = +ym.slice(0, 4), m = +ym.slice(5, 7);
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`;
};

// title: nhãn ngày đầy đủ (d/m); chế độ Tuỳ chọn trục hoành ghi d/m.
type DayRow = { day: number; label: string; title: string; kwh: number | null; cum: number | null; from?: number; missing?: boolean };
function DayTooltip({ active, payload }: { active?: boolean; payload?: { payload: DayRow }[] }) {
  const d = active && payload?.[0]?.payload;
  if (!d) return null;
  return (
    <div className="rounded-xl border border-ink-200 bg-white px-3 py-2 text-sm shadow-lg">
      <p className="font-bold text-slate-900">Ngày {d.title}</p>
      {d.missing ? <p className="text-slate-500">Chưa có số liệu</p> : d.kwh === null ? <p className="text-slate-500">Chưa tính được số trong ngày</p> : <>
        <p className="text-slate-600">{d.from ? `Ngày ${d.from}–${d.day}:` : 'Trong ngày:'} <b className="text-slate-900">{fmt(d.kwh)} kWh</b></p>
        {d.from && <p className="text-amber-700 text-xs">Gồm cả ngày thiếu số liệu ({d.from}{d.day - 1 > d.from ? `–${d.day - 1}` : ''}/{d.title.split('/')[1]})</p>}
        <p className="text-slate-600 border-t border-ink-200 mt-1 pt-1">Lũy kế tháng: <b className="text-slate-900">{fmt(d.cum || 0)} kWh</b></p>
      </>}
    </div>
  );
}

const tooltipStyle = { borderRadius: '12px', border: '1px solid #e3e9f1', boxShadow: '0 8px 24px rgb(4 33 31 / 0.12)', fontSize: 13 };

export function OutsidePowerChart() {
  const [month, setMonth] = useState('');
  const [range, setRange] = useState(false);
  const [rFrom, setRFrom] = useState('');
  const [rTo, setRTo] = useState('');
  const [data, setData] = useState<Data | null>(null);
  const [loading, setLoading] = useState(true);
  // Khung hẹp (điện thoại): 13 cột tháng quá sát nên số trên cột ghi gọn theo nghìn kWh (11,5k).
  const monthRef = useRef<HTMLDivElement>(null);
  const [narrow, setNarrow] = useState(false);
  useEffect(() => {
    const el = monthRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setNarrow(e.contentRect.width < 560));
    ro.observe(el);
    return () => ro.disconnect();
  }, [data?.error]);

  useEffect(() => {
    let off = false;
    setLoading(true);
    const q = new URLSearchParams();
    if (month) q.set('month', month);
    if (range && rFrom && rTo) { q.set('from', rFrom); q.set('to', rTo); }
    fetch(`/api/outside-power?${q}`)
      .then((r) => r.json())
      // Lỗi (401/502…) trả về { error } không có mảng — chuẩn hoá để không làm sập cả trang.
      .then((d: Partial<Data>) => { if (!off) setData({ month: d.month ?? null, months: d.months || [], daily: d.daily || [], monthly: d.monthly || [], error: d.error, ignored: d.ignored || [], range: d.range }); })
      .catch(() => { if (!off) setData({ month: null, months: [], daily: [], monthly: [], error: 'Không tải được dữ liệu' }); })
      .finally(() => { if (!off) setLoading(false); });
    return () => { off = true; };
  }, [month, range, rFrom, rTo]);
  // Lần đầu bấm Tuỳ chọn: mặc định từ đầu tháng đang xem đến ngày có số liệu mới nhất
  useEffect(() => {
    if (range && !rFrom && data?.daily.length) { const l = data.daily[data.daily.length - 1].date; setRFrom(`${l.slice(0, 8)}01`); setRTo(l); }
  }, [range, data?.daily]); // eslint-disable-line react-hooks/exhaustive-deps

  const cur = data?.month || '';
  const daily = data?.daily || [];
  const last = daily[daily.length - 1];
  const prev = data?.monthly.find((m) => m.month === prevOf(cur));
  const bill = data?.monthly.find((m) => m.month === cur);
  // Các tháng đã có hoá đơn + tháng đang chọn (chưa có hoá đơn) lấy lũy kế mới nhất.
  const bars: Bar[] = (data?.monthly || []).map((m) => ({ ...m, running: false }));
  if (cur && !bill && last) bars.push({ month: cur, kwh: last.cum, cost: 0, running: true, upTo: `${last.day}/${+cur.slice(5, 7)}` });
  while (bars.length > 13) bars.shift();

  // Từng ngày trong tháng: cột "Trong ngày" (kWh). Không chia theo biểu giá vì cột lũy kế BT/CĐ/TĐ trong file cập nhật trễ 1–2 ngày.
  const daysInMonth = cur ? new Date(+cur.slice(0, 4), +cur.slice(5, 7), 0).getDate() : 0;
  const days: DayRow[] = Array.from({ length: daysInMonth }, (_, i) => {
    const d = daily.find((x) => x.day === i + 1);
    return { day: i + 1, label: String(i + 1), title: `${i + 1}/${+cur.slice(5, 7)}`, kwh: d ? d.kwh : null, cum: d ? d.cum : null, from: d?.from, missing: !d };
  });
  // Tuỳ chọn: từng ngày có trong khoảng
  const rangeDays: DayRow[] = (data?.range || []).map((d) => {
    const t = `${+d.date.slice(8, 10)}/${+d.date.slice(5, 7)}`;
    return { day: d.day, label: t, title: t, kwh: d.kwh, cum: d.cum, from: d.from };
  });
  const rangeSum = rangeDays.reduce((a, d) => a + (d.kwh || 0), 0);
  const shownDays = range ? rangeDays : days;

  const tiles = range ? [
    { k: 'Tổng trong khoảng', v: rangeDays.length ? `${fmt(rangeSum)} kWh` : '–', hint: rFrom && rTo ? `${rFrom.split('-').reverse().join('/')} – ${rTo.split('-').reverse().join('/')}` : '' },
    { k: 'Số ngày có số liệu', v: String(rangeDays.filter((d) => d.kwh != null).length), hint: 'ngày' },
    { k: 'Trung bình mỗi ngày', v: rangeDays.some((d) => d.kwh != null) ? `${fmt(rangeSum / rangeDays.filter((d) => d.kwh != null).length)} kWh` : '–', hint: '' },
  ] : [
    { k: 'Lũy kế tháng', v: last ? `${fmt(last.cum)} kWh` : '–', hint: last ? `đến ngày ${last.day}/${+cur.slice(5, 7)}` : '' },
    { k: 'Tháng trước (hoá đơn)', v: prev ? `${fmt(prev.kwh)} kWh` : '–', hint: prev ? `${fmt(prev.cost)} đ` : '' },
    { k: 'Bình thường / Cao điểm / Thấp điểm', v: last ? `${fmt(last.bt)} / ${fmt(last.cd)} / ${fmt(last.td)}` : '–', hint: 'kWh, lũy kế tháng' },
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
          <h3 className="text-xl font-black text-slate-900 tracking-tighter leading-none">Tự dùng 35kV</h3>
          <p className="text-sm text-slate-500 font-medium mt-1">Đơn vị: kWh</p>
        </div>
        <PeriodToggle range={range} onRange={setRange} from={rFrom} to={rTo} setFrom={setRFrom} setTo={setRTo}>
          <select id="outside-month" aria-label="Chọn tháng" value={cur} onChange={(e) => setMonth(e.target.value)} disabled={!data?.months.length}
            className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-1.5 text-sm font-bold text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500/20 cursor-pointer">
            {(data?.months || []).slice().reverse().map((m) => <option key={m} value={m}>Tháng {label(m)}</option>)}
          </select>
        </PeriodToggle>
      </div>

      {!!data?.ignored?.length && (
        <p className="mb-4 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-[12.5px] text-amber-900">
          ⚠ File “Tự dùng mua ngoài.xlsx” có dòng ghi ngày chưa tới nên đã bỏ qua: {data.ignored.join('; ')}. Đề nghị kiểm tra, sửa lại ngày trong file.
        </p>
      )}
      {data?.error ? (
        <p className="text-sm text-red-600 py-10 text-center">{data.error}</p>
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

          <div className={`h-[220px] w-full transition-opacity ${loading ? 'opacity-50' : ''}`}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={shownDays} margin={{ top: 18, right: 8, bottom: 0, left: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e3e9f1" />
                <XAxis dataKey="label" tickLine={false} axisLine={false} interval="preserveStartEnd" tick={{ fontSize: 10, fill: '#586476' }} />
                <YAxis tickLine={false} axisLine={false} width={48} allowDecimals={false} tick={{ fontSize: 11, fill: '#586476' }} tickFormatter={(v) => fmt(v)} />
                <Tooltip contentStyle={tooltipStyle} cursor={{ fill: '#f3f6fa' }} content={<DayTooltip />} />
                {/* Ngày có số liệu bằng 0 vẫn có vạch mỏng + số 0; ngày chưa có số liệu (null) để trống. Ngày gộp (thiếu ngày trước) tô cam. */}
                <Bar dataKey="kwh" name="Trong ngày" fill={C_MAIN} maxBarSize={22} radius={[3, 3, 0, 0]} animationDuration={700} minPointSize={2}>
                  {shownDays.map((d) => <Cell key={d.title} fill={d.from ? C_PREV : C_MAIN} />)}
                  <LabelList dataKey="kwh" position="top" formatter={(v: unknown) => (v == null || shownDays.length > 40 ? '' : fmt(Number(v)))} style={{ fill: '#131a26', fontSize: 10, fontWeight: 700 }} />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>

          {shownDays.some((d) => d.from) && (
            <p className="mt-1 text-xs text-slate-500"><i className="inline-block w-2.5 h-2.5 rounded-sm align-middle mr-1" style={{ background: C_PREV }} />Cột cam: gồm cả ngày trước đó bị thiếu số liệu (tính từ lũy kế tháng).</p>
          )}
          <p className="text-sm font-bold text-slate-700 mt-6 mb-2">Điện mua ngoài theo tháng</p>
          <div className="h-[220px] w-full" ref={monthRef}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={bars} margin={{ top: 20, right: 8, bottom: 0, left: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e3e9f1" />
                <XAxis dataKey="month" tickFormatter={short} tickLine={false} axisLine={false} interval={0} tick={{ fontSize: 10, fill: '#586476' }} />
                <YAxis tickLine={false} axisLine={false} width={48} tick={{ fontSize: 11, fill: '#586476' }} tickFormatter={(v) => fmt(v)} />
                <Tooltip contentStyle={tooltipStyle} cursor={{ fill: '#f3f6fa' }} labelFormatter={(m) => `Tháng ${label(String(m))}`}
                  formatter={(v, _n, p) => { const b = p.payload as Bar; return b.running ? [`${fmt(Number(v))} kWh (đến ngày ${b.upTo})`, 'Lũy kế tháng'] : [`${fmt(Number(v))} kWh · ${fmt(b.cost)} đ`, 'Hoá đơn']; }} />
                <Bar dataKey="kwh" radius={[4, 4, 0, 0]} maxBarSize={36} animationDuration={800}>
                  {bars.map((m) => <Cell key={m.month} fill={m.running ? C_PREV : C_MAIN} />)}
                  <LabelList dataKey="kwh" position="top" formatter={(v: unknown) => (Number(v) > 0 ? (narrow ? `${fmt(Math.round(Number(v) / 100) / 10)}k` : fmt(Math.round(Number(v)))) : '')} style={{ fill: '#131a26', fontSize: narrow ? 9 : 10, fontWeight: 700 }} />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </>
      )}
    </motion.div>
  );
}
