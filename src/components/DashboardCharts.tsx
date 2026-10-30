import {
  XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  BarChart, Bar, Cell, PieChart, Pie, LabelList
} from 'recharts';
import { motion } from 'motion/react';
import { useState, useEffect, useRef } from 'react';
import React from 'react';
import * as XLSX from 'xlsx';
import { 
  Activity, Database, FileUp, RefreshCw, 
  Settings, Lock
} from 'lucide-react';
import { SelfUseChart } from './SelfUseChart';
import { OutsidePowerChart } from './OutsidePowerChart';
import { fetchProductionData, IalyProductionData } from '../services/productionService';

/** Ngày cuối của kỳ (yyyy-mm hoặc yyyy), không vượt quá hôm qua — dùng làm mốc lũy kế khi chọn tháng/năm. */
const endOfPeriod = (period: string) => {
  const y = +period.slice(0, 4);
  const m = period.length > 4 ? +period.slice(5, 7) : 12;
  const last = new Date(y, m, 0);
  const end = `${y}-${String(m).padStart(2, '0')}-${String(last.getDate()).padStart(2, '0')}`;
  const yest = getYesterdayStr();
  return end < yest ? end : yest;
};

const getYesterdayStr = () => {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const DEFAULT_YEARLY_DATA = [
  { name: 'Đã thực hiện', value: 25.2, color: '#131a26' },
  { name: 'Chưa thực hiện', value: 74.8, color: '#1566b8' },
];

// Tổng chỉ tiêu sản lượng năm của 2 nhà máy Ialy + Ialy mở rộng (MWh)
const TOTAL_PLAN_2_PLANTS = 3367000;

interface DashboardChartsProps {
  idPrefix?: string;
}

export function DashboardCharts({ idPrefix = '' }: DashboardChartsProps) {
  const [yearlyData, setYearlyData] = useState(DEFAULT_YEARLY_DATA);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [liveData, setLiveData] = useState<IalyProductionData | null>(null);
  const [monthlyData, setMonthlyData] = useState<{ month: number; value: number }[]>([]);
  const [monthlyMRData, setMonthlyMRData] = useState<{ month: number; value: number }[]>([]);
  const [dailyMachineData, setDailyMachineData] = useState<{ name: string; value: number }[]>([]);
  const [machinePeriod, setMachinePeriod] = useState<'day' | 'month' | 'year'>('day');
  const [yearlyDataMR, setYearlyDataMR] = useState(DEFAULT_YEARLY_DATA);
  const [plantProductionLive, setPlantProductionLive] = useState<any[]>([]);
  const [selectedDate, setSelectedDate] = useState<string>(getYesterdayStr);
  const [statusMessage, setStatusMessage] = useState<string>('');
  const [dataSource, setDataSource] = useState<'sync' | 'local' | null>(null);
  const [showTechnicalDetails, setShowTechnicalDetails] = useState(false);

  const processExcelData = (data: Uint8Array) => {
    try {
      const workbook = XLSX.read(data, { type: 'array' });
      const sheetName = 'SLSANXUAT';
      const worksheet = workbook.Sheets[sheetName];
      
      if (!worksheet) {
        throw new Error(`Không tìm thấy sheet "${sheetName}". Hãy đảm bảo file có đúng tên sheet.`);
      }

      let actualSum = 0;
      const ref = worksheet['!ref'] || 'A1:ZZ100';
      const range = XLSX.utils.decode_range(ref);
      
      // Hàng 8 (index 7), bắt đầu từ cột AE (index 30)
      const rowIdx = 7; 
      for (let colIdx = 30; colIdx <= range.e.c; colIdx++) {
        const cellAddress = XLSX.utils.encode_cell({ r: rowIdx, c: colIdx });
        const cell = worksheet[cellAddress];
        if (cell && cell.v !== undefined && typeof cell.v === 'number') {
          actualSum += cell.v;
        }
      }

      const PLAN_TOTAL = 2244667;
      const dummyData: IalyProductionData = {
        plan: PLAN_TOTAL,
        actual: actualSum,
        completedPercent: parseFloat(((actualSum / PLAN_TOTAL) * 100).toFixed(2)),
        remainingPercent: parseFloat((100 - (actualSum / PLAN_TOTAL) * 100).toFixed(2)),
        monthly: [],
        monthlyMR: [],
        dailyMachines: [],
        ialyMR: { plan: 143000, actual: 0, completedPercent: 0, remainingPercent: 100 },
        plantMonthly: []
      };
      setLiveData(dummyData);
      setError(null);
    } catch (err: any) {
      console.error("Local file process error:", err);
      setError(err.message || "Lỗi xử lý file Excel.");
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsLoading(true);
    setStatusMessage('Đang đọc file cục bộ...');
    
    const reader = new FileReader();
    reader.onload = (evt) => {
      const bstr = evt.target?.result;
      if (bstr) {
        processExcelData(new Uint8Array(bstr as ArrayBuffer));
        setDataSource('local');
        setIsLoading(false);
        setStatusMessage('');
      }
    };
    reader.onerror = () => {
      setError("Không thể đọc file từ máy tính.");
      setIsLoading(false);
    };
    reader.readAsArrayBuffer(file);
  };

  const loadData = async (dateParam?: string) => {
    setIsLoading(true);
    setError(null);
    setStatusMessage('Connecting to Google Sheets...');
    try {
      setStatusMessage('Fetching production data...');
      const data = await fetchProductionData(dateParam || selectedDate);
      setStatusMessage('Processing sheet data...');
      setLiveData(data);
      setMonthlyData(data.monthly || []);
      setMonthlyMRData(data.monthlyMR || []);
      setDailyMachineData(data.dailyMachines || []);
      setPlantProductionLive(data.plantMonthly || []);
      setYearlyData([
        { name: 'Đã thực hiện', value: data.completedPercent, color: '#131a26' },
        { name: 'Chưa thực hiện', value: data.remainingPercent, color: '#1566b8' },
      ]);
      if (data.ialyMR) {
        setYearlyDataMR([
          { name: 'Đã thực hiện', value: data.ialyMR.completedPercent, color: '#131a26' },
          { name: 'Chưa thực hiện', value: data.ialyMR.remainingPercent, color: '#1566b8' },
        ]);
      }
    } catch (err) {
      let msg = err instanceof Error ? err.message : 'Lỗi kết nối';
      const lowerMsg = (msg || '').toLowerCase();
      if (lowerMsg.includes('terminated') || lowerMsg.includes('fetch')) {
        msg = "Kết nối bị ngắt quãng (Terminated). Hệ thống Google hoặc máy chủ đang quá tải. Hãy thử F5.";
      }
      setError(msg);
      console.error('Failed to load live data', err);
    } finally {
      setIsLoading(false);
    }
  };

  const refreshAll = () => {
    const yesterday = getYesterdayStr();
    setSelectedDate(yesterday);
    loadData(yesterday);
  };

  useEffect(() => {
    loadData(selectedDate);

    // Listen for OAuth success or manual data trigger
    const handleUpdate = () => {
      console.log('DashboardCharts: Refreshing data due to source update...');
      refreshAll();
    };
    window.addEventListener('onedrive-data-updated', handleUpdate);
    return () => window.removeEventListener('onedrive-data-updated', handleUpdate);
  }, []);

  return (
    <div className="grid grid-cols-1 @4xl:grid-cols-2 gap-6 mt-6">
      {/* Bộ gradient dùng chung cho mọi biểu đồ (SVG defs toàn cục, tham chiếu qua url(#id)) */}
      <svg width="0" height="0" className="absolute" aria-hidden="true">
        <defs>
          <linearGradient id="gTeal" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#1ba3e0" />
            <stop offset="100%" stopColor="#0b4f9c" />
          </linearGradient>
          <linearGradient id="gTealSoft" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#8fcdf0" />
            <stop offset="100%" stopColor="#2f86cf" />
          </linearGradient>
          <linearGradient id="gAmber" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#ffbe55" />
            <stop offset="100%" stopColor="#d97400" />
          </linearGradient>
          <linearGradient id="gInk" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#3a4658" />
            <stop offset="100%" stopColor="#0a0f18" />
          </linearGradient>
          <linearGradient id="gMuted" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#dfe4e3" />
            <stop offset="100%" stopColor="#b3bcbb" />
          </linearGradient>
          {/* Dải màu 6 tổ máy — teal → xanh sâu → amber, hài hoà trong hệ thương hiệu */}
          {[
            ['#1ba3e0', '#1566b8'],
            ['#1d8fd6', '#0b5aa8'],
            ['#6aa9e0', '#2f86cf'],
            ['#ffbe55', '#e07d00'],
            ['#3fa9e6', '#0b4f9c'],
            ['#0b4f9c', '#062f63'],
          ].map(([a, b], i) => (
            <linearGradient key={i} id={`gM${i}`} x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor={a} />
              <stop offset="100%" stopColor={b} />
            </linearGradient>
          ))}
        </defs>
      </svg>

      {/* Tổng sản lượng năm 2 nhà máy (Ialy + Ialy mở rộng) so với tổng chỉ tiêu */}
      {(() => {
        const a1 = liveData?.actual || 0;
        const a2 = liveData?.ialyMR?.actual || 0;
        const total = a1 + a2;
        const pct = TOTAL_PLAN_2_PLANTS > 0 ? (total / TOTAL_PLAN_2_PLANTS) * 100 : 0;
        const remain = Math.max(0, TOTAL_PLAN_2_PLANTS - total);
        const fmt = (v: number) => v.toLocaleString('vi-VN', { maximumFractionDigits: 1 });
        const pieData = [
          { name: 'Ialy', value: a1, fill: 'url(#gTeal)' },
          { name: 'Ialy MR', value: a2, fill: 'url(#gAmber)' },
          { name: 'Chưa thực hiện', value: remain, fill: 'url(#gMuted)' },
        ];
        return (
          <motion.div
            id={`${idPrefix}chart-pie-total`}
            initial={{ opacity: 0, y: 26, scale: 0.985 }}
            whileInView={{ opacity: 1, y: 0, scale: 1 }}
            viewport={{ once: true, margin: '0px 0px -60px 0px' }}
            transition={{ duration: 0.52, ease: [0.16, 1, 0.3, 1] }}
            className="p-6 sm:p-8 bg-white rounded-lg border border-ink-200 shadow-sm col-span-1 @4xl:col-span-2 relative overflow-hidden hover-card"
          >
            <div className="flex flex-col @3xl:flex-row @3xl:items-center gap-6 @3xl:gap-8">
              <div className="h-[260px] @3xl:h-[300px] w-full @3xl:w-[300px] shrink-0 relative">
                <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                  <span className="font-display font-extrabold text-[30px] leading-none text-ink-800 tabular-nums">{pct.toLocaleString('vi-VN', { maximumFractionDigits: 2 })}%</span>
                  <span className="text-[12px] font-semibold uppercase tracking-wider text-ink-400 mt-1">Hoàn thành</span>
                </div>
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart id={`${idPrefix}pie-chart-total`}>
                    <Pie data={pieData} cx="50%" cy="50%" innerRadius={82} outerRadius={122} paddingAngle={2} cornerRadius={6} dataKey="value" stroke="none" startAngle={90} endAngle={-270}>
                      {pieData.map((d, i) => <Cell key={`cell-total-${i}`} fill={d.fill} />)}
                    </Pie>
                    <Tooltip formatter={(v) => `${fmt(Number(v))} MWh`} contentStyle={{ borderRadius: '12px', border: '1px solid #e3e9f1', boxShadow: '0 8px 24px rgb(4 33 31 / 0.12)' }} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="flex-1 min-w-0">
                <h3 className="text-xl font-black text-slate-900 tracking-tighter leading-none">Sản lượng năm</h3>
                <p className="text-[13px] font-bold text-slate-400 mt-2">Ialy + Ialy MR · Tổng chỉ tiêu {fmt(TOTAL_PLAN_2_PLANTS)} MWh</p>
                <p className="mt-5 font-display font-extrabold text-[34px] sm:text-[40px] leading-none text-ink-900 tabular-nums">
                  {fmt(total)} <span className="text-[16px] font-semibold text-ink-400">/ {fmt(TOTAL_PLAN_2_PLANTS)} MWh</span>
                </p>
                <div className="mt-4 h-3 w-full rounded-full bg-ink-100 overflow-hidden flex">
                  <div className="h-full bg-gradient-to-r from-[#1ba3e0] to-[#0b4f9c]" style={{ width: `${Math.min(100, (a1 / TOTAL_PLAN_2_PLANTS) * 100)}%` }} />
                  <div className="h-full bg-gradient-to-r from-[#ffbe55] to-[#d97400]" style={{ width: `${Math.min(100, (a2 / TOTAL_PLAN_2_PLANTS) * 100)}%` }} />
                </div>
                <div className="mt-5 grid grid-cols-1 @lg:grid-cols-3 @3xl:grid-cols-1 @5xl:grid-cols-3 gap-3">
                  {[
                    { label: 'Ialy', value: a1, dot: 'bg-[#1566b8]' },
                    { label: 'Ialy MR', value: a2, dot: 'bg-[#e07d00]' },
                    { label: 'Còn lại', value: remain, dot: 'bg-ink-300' },
                  ].map((s) => (
                    <div key={s.label} className="rounded-lg border border-ink-100 bg-ink-50/60 px-4 py-3">
                      <div className="flex items-center gap-2 text-[13px] font-bold text-slate-500">
                        <span className={`w-2.5 h-2.5 rounded-full ${s.dot}`} />{s.label}
                      </div>
                      <p className="mt-1 text-[18px] font-extrabold text-ink-900 tabular-nums">{fmt(s.value)} <span className="text-[12px] font-semibold text-ink-400">MWh</span></p>
                    </div>
                  ))}
                </div>
                {liveData?.dailyPlants && (
                  <div className="mt-3 rounded-lg border border-brand-100 bg-brand-50/50 px-4 py-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-[12px] font-bold uppercase tracking-wider text-brand-700">
                        Sản lượng ngày {liveData.dailyDate || ''}
                      </p>
                      <input
                        type="date"
                        aria-label="Chọn ngày xem sản lượng"
                        value={selectedDate}
                        max={getYesterdayStr()}
                        onChange={(e) => { if (!e.target.value) return; setSelectedDate(e.target.value); loadData(e.target.value); }}
                        className="bg-white border border-brand-200 rounded-md px-2 py-1 text-[13px] font-bold text-slate-700 focus:outline-none focus:ring-2 focus:ring-brand-500/20 cursor-pointer"
                      />
                    </div>
                    <div className="mt-1.5 flex flex-wrap gap-x-6 gap-y-1 text-[14px] text-slate-600">
                      <span><span className="inline-block w-2 h-2 rounded-full bg-[#1566b8] mr-1.5 align-middle" />Ialy <b className="text-ink-900 tabular-nums">{fmt(liveData.dailyPlants.ialy)}</b> MWh</span>
                      <span><span className="inline-block w-2 h-2 rounded-full bg-[#e07d00] mr-1.5 align-middle" />Ialy MR <b className="text-ink-900 tabular-nums">{fmt(liveData.dailyPlants.ialyMR)}</b> MWh</span>
                      <span>Tổng <b className="text-ink-900 tabular-nums">{fmt(liveData.dailyPlants.ialy + liveData.dailyPlants.ialyMR)}</b> MWh</span>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </motion.div>
        );
      })()}

      {error && (
        <div className="col-span-1 @4xl:col-span-2 p-4 rounded-lg border border-rose-200 bg-rose-50 text-[13px] text-rose-700 flex items-center justify-between gap-3">
          <span>Không tải được số liệu sản lượng: {error}</span>
          <button onClick={refreshAll} className="shrink-0 px-3 py-1.5 rounded-md bg-white border border-rose-200 font-bold hover:bg-rose-100">Thử lại</button>
        </div>
      )}

      {/* Sản lượng tháng 2 nhà máy: cột đôi Ialy + Ialy mở rộng */}
      {(() => {
        const data = Array.from({ length: 12 }, (_, i) => ({
          month: i + 1,
          ialy: monthlyData.find((m) => m.month === i + 1)?.value || 0,
          ialyMR: monthlyMRData.find((m) => m.month === i + 1)?.value || 0,
        }));
        const sumIaly = data.reduce((a, d) => a + d.ialy, 0);
        const sumMR = data.reduce((a, d) => a + d.ialyMR, 0);
        const fmt = (v: number) => v.toLocaleString('vi-VN', { maximumFractionDigits: 1 });
        return (
          <motion.div
            id={`${idPrefix}chart-bar-monthly`}
            initial={{ opacity: 0, y: 26, scale: 0.985 }}
            whileInView={{ opacity: 1, y: 0, scale: 1 }}
            viewport={{ once: true, margin: '0px 0px -60px 0px' }}
            transition={{ duration: 0.52, ease: [0.16, 1, 0.3, 1], delay: 0.1 }}
            className="p-6 sm:p-8 bg-white rounded-lg border border-ink-200 shadow-sm flex flex-col col-span-1 @4xl:col-span-2 overflow-hidden hover-card"
          >
            <div className="flex flex-col @xl:flex-row @xl:items-end justify-between gap-3 mb-6">
              <div>
                <h3 className="text-xl font-black text-slate-900 tracking-tighter leading-none">Sản lượng tháng</h3>
                <p className="text-sm text-slate-500 font-medium mt-1">Đơn vị: MWh</p>
              </div>
              <div className="flex items-center gap-4 text-[13px] font-bold text-slate-600">
                <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-sm bg-[#1566b8]" />Ialy</span>
                <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-sm bg-[#e07d00]" />Ialy MR</span>
              </div>
            </div>
            <div className="h-[350px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data} id={`${idPrefix}bar-chart-monthly-2plants`} barGap={1} barCategoryGap="14%">
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e3e9f1" />
                  <XAxis dataKey="month" axisLine={false} tickLine={false} interval={0} tick={{ fontSize: 10, fontWeight: 700, fill: '#586476' }} tickFormatter={(v) => `T${v}`} />
                  <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 11, fontWeight: 500, fill: '#586476' }} tickFormatter={(v) => Number(v).toLocaleString('vi-VN')} width={70} />
                  <Tooltip
                    cursor={{ fill: '#f3f6fa' }}
                    labelFormatter={(v) => `Tháng ${v}`}
                    formatter={(v: number, name: string) => [`${fmt(Number(v))} MWh`, name]}
                    contentStyle={{ borderRadius: '12px', border: '1px solid #e3e9f1', boxShadow: '0 8px 24px rgb(4 33 31 / 0.12)' }}
                  />
                  <Bar dataKey="ialy" name="Ialy" fill="url(#gTeal)" radius={[6, 6, 0, 0]} maxBarSize={28} />
                  <Bar dataKey="ialyMR" name="Ialy MR" fill="url(#gAmber)" radius={[6, 6, 0, 0]} maxBarSize={28} />
                </BarChart>
              </ResponsiveContainer>
            </div>
            <div className="mt-6 pt-5 border-t border-slate-100 grid grid-cols-1 @xl:grid-cols-3 gap-2 text-center text-[13px] font-bold text-slate-600">
              <p>Ialy: <span className="text-ink-900 font-black">{fmt(sumIaly)}</span> MWh</p>
              <p>Ialy MR: <span className="text-ink-900 font-black">{fmt(sumMR)}</span> MWh</p>
              <p>Tổng: <span className="text-ink-900 font-black">{fmt(sumIaly + sumMR)}</span> MWh</p>
            </div>
          </motion.div>
        );
      })()}

      {/* Daily Machine Production Bar Chart */}
      <motion.div 
        id={`${idPrefix}chart-bar-daily-machines`}
        initial={{ opacity: 0, y: 26, scale: 0.985 }}
        whileInView={{ opacity: 1, y: 0, scale: 1 }}
        viewport={{ once: true, margin: '0px 0px -60px 0px' }}
        transition={{ duration: 0.52, ease: [0.16, 1, 0.3, 1], delay: 0.2 }}
        className="p-4 sm:p-8 bg-white rounded-lg border border-ink-200 shadow-sm flex flex-col items-center col-span-1 @4xl:col-span-2 overflow-hidden hover-card"
      >
        <div className="w-full flex justify-between items-start mb-8 flex-wrap gap-4">
          <div className="flex flex-col">
            <h3 className="text-xl font-black text-slate-900 tracking-tighter  leading-none">Thời gian vận hành các tổ máy ở các chế độ</h3>
            <p className="text-sm text-slate-500 font-medium">Thời gian vận hành (h) · sản lượng (MWh)</p>
            <p className="text-sm text-slate-500 font-medium mt-1">
              {!liveData?.dailyDate ? 'Dữ liệu ngày hôm qua'
                : machinePeriod === 'day' ? `Dữ liệu ngày ${liveData.dailyDate}`
                : machinePeriod === 'month' ? `Tháng ${liveData.dailyDate.split('/').slice(1).join('/')} (lũy kế đến ngày ${liveData.dailyDate})`
                : `Năm ${liveData.dailyDate.split('/')[2]} (lũy kế đến ngày ${liveData.dailyDate})`}
            </p>
          </div>
          <div className="flex items-center gap-3 flex-wrap">
            <div className="flex rounded-lg border border-slate-200 bg-slate-50 p-0.5" role="group" aria-label="Kỳ số liệu">
              {([['day', 'Ngày'], ['month', 'Tháng'], ['year', 'Năm']] as const).map(([k, label]) => (
                <button key={k} type="button" onClick={() => setMachinePeriod(k)} aria-pressed={machinePeriod === k}
                  className={`px-3 py-1 text-sm font-bold rounded-md transition-colors ${machinePeriod === k ? 'bg-white text-blue-700 shadow-sm' : 'text-slate-500 hover:text-slate-800'}`}>
                  {label}
                </button>
              ))}
            </div>
          <div className="flex items-center gap-2">
            <label htmlFor="machine-date-picker" className="text-xs font-bold text-slate-400  ">
              {machinePeriod === 'day' ? 'Chọn ngày:' : machinePeriod === 'month' ? 'Chọn tháng:' : 'Chọn năm:'}
            </label>
            {machinePeriod === 'month' && (
              <input type="month" id="machine-date-picker" value={selectedDate.slice(0, 7)} max={getYesterdayStr().slice(0, 7)}
                onChange={(e) => { if (!e.target.value) return; const d = endOfPeriod(e.target.value); setSelectedDate(d); loadData(d); }}
                className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-1.5 text-sm font-bold text-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 cursor-pointer" />
            )}
            {machinePeriod === 'year' && (
              <select id="machine-date-picker" value={selectedDate.slice(0, 4)}
                onChange={(e) => { const d = endOfPeriod(e.target.value); setSelectedDate(d); loadData(d); }}
                className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-1.5 text-sm font-bold text-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 cursor-pointer">
                {Array.from({ length: 4 }, (_, i) => +getYesterdayStr().slice(0, 4) - i).map((y) => <option key={y} value={y}>{y}</option>)}
              </select>
            )}
            {machinePeriod === 'day' && <input 
              type="date" 
              id="machine-date-picker"
              value={selectedDate}
              onChange={(e) => {
                const newDate = e.target.value;
                setSelectedDate(newDate);
                loadData(newDate);
              }}
              className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-1.5 text-sm font-bold text-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition-all cursor-pointer"
            />}
          </div>
          </div>
        </div>
        <MachineHoursChart machinePeriod={machinePeriod} selectedDate={selectedDate} idPrefix={idPrefix}
          src={((machinePeriod === 'month' ? liveData?.monthMachines : machinePeriod === 'year' ? liveData?.yearMachines : null) || dailyMachineData) as MachineRow[]} />
      </motion.div>

      {/* Điện tự dùng (OneDrive EVN: Sản lượng.xlsx, cột H/L) — ngay dưới biểu đồ sản lượng từng tổ máy */}
      <SelfUseChart idPrefix={idPrefix} />

      {/* Tự dùng 35kV mua ngoài (OneDrive EVN: Tự dùng mua ngoài.xlsx) — cuối tab */}
      <OutsidePowerChart />

    </div>
  );
}

const fmtH = (v: number) => v.toLocaleString('vi-VN', { maximumFractionDigits: 2 });

/** Thanh thời gian vận hành từng tổ máy. Khung hẹp (điện thoại): tổng giờ vận hành ghi dưới tên tổ máy thay vì trục phải. */
function MachineHoursChart({ src, machinePeriod, selectedDate, idPrefix }: { src: MachineRow[]; machinePeriod: 'day' | 'month' | 'year'; selectedDate: string; idPrefix: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(800);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(Math.round(e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const narrow = w < 560;
  // Mỗi thanh = tổng số giờ của kỳ (ngày 24 h; tháng/năm = số ngày lũy kế × 24 h),
  // chia theo tỷ lệ thời gian: phát · vận hành bù · dừng. Sản lượng ghi dưới tên tổ máy.
  const [yy, mm, dd] = selectedDate.split('-').map(Number);
  const dayOfYear = Math.round((Date.UTC(yy, mm - 1, dd) - Date.UTC(yy, 0, 1)) / 86400000) + 1;
  const period = (machinePeriod === 'day' ? 1 : machinePeriod === 'month' ? dd : dayOfYear) * 24;
  const rows = src.map((m) => {
    const gen = m.genHours || 0, sync = m.syncHours || 0;
    const stop = Math.max(0, period - gen - sync);
    return { ...m, gen, sync, stop, run: gen + sync, period };
  });
  const hasHours = rows.some((r) => r.run > 0);
  return (
    <div className="w-full" ref={ref}>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs font-bold text-slate-600 mb-2">
        <span className="flex items-center gap-1.5"><i className="w-3 h-3 rounded-sm" style={{ background: C_GEN }} />Giờ phát</span>
        <span className="flex items-center gap-1.5"><i className="w-3 h-3 rounded-sm" style={{ background: C_SYNC }} />Giờ vận hành bù</span>
        <span className="flex items-center gap-1.5"><i className="w-3 h-3 rounded-sm" style={{ background: C_STOP }} />Dừng dự phòng</span>
        <span className="text-slate-400 font-medium">Tổng kỳ: {fmtH(period)} h</span>
      </div>
      {!hasHours && <p className="text-xs text-slate-500 mb-2">Chưa có số giờ vận hành cho kỳ này.</p>}
      <div className="w-full" style={{ height: narrow ? 460 : 400 }}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={rows} layout="vertical" id={`${idPrefix}bar-chart-daily`} margin={{ top: 5, right: 8, bottom: 5, left: 0 }} barCategoryGap="28%">
            <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#e3e9f1" />
            <XAxis type="number" domain={[0, period]} allowDataOverflow ticks={[0, 1, 2, 3, 4].map((k) => Math.round((period * k) / 4))} axisLine={false} tickLine={false} tick={{ fontSize: 11, fontWeight: 500, fill: '#586476' }} tickFormatter={(v) => `${fmtH(Number(v))} h`} />
            <YAxis yAxisId="l" dataKey="name" type="category" axisLine={false} tickLine={false} width={narrow ? 78 : 92} tick={<MachineTick rows={rows} withRun={narrow} />} />
            {/* Tổng thời gian vận hành: trục phải riêng nên luôn hiện, kể cả khi thanh đầy 24 h */}
            {!narrow && <YAxis yAxisId="r" orientation="right" dataKey="name" type="category" axisLine={false} tickLine={false} width={118} tick={<RunTick rows={rows} />} />}
            <Tooltip cursor={{ fill: '#f3f6fa' }} content={<MachineTooltip />} />
            <Bar yAxisId="l" dataKey="gen" stackId="t" name="Giờ phát" fill={C_GEN} radius={[4, 0, 0, 4]}>
              <LabelList dataKey="gen" position="insideRight" formatter={(v: unknown) => (Number(v) >= period * (narrow ? 0.16 : 0.05) ? `${fmtH(Number(v))} h` : '')} style={{ fill: '#fff', fontSize: 11, fontWeight: 700 }} />
            </Bar>
            <Bar yAxisId="l" dataKey="sync" stackId="t" name="Giờ vận hành bù" fill={C_SYNC}>
              <LabelList dataKey="sync" position="insideRight" formatter={(v: unknown) => (Number(v) >= period * (narrow ? 0.16 : 0.05) ? `${fmtH(Number(v))} h` : '')} style={{ fill: '#fff', fontSize: 11, fontWeight: 700 }} />
            </Bar>
            <Bar yAxisId="l" dataKey="stop" stackId="t" name="Dừng dự phòng" fill={C_STOP} radius={[0, 4, 4, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

const C_GEN = '#1566b8', C_SYNC = '#e07d00', C_STOP = '#e3e9f1';

type MachineRow = { name: string; value: number; genHours?: number; syncHours?: number };
type MachineBar = MachineRow & { gen: number; sync: number; stop: number; run: number; period: number };

/** Nhãn trục phải: tổng thời gian vận hành (phát + bù). */
function RunTick({ x, y, payload, rows }: { x?: number; y?: number; payload?: { value: string }; rows: MachineBar[] }) {
  const r = rows.find((m) => m.name === payload?.value);
  return <text x={x} y={y} dx={6} dy={4} fontSize={11} fontWeight={800} fill="#131a26">{r ? `Vận hành ${fmtH(r.run)} h` : ''}</text>;
}

/** Nhãn trục: tên tổ máy + sản lượng kỳ. */
function MachineTick({ x, y, payload, rows, withRun }: { x?: number; y?: number; payload?: { value: string }; rows: MachineBar[]; withRun?: boolean }) {
  const r = rows.find((m) => m.name === payload?.value);
  const top = withRun ? -9 : -2;
  return (
    <g transform={`translate(${x},${y})`}>
      <text textAnchor="end" dy={top} fontSize={12} fontWeight={800} fill="#131a26">{payload?.value}</text>
      {r && <text textAnchor="end" dy={top + 14} fontSize={11} fontWeight={600} fill="#586476">{fmtH(r.value)} MWh</text>}
      {r && withRun && <text textAnchor="end" dy={top + 28} fontSize={11} fontWeight={800} fill="#131a26">VH {fmtH(r.run)} h</text>}
    </g>
  );
}

function MachineTooltip({ active, payload }: { active?: boolean; payload?: { payload: MachineBar }[] }) {
  const d = active && payload?.[0]?.payload;
  if (!d) return null;
  const pct = (v: number) => (d.period ? ` (${fmtH((v / d.period) * 100)}%)` : '');
  return (
    <div className="rounded-xl border border-ink-200 bg-white px-3 py-2 text-sm shadow-lg">
      <p className="font-bold text-slate-900">{d.name}</p>
      <p className="text-slate-600">Sản lượng: <b className="text-slate-900">{fmtH(d.value)} MWh</b></p>
      <p className="text-slate-600">Giờ phát: <b className="text-slate-900">{fmtH(d.gen)} h</b>{pct(d.gen)}</p>
      <p className="text-slate-600">Giờ vận hành bù: <b className="text-slate-900">{fmtH(d.sync)} h</b>{pct(d.sync)}</p>
      <p className="text-slate-600">Dừng dự phòng: <b className="text-slate-900">{fmtH(d.stop)} h</b>{pct(d.stop)}</p>
      <p className="text-slate-900 font-bold border-t border-ink-200 mt-1 pt-1">Tổng thời gian vận hành: {fmtH(d.run)} h{pct(d.run)}</p>
    </div>
  );
}
