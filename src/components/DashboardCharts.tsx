import {
  XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  BarChart, Bar, Cell, PieChart, Pie
} from 'recharts';
import { motion } from 'motion/react';
import { useState, useEffect } from 'react';
import React from 'react';
import * as XLSX from 'xlsx';
import { 
  Activity, Database, FileUp, RefreshCw, 
  Settings, Lock
} from 'lucide-react';
import { fetchProductionData, IalyProductionData } from '../services/productionService';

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
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mt-6">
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
          { name: 'Ialy mở rộng', value: a2, fill: 'url(#gAmber)' },
          { name: 'Chưa thực hiện', value: remain, fill: 'url(#gMuted)' },
        ];
        return (
          <motion.div
            id={`${idPrefix}chart-pie-total`}
            initial={{ opacity: 0, y: 26, scale: 0.985 }}
            whileInView={{ opacity: 1, y: 0, scale: 1 }}
            viewport={{ once: true, margin: '0px 0px -60px 0px' }}
            transition={{ duration: 0.52, ease: [0.16, 1, 0.3, 1] }}
            className="p-6 sm:p-8 bg-white rounded-lg border border-ink-200 shadow-sm col-span-1 lg:col-span-2 relative overflow-hidden hover-card"
          >
            <div className="flex flex-col md:flex-row md:items-center gap-6 md:gap-10">
              <div className="h-[300px] w-full md:w-[340px] shrink-0 relative">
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
                <h3 className="text-xl font-black text-slate-900 tracking-tighter leading-none">Tổng sản lượng năm 2 nhà máy</h3>
                <p className="text-[13px] font-bold text-slate-400 mt-2">Ialy + Ialy mở rộng · Tổng chỉ tiêu {fmt(TOTAL_PLAN_2_PLANTS)} MWh</p>
                <p className="mt-5 font-display font-extrabold text-[34px] sm:text-[40px] leading-none text-ink-900 tabular-nums">
                  {fmt(total)} <span className="text-[16px] font-semibold text-ink-400">/ {fmt(TOTAL_PLAN_2_PLANTS)} MWh</span>
                </p>
                <div className="mt-4 h-3 w-full rounded-full bg-ink-100 overflow-hidden flex">
                  <div className="h-full bg-gradient-to-r from-[#1ba3e0] to-[#0b4f9c]" style={{ width: `${Math.min(100, (a1 / TOTAL_PLAN_2_PLANTS) * 100)}%` }} />
                  <div className="h-full bg-gradient-to-r from-[#ffbe55] to-[#d97400]" style={{ width: `${Math.min(100, (a2 / TOTAL_PLAN_2_PLANTS) * 100)}%` }} />
                </div>
                <div className="mt-5 grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {[
                    { label: 'Ialy', value: a1, dot: 'bg-[#1566b8]' },
                    { label: 'Ialy mở rộng', value: a2, dot: 'bg-[#e07d00]' },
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
              </div>
            </div>
          </motion.div>
        );
      })()}

      {/* Yearly Production Pie Chart */}
      <motion.div 
        id={`${idPrefix}chart-pie-yearly`}
        initial={{ opacity: 0, y: 26, scale: 0.985 }}
        whileInView={{ opacity: 1, y: 0, scale: 1 }}
        viewport={{ once: true, margin: '0px 0px -60px 0px' }}
        transition={{ duration: 0.52, ease: [0.16, 1, 0.3, 1] }}
        className="p-8 bg-white rounded-lg border border-ink-200 shadow-sm flex flex-col items-center relative overflow-hidden hover-card"
      >
        {/* Connection Status Header (Technical Mood) */}
        <div className="absolute top-0 left-0 right-0 h-1 bg-slate-100">
           <motion.div 
             className={`h-full ${error ? 'bg-rose-500' : 'bg-emerald-500'}`}
             initial={{ width: 0 }}
             animate={{ width: isLoading ? '60%' : '100%' }}
             transition={{ duration: 0.5 }}
           />
        </div>
        
        <div className="w-full flex flex-col sm:flex-row justify-between items-start gap-4 mb-6">
          <div className="flex flex-col">
            <span className="text-[13px] font-mono font-bold text-slate-400   flex items-center gap-1.5">
              <div className={`w-1.5 h-1.5 rounded-full ${isLoading ? 'bg-amber-500 animate-pulse' : error ? 'bg-rose-400' : 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.6)]'}`} />
              {isLoading ? (statusMessage || 'Connecting...') : error ? 'Extraction Limited' : dataSource === 'local' ? 'Data: Local File' : 'Sync Active: Google Sheets'}
            </span>
            <div className="mt-1 flex items-center gap-2">
            </div>
          </div>
          <button 
            onClick={refreshAll}
            disabled={isLoading}
            className="p-1.5 hover:bg-slate-100 rounded-lg transition-colors text-slate-400 hover:text-blue-600 disabled:opacity-30"
            title="Làm mới dữ liệu từ Google Sheets"
          >
            <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
          </button>
        </div>
        {isLoading && !liveData && (
          <div className="absolute inset-0 bg-white/80 backdrop-blur-sm z-40 flex items-center justify-center rounded-3xl">
            <div className="flex flex-col items-center gap-2">
              <div className="w-8 h-8 border-4 border-blue-600 border-t-transparent rounded-full animate-spin" />
              <p className="text-[13px] font-bold text-blue-600  ">Đang cập nhật...</p>
            </div>
          </div>
        )}

        {error && (
          <div className="absolute inset-0 bg-white/95 backdrop-blur-md z-40 flex items-center justify-center rounded-lg border border-ink-200 p-6 sm:p-8 text-center shadow-2xl overflow-y-auto">
            <div className="flex flex-col items-center max-w-sm w-full">
              <div className="relative mb-6">
                <div className="absolute -inset-4 bg-rose-500/10 rounded-full blur-xl animate-pulse" />
                <div className="w-16 h-16 bg-rose-50 text-rose-500 rounded-2xl border border-rose-100 flex items-center justify-center relative">
                  <Lock className="w-8 h-8" />
                </div>
              </div>

              <div className="text-center space-y-2 mb-6">
                <h4 className="text-sm font-black text-slate-800  tracking-tight">Không thể kết nối Google Sheets</h4>
                <p className="text-[13px] text-slate-500 font-medium leading-relaxed px-4">
                  Robot không thể truy cập vào file Google Sheets của bạn. Hãy đảm bảo quyền truy cập đã được thiết lập đúng.
                </p>
              </div>

              <div className="flex flex-col w-full gap-4">
                <div className="bg-emerald-50 p-4 rounded-2xl border border-emerald-100">
                  <h5 className="text-[13px] font-black text-emerald-800  mb-3 flex items-center gap-2">
                    <Activity className="w-3 h-3 text-emerald-600" />
                    Cách sửa lỗi kết nối (Chỉ tốn 10 giây):
                  </h5>
                  <div className="space-y-3 text-left">
                    <div className="bg-white/60 p-2.5 rounded-xl border border-emerald-200/50">
                      <p className="text-[13px] text-emerald-900 font-bold mb-1 italic">Bước 1: Mở Google Sheets của bạn</p>
                      <p className="text-[8px] text-emerald-700 leading-normal">
                        Nhấn nút <b>Chia sẻ (Share)</b> ở góc trên bên phải.
                      </p>
                    </div>
                    <div className="bg-white/60 p-2.5 rounded-xl border border-emerald-200/50">
                      <p className="text-[13px] text-blue-900 font-bold mb-1 italic">Bước 2: Thay đổi quyền truy cập</p>
                      <p className="text-[8px] text-blue-700 leading-normal">
                        Chuyển sang chế độ <b>"Bất kỳ ai có đường liên kết đều có thể xem"</b> (Anyone with the link can view). 
                      </p>
                    </div>
                  </div>
                </div>

                <div className="flex flex-col gap-2">
                  <label className="w-full py-3 bg-slate-900 hover:bg-black text-white text-[13px] font-black  rounded-xl transition-all shadow-lg shadow-slate-500/20 active:scale-95 cursor-pointer flex items-center justify-center gap-2 group">
                    <FileUp className="w-3 h-3 group-hover:scale-110 transition-transform" />
                    Hoặc cập nhật số thực từ file Excel
                    <input type="file" className="hidden" accept=".xlsx,.xls" onChange={handleFileUpload} />
                  </label>
                  
                  <div className="flex items-center gap-1">
                    <button 
                      onClick={loadData}
                      className="flex-1 py-2.5 bg-white hover:bg-slate-50 text-slate-600 text-[13px] font-black  rounded-xl transition-all border border-slate-200 shadow-sm"
                    >
                      Thử lại quy trình Auto-Sync
                    </button>
                    <button 
                      onClick={() => setShowTechnicalDetails(!showTechnicalDetails)}
                      className="p-2.5 bg-slate-100 hover:bg-slate-200 text-slate-400 rounded-xl transition-all"
                      title="Gỡ lỗi (Debug)"
                    >
                      <Settings className="w-3 h-3" />
                    </button>
                  </div>
                </div>

                {showTechnicalDetails && (
                  <div className="mt-2 p-3 bg-slate-900 rounded-xl text-left font-mono text-[8px] text-slate-400 border border-slate-800 animate-in slide-in-from-top-2">
                    <div className="text-emerald-400 border-b border-slate-800 pb-1 mb-1 font-bold flex justify-between ">
                      <span>Log: Google_Sync_V2</span>
                      <span className="text-[7px] text-slate-600 tracking-tighter">API: GSheets_Backend_Bridge</span>
                    </div>
                    <div className="opacity-80">SHEET_ID: 1jL8AgVPQ...</div>
                    <div className="opacity-80 break-all">ERROR: {error}</div>
                    <div className="mt-1 opacity-50 break-all leading-relaxed ">
                      {error?.split('|').map((part, i) => (
                        <div key={i}>{part}</div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
        <div className="text-center mb-8">
          <h3 className="text-xl font-black text-slate-900 tracking-tighter  leading-none">Sản lượng năm Ialy</h3>
          {liveData && (
            <p className="text-[13px] font-bold text-slate-400   mt-2">
              Thực hiện: {liveData.actual.toLocaleString()} / {liveData.plan.toLocaleString()} MWh
            </p>
          )}
          <div className="flex justify-center gap-4 mt-2">
            <div className="flex items-center gap-1.5">
              <div className="w-3 h-3 rounded-full bg-brand-500" />
              <span className="text-[13px] font-bold text-slate-500  ">Đã thực hiện</span>
            </div>
            <div className="flex items-center gap-1.5">
              <div className="w-3 h-3 rounded-full bg-ink-300" />
              <span className="text-[13px] font-bold text-slate-500  ">Chưa thực hiện</span>
            </div>
          </div>
        </div>
        <div className="h-[350px] w-full relative">
          <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
            <span className="font-display font-extrabold text-[30px] leading-none text-ink-800 tabular-nums">{yearlyData[0].value.toLocaleString('vi-VN', { maximumFractionDigits: 2 })}%</span>
            <span className="text-[12px] font-semibold uppercase tracking-wider text-ink-400 mt-1">Hoàn thành</span>
          </div>
          <ResponsiveContainer width="100%" height="100%">
            <PieChart id={`${idPrefix}pie-chart`}>
              <Pie
                data={yearlyData}
                cx="50%"
                cy="50%"
                labelLine={false}
                innerRadius={80}
                outerRadius={120}
                paddingAngle={3}
                cornerRadius={8}
                dataKey="value"
                stroke="none"
              >
                {yearlyData.map((entry, index) => (
                  <Cell key={`cell-${index}`} fill={index === 0 ? 'url(#gTeal)' : 'url(#gMuted)'} />
                ))}
              </Pie>
              <Tooltip formatter={(value) => `${value}%`} contentStyle={{ borderRadius: '12px', border: '1px solid #e3e9f1', boxShadow: '0 8px 24px rgb(4 33 31 / 0.12)' }} />
            </PieChart>
          </ResponsiveContainer>
        </div>
      </motion.div>

      {/* Monthly Production Bar Chart (Target from CHITIEU_THANG) */}
      <motion.div 
        id={`${idPrefix}chart-bar-monthly-target`}
        initial={{ opacity: 0, y: 26, scale: 0.985 }}
        whileInView={{ opacity: 1, y: 0, scale: 1 }}
        viewport={{ once: true, margin: '0px 0px -60px 0px' }}
        transition={{ duration: 0.52, ease: [0.16, 1, 0.3, 1], delay: 0.1 }}
        className="p-8 bg-white rounded-lg border border-ink-200 shadow-sm flex flex-col items-center relative overflow-hidden hover-card"
      >
        <div className="absolute top-0 right-0 p-3">
          <div className="text-[8px] font-mono text-slate-300  ">Target_Matrix_V1</div>
        </div>
        <div className="text-center mb-8">
          <h3 className="text-xl font-black text-slate-900 tracking-tighter ">Kế hoạch tháng Ialy</h3>
          <p className="text-sm text-slate-500 font-medium">Đơn vị: MWh </p>
        </div>
        <div className="h-[350px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={monthlyData} id={`${idPrefix}bar-chart-monthly`}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e3e9f1" />
              <XAxis 
                dataKey="month" 
                axisLine={false} 
                tickLine={false} 
                tick={{ fontSize: 11, fontWeight: 700, fill: '#586476' }} 
                formatter={(val) => `T${val}`}
              />
              <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 11, fontWeight: 500, fill: '#586476' }} />
              <Tooltip 
                cursor={{ fill: '#f3f6fa' }}
                contentStyle={{ borderRadius: '16px', border: 'none', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)' }}
              />
              <Bar dataKey="value" name="Kế hoạch" radius={[8, 8, 0, 0]}>
                {monthlyData.map((entry, index) => (
                  <Cell key={`cell-${index}`} fill={index === (new Date().getMonth()) ? 'url(#gTeal)' : 'url(#gMuted)'} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
        <div className="mt-6 pt-6 border-t border-slate-100 w-full text-center">
           <p className="text-sm font-black text-slate-900  tracking-tighter">Chỉ tiêu tháng: {monthlyData.reduce((acc, curr) => acc + curr.value, 0).toLocaleString()} MWh</p>
        </div>
      </motion.div>

      {/* Daily Machine Production Bar Chart */}
      <motion.div 
        id={`${idPrefix}chart-bar-daily-machines`}
        initial={{ opacity: 0, y: 26, scale: 0.985 }}
        whileInView={{ opacity: 1, y: 0, scale: 1 }}
        viewport={{ once: true, margin: '0px 0px -60px 0px' }}
        transition={{ duration: 0.52, ease: [0.16, 1, 0.3, 1], delay: 0.2 }}
        className="p-8 bg-white rounded-lg border border-ink-200 shadow-sm flex flex-col items-center col-span-1 lg:col-span-1 overflow-hidden hover-card"
      >
        <div className="w-full flex justify-between items-start mb-8 flex-wrap gap-4">
          <div className="flex flex-col">
            <h3 className="text-xl font-black text-slate-900 tracking-tighter  leading-none">Sản lượng từng tổ máy</h3>
            <p className="text-sm text-slate-500 font-medium">Đơn vị: MWh </p>
            <p className="text-sm text-slate-500 font-medium mt-1">
              {liveData?.dailyDate ? `Dữ liệu ngày ${liveData.dailyDate}` : 'Dữ liệu ngày hôm qua'}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <label htmlFor="machine-date-picker" className="text-xs font-bold text-slate-400  ">Chọn ngày:</label>
            <input 
              type="date" 
              id="machine-date-picker"
              value={selectedDate}
              onChange={(e) => {
                const newDate = e.target.value;
                setSelectedDate(newDate);
                loadData(newDate);
              }}
              className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-1.5 text-sm font-bold text-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition-all cursor-pointer"
            />
          </div>
        </div>
        <div className="h-[400px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={dailyMachineData} layout="vertical" id={`${idPrefix}bar-chart-daily`}>
              <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#e3e9f1" />
              <XAxis type="number" axisLine={false} tickLine={false} tick={{ fontSize: 11, fontWeight: 500, fill: '#586476' }} />
              <YAxis 
                dataKey="name" 
                type="category" 
                axisLine={false} 
                tickLine={false} 
                tick={{ fontSize: 12, fontWeight: 800, fill: '#131a26' }} 
                width={120}
              />
              <Tooltip cursor={{ fill: '#f3f6fa' }} />
              <Bar dataKey="value" name="Sản lượng" radius={[0, 8, 8, 0]} barSize={30}>
                {dailyMachineData.map((entry, index) => (
                  <Cell key={`cell-${index}`} fill={`url(#gM${index % 6})`} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </motion.div>

      {/* Yearly Production Ialy MR Pie Chart */}
      <motion.div 
        id={`${idPrefix}chart-pie-yearly-mr`}
        initial={{ opacity: 0, y: 26, scale: 0.985 }}
        whileInView={{ opacity: 1, y: 0, scale: 1 }}
        viewport={{ once: true, margin: '0px 0px -60px 0px' }}
        transition={{ duration: 0.52, ease: [0.16, 1, 0.3, 1], delay: 0.25 }}
        className="p-8 bg-white rounded-lg border border-ink-200 shadow-sm flex flex-col items-center col-span-1 lg:col-span-1 overflow-hidden hover-card"
      >
        <div className="text-center mb-8">
          <h3 className="text-xl font-black text-slate-900 tracking-tighter  leading-none">Sản lượng năm Ialy mở rộng</h3>
          {liveData?.ialyMR && (
            <p className="text-[13px] font-bold text-slate-400   mt-2">
              Thực hiện: {liveData.ialyMR.actual.toLocaleString()} / {liveData.ialyMR.plan.toLocaleString()} MWh
            </p>
          )}
          <div className="flex justify-center gap-4 mt-2">
            <div className="flex items-center gap-1.5">
              <div className="w-3 h-3 rounded-full bg-brand-500" />
              <span className="text-[13px] font-bold text-slate-500  ">Đã thực hiện</span>
            </div>
            <div className="flex items-center gap-1.5">
              <div className="w-3 h-3 rounded-full bg-ink-300" />
              <span className="text-[13px] font-bold text-slate-500  ">Chưa thực hiện</span>
            </div>
          </div>
        </div>
        <div className="h-[300px] w-full relative">
          <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
            <span className="font-display font-extrabold text-[26px] leading-none text-ink-800 tabular-nums">{yearlyDataMR[0].value.toLocaleString('vi-VN', { maximumFractionDigits: 2 })}%</span>
            <span className="text-[12px] font-semibold uppercase tracking-wider text-ink-400 mt-1">Hoàn thành</span>
          </div>
          <ResponsiveContainer width="100%" height="100%">
            <PieChart id={`${idPrefix}pie-chart-mr`}>
              <Pie
                data={yearlyDataMR}
                cx="50%"
                cy="50%"
                labelLine={false}
                innerRadius={68}
                outerRadius={100}
                paddingAngle={3}
                cornerRadius={8}
                dataKey="value"
                stroke="none"
              >
                {yearlyDataMR.map((entry, index) => (
                  <Cell key={`cell-mr-${index}`} fill={index === 0 ? 'url(#gTeal)' : 'url(#gMuted)'} />
                ))}
              </Pie>
              <Tooltip formatter={(value) => `${value}%`} contentStyle={{ borderRadius: '12px', border: '1px solid #e3e9f1', boxShadow: '0 8px 24px rgb(4 33 31 / 0.12)' }} />
            </PieChart>
          </ResponsiveContainer>
        </div>
      
      </motion.div>

      {/* Monthly Production Ialy MR Bar Chart (Column AE from sheet) */}
      <motion.div 
        id={`${idPrefix}chart-bar-monthly-mr`}
        initial={{ opacity: 0, y: 26, scale: 0.985 }}
        whileInView={{ opacity: 1, y: 0, scale: 1 }}
        viewport={{ once: true, margin: '0px 0px -60px 0px' }}
        transition={{ duration: 0.52, ease: [0.16, 1, 0.3, 1], delay: 0.3 }}
        className="p-8 bg-white rounded-lg border border-ink-200 shadow-sm flex flex-col items-center col-span-1 lg:col-span-2 overflow-hidden hover-card"
      >
        <div className="text-center mb-8">
          <h3 className="text-xl font-black text-slate-900 tracking-tighter  leading-none">Sản lượng tháng Ialy mở rộng</h3>
          <p className="text-sm text-slate-500 font-medium">Đơn vị: MWh </p>
        </div>
        <div className="h-[350px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={monthlyMRData} id={`${idPrefix}bar-chart-monthly-mr`}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e3e9f1" />
              <XAxis 
                dataKey="month" 
                axisLine={false} 
                tickLine={false} 
                tick={{ fontSize: 11, fontWeight: 700, fill: '#586476' }} 
                formatter={(val) => `Tháng ${val}`}
              />
              <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 11, fontWeight: 500, fill: '#586476' }} />
              <Tooltip 
                cursor={{ fill: '#f3f6fa' }}
                contentStyle={{ borderRadius: '16px', border: 'none', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)' }}
              />
              <Bar dataKey="value" name="Sản lượng thực tế" radius={[8, 8, 0, 0]}>
                {monthlyMRData.map((entry, index) => (
                  <Cell key={`cell-mr-bar-${index}`} fill={index === (new Date().getMonth()) ? 'url(#gAmber)' : '#ffd39e'} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </motion.div>

      

      
    </div>
  );
}
