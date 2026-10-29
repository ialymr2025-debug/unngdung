import React, { useState, useEffect } from 'react';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, LabelList
} from 'recharts';
import { RefreshCw, Activity, Droplets } from 'lucide-react';
import { fetchWastewaterData, WastewaterData } from '../services/wastewaterService';
import { cn } from '../lib/utils';

export function WastewaterChart() {
  const [data, setData] = useState<WastewaterData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filterType, setFilterType] = useState<'daily' | 'monthly' | 'yearly'>('daily');
  
  const [selectedDate, setSelectedDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() - 1);
    return d.toISOString().split('T')[0];
  });
  const [selectedMonth, setSelectedMonth] = useState(new Date().getMonth() + 1);
  const [selectedYear, setSelectedYear] = useState(new Date().getFullYear());

  const loadData = async (isInitial = false) => {
    setLoading(true);
    setError(null);
    try {
      const result = await fetchWastewaterData(
        isInitial ? undefined : selectedDate,
        selectedMonth,
        selectedYear
      );
      setData(result);
      if (isInitial && result.latestDate) {
        setSelectedDate(result.latestDate);
        const latest = new Date(result.latestDate);
        setSelectedMonth(latest.getMonth() + 1);
        setSelectedYear(latest.getFullYear());
      }
    } catch (err: any) {
      setError(err.message || 'Lỗi tải dữ liệu nước thải');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData(true);
  }, []);

  // Effect for changes after initial load
  useEffect(() => {
    if (data) {
      const run = async () => {
        setLoading(true);
        try {
          const result = await fetchWastewaterData(selectedDate, selectedMonth, selectedYear);
          setData(result);
        } catch (err: any) {
          setError(err.message || 'Lỗi tải dữ liệu nước thải');
        } finally {
          setLoading(false);
        }
      };
      run();
    }
  }, [selectedDate, selectedMonth, selectedYear]);

  // Ngày: đúng ngày đang chọn · Tháng: từng ngày của tháng · Năm: tổng từng tháng của năm.
  const chartData = filterType === 'daily'
    ? (data?.daily.filter(d => {
        const [day, month] = d.date.split('/');
        const sel = new Date(selectedDate);
        return parseInt(day) === sel.getDate() && parseInt(month) === (sel.getMonth() + 1);
      }) || [])
    : filterType === 'monthly' ? (data?.daily || [])
    : (data?.monthly || []).map((m) => ({ ...m, name: m.name.replace('Tháng ', 'T') }));
  const barSize = filterType === 'daily' ? 40 : filterType === 'monthly' ? 8 : 18;
  // Số liệu trên cột: xem Ngày và Năm. Xem Tháng (31 ngày × 3 cột) quá dày nên chỉ hiện khi rê chuột.
  const showLabels = filterType !== 'monthly';
  // Xem Ngày: ghi cả số 0 và giữ một vạch mỏng để vẫn thấy cột (vd sinh hoạt = 0); xem Năm bỏ số 0 cho gọn.
  const labelFmt = (v: unknown) => (filterType === 'daily' || Number(v) > 0 ? Number(v || 0).toLocaleString('vi-VN', { maximumFractionDigits: filterType === 'daily' ? 2 : 0 }) : '');
  const minPoint = filterType === 'daily' ? 3 : 0;

  return (
    <div className="bg-white rounded-[40px] border border-slate-100 shadow-sm overflow-hidden p-5 @xl:p-8 col-span-1 @4xl:col-span-2">
      <div className="flex flex-col @4xl:flex-row @4xl:items-center justify-between gap-6 mb-8">
        <div className="flex items-center gap-6">
          <div className="w-14 h-14 bg-blue-50 text-blue-600 rounded-[22px] flex items-center justify-center">
            <Droplets size={28} />
          </div>
          <div>
            <h3 className="text-xl font-black text-slate-900 tracking-tight ">Hệ thống xử lý nước thải</h3>
            <p className="text-xs font-bold text-slate-400   mt-1">Giám sát lưu lượng nước thải sản xuất & sinh hoạt</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex bg-slate-50 p-1.5 rounded-[18px] border border-slate-100">
            {(['daily', 'monthly', 'yearly'] as const).map((type) => (
              <button
                key={type}
                onClick={() => setFilterType(type)}
                className={cn(
                  "px-5 py-2.5 rounded-[12px] text-[13px] font-black   transition-all",
                  filterType === type ? "bg-white text-blue-600 shadow-sm ring-1 ring-slate-100" : "text-slate-400 hover:text-slate-600"
                )}
              >
                {type === 'daily' ? 'Ngày' : type === 'monthly' ? 'Tháng' : 'Năm'}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-3">
            {filterType === 'daily' && (
              <input
                type="date"
                value={selectedDate}
                onChange={(e) => {
                  const v = e.target.value;
                  if (!v) return;
                  setSelectedDate(v);
                  setSelectedMonth(+v.slice(5, 7));
                  setSelectedYear(+v.slice(0, 4));
                }}
                className="px-4 py-2.5 rounded-2xl bg-paper-white border border-hairline text-[14px] text-ink-black focus:outline-none focus:border-ink-black transition-colors"
              />
            )}
            {filterType === 'monthly' && (
              <select
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(Number(e.target.value))}
                className="px-4 py-2.5 rounded-2xl bg-paper-white border border-hairline text-[14px] text-ink-black focus:outline-none focus:border-ink-black transition-colors"
              >
                {Array.from({ length: 12 }, (_, i) => (
                  <option key={i + 1} value={i + 1}>Tháng {i + 1}</option>
                ))}
              </select>
            )}
            <select
              value={selectedYear}
              onChange={(e) => setSelectedYear(Number(e.target.value))}
              className="px-4 py-2.5 rounded-2xl bg-paper-white border border-hairline text-[14px] text-ink-black focus:outline-none focus:border-ink-black transition-colors"
            >
              {[2024, 2025, 2026].map(y => <option key={y} value={y}>Năm {y}</option>)}
            </select>
            <button 
              onClick={() => loadData()}
              className="p-3 rounded-[18px] bg-blue-600 text-white hover:bg-blue-700 transition-all shadow-lg shadow-blue-600/20 active:scale-95"
            >
              <RefreshCw className={cn("w-4 h-4", loading && "animate-spin")} />
            </button>
          </div>
        </div>
      </div>

      {loading ? (
        <div className="h-[400px] flex flex-col items-center justify-center gap-6 text-slate-300">
          <div className="w-16 h-16 border-4 border-slate-50 border-t-blue-600 rounded-full animate-spin" />
          <p className="text-[13px] font-black  ">Đang cập nhật lưu lượng...</p>
        </div>
      ) : error ? (
        <div className="h-[400px] flex flex-col items-center justify-center gap-6 text-rose-500 bg-rose-50/30 rounded-[32px] border border-rose-100/50 p-10 text-center">
          <div className="w-16 h-16 bg-rose-50 rounded-[22px] flex items-center justify-center mb-2">
            <Activity className="w-8 h-8" />
          </div>
          <div>
            <p className="text-sm font-black   mb-2">Lỗi tải dữ liệu</p>
            <p className="text-xs font-bold text-rose-400 max-w-sm mx-auto leading-relaxed">{error}</p>
          </div>
          <button onClick={() => loadData()} className="px-6 py-3 rounded-2xl bg-rose-600 text-white font-black text-[13px]   shadow-lg shadow-rose-600/20 hover:bg-rose-700 transition-all active:scale-95">Thử lại ngay</button>
        </div>
      ) : (
        <div className="flex flex-col gap-8">
           <div className="h-[400px]">
             {chartData.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData} margin={{ top: 20, right: 30, left: 10, bottom: 20 }}>
                    <defs>
                      <linearGradient id="gwTeal" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#1ba3e0" /><stop offset="100%" stopColor="#0b4f9c" />
                      </linearGradient>
                      <linearGradient id="gwTealSoft" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#8fcdf0" /><stop offset="100%" stopColor="#2f86cf" />
                      </linearGradient>
                      <linearGradient id="gwAmber" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#ffbe55" /><stop offset="100%" stopColor="#d97400" />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="5 5" vertical={false} stroke="#e3e9f1" />
                    <XAxis
                      dataKey={filterType === 'yearly' ? 'name' : 'date'}
                      interval={filterType === 'monthly' ? 'preserveStartEnd' : 0}
                      axisLine={false}
                      tickLine={false}
                      tick={{ fill: '#586476', fontSize: 10, fontWeight: 700 }}
                      dy={10}
                    />
                    <YAxis 
                      yAxisId="left"
                      axisLine={false} 
                      tickLine={false} 
                      tick={{ fill: '#131a26', fontSize: 10, fontWeight: 700 }}
                    />
                    <YAxis 
                      yAxisId="right"
                      orientation="right"
                      axisLine={false} 
                      tickLine={false} 
                      tick={{ fill: '#1566b8', fontSize: 10, fontWeight: 700 }}
                    />
                    <Tooltip 
                      contentStyle={{ backgroundColor: '#fff', borderRadius: '20px', border: 'none', boxShadow: '0 20px 25px -5px rgb(0 0 0 / 0.1)', padding: '16px' }}
                      cursor={{ fill: '#f3f6fa' }}
                      itemStyle={{ fontSize: '12px', fontWeight: 900, textTransform: '' }}
                    />
                    <Legend iconType="circle" wrapperStyle={{ paddingTop: '30px', fontSize: '10px', fontWeight: 800, textTransform: '', color: '#586476' }} />
                    <Bar yAxisId="left" name="Ialy (m³)" dataKey="production" fill="url(#gwTeal)" radius={[8, 8, 0, 0]} barSize={barSize} minPointSize={minPoint}>
                      {showLabels && <LabelList dataKey="production" position="top" formatter={labelFmt} style={{ fill: '#131a26', fontSize: filterType === 'daily' ? 12 : 10, fontWeight: 700 }} />}
                    </Bar>
                    <Bar yAxisId="left" name="Ialy MR (m³)" dataKey="productionMR" fill="url(#gwTealSoft)" radius={[8, 8, 0, 0]} barSize={barSize} minPointSize={minPoint}>
                      {showLabels && <LabelList dataKey="productionMR" position="top" formatter={labelFmt} style={{ fill: '#131a26', fontSize: filterType === 'daily' ? 12 : 10, fontWeight: 700 }} />}
                    </Bar>
                    <Bar yAxisId="right" name="Sinh hoạt IMR (m³)" dataKey="domestic" fill="url(#gwAmber)" radius={[8, 8, 0, 0]} barSize={barSize} minPointSize={minPoint}>
                      {showLabels && <LabelList dataKey="domestic" position="top" formatter={labelFmt} style={{ fill: '#131a26', fontSize: filterType === 'daily' ? 12 : 10, fontWeight: 700 }} />}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
             ) : (
               <div className="h-full flex flex-col items-center justify-center p-10 bg-slate-50/50 rounded-[32px] border border-slate-100 border-dashed">
                  <div className="w-16 h-16 bg-white rounded-[22px] shadow-sm flex items-center justify-center mb-6">
                    <Droplets className="w-8 h-8 text-slate-200" />
                  </div>
                  <p className="text-xs font-black text-slate-400 text-center leading-relaxed">Chưa có số liệu cho kỳ này.</p>
               </div>
             )}
          </div>
          
          {/* Tổng hợp năm: 3 ô ngang dưới biểu đồ (thẻ chỉ rộng nửa màn hình nên không đặt cột bên cạnh). */}
          <div>
            <p className="flex items-center gap-2 mb-3 text-[13px] font-bold text-slate-500">
              <span className="w-1.5 h-1.5 rounded-full bg-brand-600" />
              Tổng hợp năm {selectedYear}
            </p>
            <div className="grid grid-cols-1 @xl:grid-cols-3 gap-3">
              {[
                { label: 'Sản xuất Ialy', value: data?.yearlyTotal.production, color: '#0b4f9c' },
                { label: 'Sản xuất Ialy MR', value: data?.yearlyTotal.productionMR, color: '#2f86cf' },
                { label: 'Sinh hoạt Ialy MR', value: data?.yearlyTotal.domestic, color: '#d97400' },
              ].map((t) => (
                <div key={t.label} className="p-4 rounded-2xl bg-slate-50 border border-slate-100" style={{ borderTop: `3px solid ${t.color}` }}>
                  <p className="text-[12px] font-semibold text-slate-500">{t.label}</p>
                  <p className="mt-1 whitespace-nowrap text-xl font-black text-ink-900 tracking-tight">
                    {(t.value || 0).toLocaleString('vi-VN')}
                    <span className="ml-1 text-[12px] font-bold text-slate-500">m³</span>
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

