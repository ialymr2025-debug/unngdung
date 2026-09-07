import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { FileSpreadsheet, AlertTriangle, MonitorPlay } from 'lucide-react';

interface AuditStats {
  pct: { total: number; fail: number; pass: number; notDone: number };
  lct: { total: number; fail: number; pass: number; notDone: number };
  plct: { total: number; fail: number; pass: number; notDone: number };
}

export function AuditCharts() {
  const [data, setData] = useState<{ auditStats: AuditStats; error?: string; meta?: any } | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [selectedMonth, setSelectedMonth] = useState<number | null>(null);
  const [selectedYear, setSelectedYear] = useState<number | null>(null);
  const [hasInitialized, setHasInitialized] = useState(false);

  useEffect(() => {
    const shouldFetch = !hasInitialized || (selectedMonth && selectedYear);
    if (!shouldFetch) return;

    setIsLoading(true);
    const query = selectedMonth && selectedYear ? `?month=${selectedMonth}&year=${selectedYear}` : '';
    
    fetch(`/api/audit-data${query}`)
      .then(res => res.json())
      .then(d => {
        if (!hasInitialized && d.meta) {
          setSelectedMonth(d.meta.month);
          setSelectedYear(d.meta.year);
          setHasInitialized(true);
        }
        setData(d);
        setIsLoading(false);
      })
      .catch(err => {
        console.error('Failed to load audit charts:', err);
        setData({ error: 'Không thể kết nối đến máy chủ', auditStats: null as any });
        setIsLoading(false);
      });
  }, [selectedMonth, selectedYear, hasInitialized]);

  if (isLoading && !data) {
    return (
      <div className="h-64 flex items-center justify-center bg-slate-50 rounded-3xl border-2 border-dashed border-slate-200">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-indigo-600"></div>
      </div>
    );
  }

  if (!data || data.error) {
    if (data?.error) {
      return (
        <div className="p-6 bg-rose-50 border border-rose-100 rounded-3xl text-center">
          <AlertTriangle className="w-8 h-8 text-rose-500 mx-auto mb-2" />
          <p className="text-xs font-bold text-rose-600">{data.error}</p>
        </div>
      );
    }
    return null;
  }

  return (
    <motion.div 
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="space-y-8"
    >
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-2">
          <div className="p-2 bg-emerald-50 rounded-xl">
             <FileSpreadsheet title="Spreadsheet Icon" className="w-5 h-5 text-emerald-600" />
          </div>
          <div>
            <h3 className="text-base font-black  tracking-tighter text-slate-900">Báo cáo hậu kiểm P-LCT</h3>
            
          </div>
          {isLoading && <div className="w-4 h-4 border-2 border-indigo-600 border-t-transparent rounded-full animate-spin ml-2" />}
        </div>
        
        <div className="flex items-center gap-px bg-slate-100 p-1 rounded-2xl border border-slate-200 overflow-hidden shadow-sm">
          <div className="bg-white px-4 py-2 flex items-center gap-2 rounded-xl shadow-sm">
            <span className="text-[13px] font-black  text-slate-400 tracking-tighter">Thời gian:</span>
            <select 
              value={selectedMonth || ''}
              onChange={(e) => setSelectedMonth(parseInt(e.target.value))}
              className="bg-transparent text-xs font-black text-slate-800 focus:outline-none cursor-pointer"
            >
              {Array.from({ length: 12 }, (_, i) => (
                <option key={i + 1} value={i + 1}>Tháng {i + 1}</option>
              ))}
            </select>
            <div className="w-px h-3 bg-slate-200 mx-1" />
            <select 
              value={selectedYear || ''}
              onChange={(e) => setSelectedYear(parseInt(e.target.value))}
              className="bg-transparent text-xs font-black text-slate-800 focus:outline-none cursor-pointer"
            >
              {[2024, 2025, 2026].map(y => (
                <option key={y} value={y}>{y}</option>
              ))}
            </select>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        {[
          { title: 'Tỉ lệ P-LCT Không phù hợp', color: 'indigo', oid: '1864103156' },
          { title: 'Tỉ lệ PCT Không phù hợp', color: 'emerald', oid: '2066968154' },
          { title: 'Tỉ lệ LCT Không phù hợp', color: 'blue', oid: '61109485' },
          { title: 'Thống kê vi phạm PCT & LCT', color: 'amber', oid: '1290951103' }
        ].map((chart, idx) => (
          <div key={idx} className="group flex flex-col bg-white rounded-[2.5rem] border border-slate-100 shadow-xl overflow-hidden hover:shadow-2xl transition-all h-[420px]">
            <div className={`px-8 py-5 border-b border-slate-50 flex items-center justify-between`}>
              <h4 className="text-[13px] font-black   text-slate-700 flex items-center gap-2">
                <div className={`w-2 h-2 rounded-full bg-${chart.color}-500 shadow-[0_0_8px_rgba(var(--${chart.color}-500),0.5)]`} />
                {chart.title}
              </h4>
            </div>
            
            <div className="flex-1 relative bg-slate-50/30 overflow-hidden">
               <div className="absolute inset-0 bg-slate-50 animate-pulse pointer-events-none z-0" />
               <iframe 
                 src={`https://docs.google.com/spreadsheets/d/e/2PACX-1vRZJIToYzphFczsB7icCfMXE25urPvmAMVkbUDy4nXofncoz_3rSG8GXTaI3rPOyPvIF4lvSSI7kCqF/pubchart?oid=${chart.oid}&format=interactive`}
                 className="w-[105%] h-[105%] absolute -top-[2.5%] -left-[2.5%] z-10 border-none"
                 title={chart.title}
                 onLoad={(e) => (e.currentTarget.previousElementSibling as HTMLElement).style.display = 'none'}
               />
            </div>
          </div>
        ))}
      </div>
      
      
    </motion.div>
  );
}
