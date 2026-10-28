// Tự dùng 35kV mua ngoài (trạm F4 Ialy MR) — đọc /api/outside-power (file "Tự dùng mua ngoài.xlsx" trên OneDrive EVN).
// Cột điện theo hoá đơn từng tháng; tháng đang chạy (chưa có hoá đơn) là cột lũy kế mới nhất (số đọc công tơ về 0 đầu tháng).
import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell,
} from 'recharts';

type Day = { date: string; day: number; kwh: number; cum: number; bt: number; cd: number; td: number };
type Month = { month: string; kwh: number; cost: number };
type Bar = Month & { running: boolean; upTo?: string };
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
      // Lỗi (401/502…) trả về { error } không có mảng — chuẩn hoá để không làm sập cả trang.
      .then((d: Partial<Data>) => { if (!off) setData({ month: d.month ?? null, months: d.months || [], daily: d.daily || [], monthly: d.monthly || [], error: d.error }); })
      .catch(() => { if (!off) setData({ month: null, months: [], daily: [], monthly: [], error: 'Không tải được dữ liệu' }); })
      .finally(() => { if (!off) setLoading(false); });
    return () => { off = true; };
  }, [month]);

  const cur = data?.month || '';
  const daily = data?.daily || [];
  const last = daily[daily.length - 1];
  const prev = data?.monthly.find((m) => m.month === prevOf(cur));
  const bill = data?.monthly.find((m) => m.month === cur);
  // Các tháng đã có hoá đơn + tháng đang chọn (chưa có hoá đơn) lấy lũy kế mới nhất.
  const bars: Bar[] = (data?.monthly || []).map((m) => ({ ...m, running: false }));
  if (cur && !bill && last) bars.push({ month: cur, kwh: last.cum, cost: 0, running: true, upTo: `${last.day}/${+cur.slice(5, 7)}` });
  while (bars.length > 13) bars.shift();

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
          <h3 className="text-xl font-black text-slate-900 tracking-tighter leading-none">Tự dùng 35kV</h3>
          <p className="text-sm text-slate-500 font-medium mt-1">Đơn vị: kWh</p>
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

          <p className="text-sm font-bold text-slate-700 mb-2">Điện mua ngoài theo tháng</p>
          <div className="h-[220px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={bars} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e3e9f1" />
                <XAxis dataKey="month" tickFormatter={short} tickLine={false} axisLine={false} interval={0} tick={{ fontSize: 10, fill: '#586476' }} />
                <YAxis tickLine={false} axisLine={false} width={48} tick={{ fontSize: 11, fill: '#586476' }} tickFormatter={(v) => fmt(v)} />
                <Tooltip contentStyle={tooltipStyle} cursor={{ fill: '#f3f6fa' }} labelFormatter={(m) => `Tháng ${label(String(m))}`}
                  formatter={(v, _n, p) => { const b = p.payload as Bar; return b.running ? [`${fmt(Number(v))} kWh (đến ngày ${b.upTo})`, 'Lũy kế tháng'] : [`${fmt(Number(v))} kWh · ${fmt(b.cost)} đ`, 'Hoá đơn']; }} />
                <Bar dataKey="kwh" radius={[4, 4, 0, 0]} maxBarSize={36} animationDuration={800}>
                  {bars.map((m) => <Cell key={m.month} fill={m.running ? C_PREV : C_MAIN} />)}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
          <p className="text-xs text-slate-500 mt-2">Cột xanh: điện theo hoá đơn. Cột cam: lũy kế tháng đang chạy (chưa có hoá đơn).</p>
        </>
      )}
    </motion.div>
  );
}
