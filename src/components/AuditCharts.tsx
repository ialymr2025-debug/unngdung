// Báo cáo hậu kiểm P-LCT: tự vẽ theo tháng chọn (số liệu tính ở /api/audit-data),
// không nhúng biểu đồ xuất bản của Google Sheets vì biểu đồ đó chỉ hiện tháng đang chọn trong sheet.
import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { FileSpreadsheet, AlertTriangle } from 'lucide-react';
import {
  PieChart, Pie, Cell, ResponsiveContainer, Tooltip,
  BarChart, Bar, XAxis, YAxis, CartesianGrid,
} from 'recharts';

type Stat = { total: number; notDone: number; pass: number; fail: number };
type Violation = { name: string; pct: number; lct: number };
interface AuditResponse {
  auditStats: { pct: Stat; lct: Stat; plct: Stat };
  violations: Violation[];
  meta: { month: number; year: number; sheetYear: number; months: number[] };
  error?: string;
}

const PASS_COLOR = '#1566b8'; // brand-500
const FAIL_COLOR = '#f59102'; // accent-500
const PCT_COLOR = '#1566b8';
const LCT_COLOR = '#f59102';

const fmtPct = (n: number) => n.toLocaleString('vi-VN', { maximumFractionDigits: 1 });

export function AuditCharts() {
  const [data, setData] = useState<AuditResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [month, setMonth] = useState<number | null>(null);
  const [year, setYear] = useState<number | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    const query = month && year ? `?month=${month}&year=${year}` : '';
    fetch(`/api/audit-data${query}`)
      .then((res) => res.json())
      .then((d: AuditResponse) => {
        if (cancelled) return;
        if (d.error) { setError(d.error); return; }
        setError(null);
        setData(d);
        if (!month) { setMonth(d.meta.month); setYear(d.meta.year); }
      })
      .catch(() => { if (!cancelled) setError('Không thể kết nối đến máy chủ'); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [month, year]);

  if (loading && !data && !error) {
    return (
      <div className="h-64 flex items-center justify-center bg-slate-50 rounded-3xl border-2 border-dashed border-slate-200">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-brand-600" />
      </div>
    );
  }

  if (error && !data) {
    return (
      <div className="p-6 bg-rose-50 border border-rose-100 rounded-3xl text-center">
        <AlertTriangle className="w-8 h-8 text-rose-500 mx-auto mb-2" />
        <p className="text-xs font-bold text-rose-600">{error}</p>
      </div>
    );
  }
  if (!data) return null;

  const { auditStats, violations, meta } = data;
  const noData = !meta.months.includes(meta.month) || meta.year !== meta.sheetYear;

  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
      <div className="flex flex-col @2xl:flex-row @2xl:items-center justify-between gap-4">
        <div className="flex items-center gap-2">
          <div className="p-2 bg-emerald-50 rounded-xl">
            <FileSpreadsheet className="w-5 h-5 text-emerald-600" />
          </div>
          <h3 className="text-base font-black tracking-tighter text-slate-900">Báo cáo hậu kiểm P-LCT</h3>
          {loading && <div className="w-4 h-4 border-2 border-brand-600 border-t-transparent rounded-full animate-spin ml-2" />}
        </div>

        <div className="flex items-center bg-slate-100 p-1 rounded-2xl border border-slate-200 shadow-sm self-start">
          <div className="bg-white px-4 py-2 flex items-center gap-2 rounded-xl shadow-sm">
            <span className="text-[13px] font-black text-slate-400 tracking-tighter">Thời gian:</span>
            <select
              value={month ?? ''}
              onChange={(e) => setMonth(parseInt(e.target.value))}
              className="bg-transparent text-xs font-black text-slate-800 focus:outline-none cursor-pointer"
              aria-label="Chọn tháng"
            >
              {Array.from({ length: 12 }, (_, i) => (
                <option key={i + 1} value={i + 1}>Tháng {i + 1}</option>
              ))}
            </select>
            <div className="w-px h-3 bg-slate-200 mx-1" />
            <select
              value={year ?? ''}
              onChange={(e) => setYear(parseInt(e.target.value))}
              className="bg-transparent text-xs font-black text-slate-800 focus:outline-none cursor-pointer"
              aria-label="Chọn năm"
            >
              <option value={meta.sheetYear}>{meta.sheetYear}</option>
            </select>
          </div>
        </div>
      </div>

      {noData ? (
        <div className="p-8 bg-slate-50 border border-dashed border-slate-200 rounded-3xl text-center text-sm text-slate-500">
          Chưa có số liệu hậu kiểm tháng {meta.month}/{meta.year}.
        </div>
      ) : (
        <div className="grid grid-cols-1 @4xl:grid-cols-2 gap-6">
          <RatioCard title="Tỉ lệ P-LCT không phù hợp" stat={auditStats.plct} />
          <RatioCard title="Tỉ lệ PCT không phù hợp" stat={auditStats.pct} />
          <RatioCard title="Tỉ lệ LCT không phù hợp" stat={auditStats.lct} />
          <ViolationCard month={meta.month} violations={violations} />
        </div>
      )}
    </motion.div>
  );
}

function CardShell({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col bg-white rounded-[2rem] border border-slate-100 shadow-xl overflow-hidden">
      <div className="px-6 py-4 border-b border-slate-50">
        <h4 className="text-[13px] font-black text-slate-700">{title}</h4>
      </div>
      <div className="flex-1 p-5">{children}</div>
    </div>
  );
}

// Tròn Đạt / Không phù hợp như biểu đồ trong sheet (không tính phiếu không thực hiện).
function RatioCard({ title, stat }: { title: string; stat: Stat }) {
  const checked = stat.pass + stat.fail;
  const passRate = checked ? (stat.pass / checked) * 100 : 0;
  const failRate = checked ? 100 - passRate : 0;
  const pie = [
    { name: 'Đạt', value: stat.pass, color: PASS_COLOR },
    { name: 'Không phù hợp', value: stat.fail, color: FAIL_COLOR },
  ];

  return (
    <CardShell title={title}>
      <div className="flex items-center gap-5">
        <div className="relative w-36 h-36 shrink-0">
          {checked > 0 ? (
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={pie} dataKey="value" innerRadius="68%" outerRadius="100%" startAngle={90} endAngle={-270} stroke="#fff" strokeWidth={2} isAnimationActive={false}>
                  {pie.map((p) => <Cell key={p.name} fill={p.color} />)}
                </Pie>
                <Tooltip formatter={(v: number, n: string) => [`${v} phiếu`, n]} />
              </PieChart>
            </ResponsiveContainer>
          ) : (
            <div className="w-full h-full rounded-full border-[14px] border-slate-100" />
          )}
          <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
            <span className="text-xl font-black text-slate-900 leading-none">{fmtPct(passRate)}%</span>
            <span className="text-[11px] text-slate-500 mt-1">Đạt</span>
          </div>
        </div>

        <div className="flex-1 min-w-0 space-y-2 text-[13px]">
          <Legend color={FAIL_COLOR} label="Không phù hợp" value={`${stat.fail} (${fmtPct(failRate)}%)`} strong />
          <Legend color={PASS_COLOR} label="Đạt" value={String(stat.pass)} />
          <div className="pt-2 mt-2 border-t border-slate-100 space-y-1 text-slate-500">
            <div className="flex justify-between gap-2"><span>Đã cấp số</span><span className="font-bold text-slate-700">{stat.total}</span></div>
            <div className="flex justify-between gap-2"><span>Không thực hiện</span><span className="font-bold text-slate-700">{stat.notDone}</span></div>
          </div>
        </div>
      </div>
    </CardShell>
  );
}

function Legend({ color, label, value, strong }: { color: string; label: string; value: string; strong?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <span className="flex items-center gap-2 text-slate-600 min-w-0">
        <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: color }} />
        <span className="truncate">{label}</span>
      </span>
      <span className={strong ? 'font-black text-slate-900' : 'font-bold text-slate-700'}>{value}</span>
    </div>
  );
}

// Số lần vi phạm PCT, LCT của từng người (Bảng 3 trong sheet).
// Mặc định thu gọn (chỉ hiện số người vi phạm); bấm "Xem chi tiết" mới hiện tên và biểu đồ.
function ViolationCard({ month, violations }: { month: number; violations: Violation[] }) {
  const [open, setOpen] = useState(false);
  const total = violations.reduce((a, v) => a + (v.pct || 0) + (v.lct || 0), 0);
  return (
    <CardShell title={`Thống kê vi phạm PCT & LCT — tháng ${month}`}>
      {violations.length === 0 ? (
        <div className="h-36 flex items-center justify-center text-sm text-slate-500">Nội bộ đơn vị không có cá nhân vi phạm.</div>
      ) : !open ? (
        <div className="h-36 flex flex-col items-center justify-center gap-3 text-center">
          <p className="text-sm text-slate-600"><b className="text-slate-900">{violations.length}</b> cá nhân · <b className="text-slate-900">{total}</b> lượt vi phạm</p>
          <button type="button" onClick={() => setOpen(true)} aria-expanded={false}
            className="px-4 py-2 rounded-lg border border-slate-200 bg-slate-50 text-sm font-bold text-blue-700 hover:bg-blue-50 transition-colors">
            Xem chi tiết
          </button>
        </div>
      ) : (
        <>
          <div className="flex items-center gap-4 text-[12px] text-slate-600 mb-2">
            <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm" style={{ background: PCT_COLOR }} />Phiếu công tác</span>
            <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm" style={{ background: LCT_COLOR }} />Lệnh công tác</span>
          </div>
          <div style={{ height: Math.max(120, violations.length * 36 + 30) }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={violations} layout="vertical" margin={{ top: 0, right: 16, bottom: 0, left: 0 }} barCategoryGap={8} maxBarSize={22}>
                <CartesianGrid horizontal={false} stroke="#e3e9f1" />
                <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11, fill: '#7a8696' }} axisLine={false} tickLine={false} />
                <YAxis type="category" dataKey="name" width={140} interval={0} tick={{ fontSize: 12, fill: '#222c3a' }} axisLine={false} tickLine={false} />
                <Tooltip cursor={{ fill: '#f3f6fa' }} formatter={(v: number, n: string) => [v, n === 'pct' ? 'Phiếu công tác' : 'Lệnh công tác']} />
                <Bar dataKey="pct" stackId="v" fill={PCT_COLOR} isAnimationActive={false} />
                <Bar dataKey="lct" stackId="v" fill={LCT_COLOR} radius={[0, 4, 4, 0]} isAnimationActive={false} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="text-right mt-1">
            <button type="button" onClick={() => setOpen(false)} aria-expanded className="text-xs font-bold text-blue-700 hover:underline">Thu gọn</button>
          </div>
        </>
      )}
    </CardShell>
  );
}
