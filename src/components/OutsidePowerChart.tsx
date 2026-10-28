// Tự dùng 35kV mua ngoài (trạm F4 Ialy MR) — đọc /api/outside-power (file "Tự dùng mua ngoài.xlsx" trên OneDrive EVN).
// Số đọc công tơ là LŨY KẾ THÁNG (về 0 đầu mỗi tháng) nên vẽ dạng bậc thang lũy kế theo ngày trong tháng,
// kèm vạch so sánh với tổng tháng trước (theo hoá đơn); bên dưới là cột điện hoá đơn 13 tháng gần nhất.
import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import {
  AreaChart, Area, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, ReferenceLine, Cell,
} from 'recharts';

type Day = { date: string; day: number; kwh: number; cum: number; bt: number; cd: number; td: number };
type Month = { month: string; kwh: number; cost: number };
type Data = { month: string | null; months: string[]; daily: Day[]; monthly: Month[]; error?: string };

const C_MAIN = '#1566b8';
const C_PREV = '#e07d00';
const fmt = (v: number) => v.toLocaleString('vi-VN', { maximumFractionDigits: 1 });
const label = (ym: string) => `${+ym.slice(5, 7)}/${ym.slice(0, 4)}`;
const short = (ym: string) => `T${+ym.slice(5, 7)}`;
const prevOf = (ym: string) => {
  const y = +ym.slice(0, 4), m = +ym.slice(5, 7);
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`;
};
const tooltipStyle = { borderRadius: '12px', border: '1px solid #e3e9f1', boxShadow: '0 8px 24px rgb(4 33 31 / 0.12)', fontSize: 13 };

export function OutsidePowerChart() {
  const [month, setMonth] = useState('');
  const [data, setData] = useState<Data | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let off = false;
    setLoading(true);
    fetch(`/api/outside-power${month ? `?month=${month}` : ''}`)
      .then((r) => r.json())
      .then((d: Data) => { if (!off) setData(d); })
      .catch(() => { if (!off) setData({ month: null, months: [], daily: [], monthly: [], error: 'Không tải được dữ liệu' }); })
      .finally(() => { if (!off) setLoading(false); });
    return () => { off = true; };
  }, [month]);

  const cur = data?.month || '';
  const daily = data?.daily || [];
  const last = daily[daily.length - 1];
  const daysInMonth = cur ? new Date(+cur.slice(0, 4), +cur.slice(5, 7), 0).getDate() : 31;
  // Đủ các ngày trong tháng trên trục (ngày chưa có số liệu để trống) để thấy tháng đang đi tới đâu.
  const series = Array.from({ length: daysInMonth }, (_, i) => {
    const d = daily.find((x) => x.day === i + 1);
    return { day: i + 1, cum: d ? d.cum : null, kwh: d ? d.kwh : null };
  });
  const prev = data?.monthly.find((m) => m.month === prevOf(cur));
  const bill = data?.monthly.find((m) => m.month === cur);

  const tiles = [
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
          <h3 className="text-xl font-black text-slate-900 tracking-tighter leading-none">Tự dùng 35kV (mua ngoài)</h3>
          <p className="text-sm text-slate-500 font-medium mt-1">Trạm tự dùng Ialy MR (F4) · Đơn vị: kWh · lũy kế về 0 đầu mỗi tháng</p>
        </div>
        <div className="flex items-center gap-2">
          <label htmlFor="outside-month" className="text-xs font-bold text-slate-400">Chọn tháng:</label>
          <select id="outside-month" value={cur} onChange={(e) => setMonth(e.target.value)} disabled={!data?.months.length}
            className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-1.5 text-sm font-bold text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500/20 cursor-pointer">
            {(data?.months || []).slice().reverse().map((m) => <option key={m} value={m}>Tháng {label(m)}</option>)}
          </select>
        </div>
      </div>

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

          <p className="text-sm font-bold text-slate-700 mb-2">Lũy kế trong tháng {cur ? label(cur) : ''}</p>
          <div className={`h-[280px] w-full transition-opacity ${loading ? 'opacity-50' : ''}`}>
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={series} margin={{ top: 16, right: 16, bottom: 0, left: 0 }}>
                <defs>
                  <linearGradient id="outsideFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={C_MAIN} stopOpacity={0.28} />
                    <stop offset="100%" stopColor={C_MAIN} stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e3e9f1" />
                <XAxis dataKey="day" tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: '#586476' }} interval="preserveStartEnd" />
                <YAxis tickLine={false} axisLine={false} width={48} tick={{ fontSize: 11, fill: '#586476' }}
                  domain={[0, 'auto']} tickFormatter={(v) => fmt(v)} />
                <Tooltip contentStyle={tooltipStyle} labelFormatter={(d) => `Ngày ${d}/${+cur.slice(5, 7)}`}
                  formatter={(v, _n, p) => [`${fmt(Number(v))} kWh (trong ngày: ${fmt(Number((p.payload as { kwh: number }).kwh || 0))})`, 'Lũy kế']} />
                {prev && (
                  <ReferenceLine y={prev.kwh} ifOverflow="extendDomain" stroke={C_PREV} strokeDasharray="6 4" strokeWidth={2}
                    label={{ value: `Tháng ${label(prev.month)}: ${fmt(prev.kwh)}`, position: 'insideTopLeft', fill: '#b45309', fontSize: 11, fontWeight: 700 }} />
                )}
                <Area type="stepAfter" dataKey="cum" stroke={C_MAIN} strokeWidth={2} fill="url(#outsideFill)" connectNulls={false}
                  dot={false} activeDot={{ r: 5 }} isAnimationActive animationDuration={900} />
              </AreaChart>
            </ResponsiveContainer>
          </div>

          <p className="text-sm font-bold text-slate-700 mt-6 mb-2">Điện mua ngoài theo hoá đơn từng tháng</p>
          <div className="h-[220px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data?.monthly || []} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e3e9f1" />
                <XAxis dataKey="month" tickFormatter={short} tickLine={false} axisLine={false} interval={0} tick={{ fontSize: 10, fill: '#586476' }} />
                <YAxis tickLine={false} axisLine={false} width={48} tick={{ fontSize: 11, fill: '#586476' }} tickFormatter={(v) => fmt(v)} />
                <Tooltip contentStyle={tooltipStyle} cursor={{ fill: '#f3f6fa' }} labelFormatter={(m) => `Tháng ${label(String(m))}`}
                  formatter={(v, _n, p) => [`${fmt(Number(v))} kWh · ${fmt((p.payload as Month).cost)} đ`, 'Hoá đơn']} />
                <Bar dataKey="kwh" radius={[4, 4, 0, 0]} maxBarSize={36} animationDuration={800}>
                  {(data?.monthly || []).map((m) => <Cell key={m.month} fill={m.month === prev?.month ? C_PREV : C_MAIN} />)}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
          {!bill && cur && <p className="text-xs text-slate-500 mt-2">Tháng {label(cur)} chưa có hoá đơn; cột cam là tháng trước (vạch so sánh ở biểu đồ trên).</p>}
        </>
      )}
    </motion.div>
  );
}
