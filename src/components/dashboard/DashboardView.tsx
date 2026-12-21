// Tab Dashboard: biểu đồ vận hành và tồn tại thiết bị.
import React, { useCallback, useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip } from 'recharts';
import { Activity as ActivityIcon, AlertCircle, CheckCircle2, ChevronDown, ChevronRight, Clock, RefreshCw } from 'lucide-react';
import { cn } from '../../lib/utils';
import { CountUp } from '../CountUp';
import { DashboardCharts } from '../DashboardCharts';
import { AuditCharts } from '../AuditCharts';
import { WastewaterChart } from '../WastewaterChart';
import EquipmentDefectsDashboard from '../EquipmentDefectsDashboard';
import { PmisDefectsBoard } from '../PmisDefectsBoard';
import { HseDashboard } from '../HseDashboard';
import { HydrologyDashboard } from '../HydrologyDashboard';

import { DASHBOARD_SUB_TABS, type DashboardSubTab } from './tabs';
import { ENV_CHARTS, useChartOrder } from '../../lib/chartOrder';

// Bốn hạng mục của sheet "Tồn tại, điểm không phù hợp" (thứ tự trả về từ /api/dashboard-summary).
const CATEGORIES = ['QUẢN LÝ HÀNH CHÍNH', 'THIẾT BỊ CÔNG TRÌNH', 'AN TOÀN VỆ SINH LAO ĐỘNG', 'TPM, KAIZEN'];
const RECENT_LIMIT = 6;

interface CategoryStat {
  name: string;
  detected: number;
  processed: number;
  processing: number;
  pending: number;
}

interface RecentActivity {
  title: string;
  location: string;
  category: string;
  time: string;
  rawTime?: string;
  isDone: boolean;
}

interface SummaryRow extends Partial<CategoryStat> {
  name: string;
  error?: string;
  activities?: RecentActivity[];
}

// "Date(2026,4,19,...)" (gviz) hoặc chuỗi ngày bình thường → Date
function parseSheetDate(val: unknown): Date | null {
  if (!val) return null;
  const str = String(val);
  if (str.startsWith('Date(')) {
    const p = str.match(/\d+/g);
    if (p) return new Date(Number(p[0]), Number(p[1]), Number(p[2]));
  }
  const ts = Date.parse(str);
  return isNaN(ts) ? null : new Date(ts);
}

function useDefectSummary() {
  const [loading, setLoading] = useState(false);
  const [categories, setCategories] = useState<CategoryStat[]>(
    CATEGORIES.map((name) => ({ name, detected: 0, processed: 0, processing: 0, pending: 0 }))
  );
  const [recent, setRecent] = useState<RecentActivity[]>([]);
  const [totals, setTotals] = useState({ total: 0, completed: 0, processing: 0, notStarted: 0 });

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetch('/api/dashboard-summary');
      if (!response.ok) throw new Error('Failed to fetch dashboard summary');
      const rows: SummaryRow[] = await response.json();
      const ok = rows.filter((r) => !r.error);

      setCategories(rows.map((r) => ({
        name: r.name,
        detected: r.detected || 0,
        processed: r.processed || 0,
        processing: r.processing || 0,
        pending: r.pending || 0,
      })));
      setTotals({
        total: ok.reduce((s, r) => s + (r.detected || 0), 0),
        completed: ok.reduce((s, r) => s + (r.processed || 0), 0),
        processing: ok.reduce((s, r) => s + (r.processing || 0), 0),
        notStarted: ok.reduce((s, r) => s + (r.pending || 0), 0),
      });
      setRecent(
        ok.flatMap((r) => r.activities || [])
          .sort((a, b) => (parseSheetDate(b.rawTime)?.getTime() || 0) - (parseSheetDate(a.rawTime)?.getTime() || 0))
          .slice(0, RECENT_LIMIT)
      );
    } catch (error) {
      console.error('Failed to fetch dashboard data:', error);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { refresh(); }, [refresh]);
  return { loading, categories, recent, totals, refresh };
}

export function DashboardView({ subTab, onSubTabChange }: { subTab: DashboardSubTab; onSubTabChange: (t: DashboardSubTab) => void }) {
  const isDefects = subTab === 'equipment-defects';
  return (
    <div className={cn('@container flex-1 flex flex-col min-h-0', !isDefects ? 'space-y-12' : 'overflow-hidden')}>
      <div className={cn('flex flex-wrap bg-ink-100 p-1 rounded-lg w-fit max-w-full shrink-0 border border-ink-200', isDefects && 'mb-4 mx-6 mt-4 md:mx-10 md:mt-6')}>
        {DASHBOARD_SUB_TABS.map((tab) => (
          <button
            key={tab.id}
            onClick={() => onSubTabChange(tab.id)}
            className={cn(
              'px-4 @xl:px-6 py-2.5 rounded-md text-body-sm font-semibold transition-all',
              subTab === tab.id ? 'bg-white text-brand-700 shadow-sm' : 'text-ink-500 hover:text-ink-800'
            )}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <AnimatePresence mode="wait">
        {isDefects ? (
          <motion.div key="db-defects" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex-1 flex flex-col overflow-hidden w-full h-full min-h-0">
            <EquipmentDefectsDashboard />
          </motion.div>
        ) : subTab === 'hse' ? (
          <motion.div key="db-hse" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
            <HseDashboard />
          </motion.div>
        ) : subTab === 'hydro' ? (
          <motion.div key="db-hydro" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
            <HydrologyDashboard />
          </motion.div>
        ) : subTab === 'pmis-defects' ? (
          <motion.div key="db-pmis" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
            <PmisDefectsBoard />
          </motion.div>
        ) : (
          <motion.div key={`db-charts-${subTab}`} initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-12">
            <OperationCharts group={subTab === 'env' ? 'env' : 'prod'} />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function OperationCharts({ group }: { group: 'prod' | 'env' }) {
  const { loading, categories, recent, totals, refresh } = useDefectSummary();
  const [showRecent, setShowRecent] = useState(false);
  // Nhóm biểu đồ theo tab: sản lượng, hoặc an toàn & môi trường (tồn tại, hậu kiểm, nước thải).
  const envOrder = useChartOrder('env', ENV_CHARTS);
  const envBlocks: Record<string, React.ReactNode> = {
    // Tồn tại, điểm không phù hợp: tiêu đề + 4 ô tổng + biểu đồ theo hạng mục
    defects: (
      <div className="space-y-12">
        <div>
          <p data-reveal className="overline mb-3">Giám sát chất lượng</p>
          <h3 data-reveal className="ui-heading text-h3">Tồn tại, điểm không phù hợp</h3>
          <span data-reveal className="section-rule mt-4" />
        </div>

        <div className="grid grid-cols-2 @3xl:grid-cols-4 gap-4 @3xl:gap-6 mb-8">
          {[
            { label: 'Tổng phát hiện', value: totals.total, tone: 'text-ink-800' },
            { label: 'Đã hoàn thành', value: totals.completed, tone: 'text-success' },
            { label: 'Đang xử lý', value: totals.processing, tone: 'text-accent-600' },
            { label: 'Chưa xử lý', value: totals.notStarted, tone: 'text-ink-400' },
          ].map((card) => (
            <div key={card.label} data-reveal className="ui-card hover-card overflow-hidden p-5">
              <p className="overline mb-3">{card.label}</p>
              <p className={cn('font-display font-bold text-[34px] leading-none', card.tone)}>
                <CountUp value={card.value} />
              </p>
            </div>
          ))}
        </div>

        <div data-reveal className="ui-card p-8">
          <div className="flex items-center justify-between mb-8">
            <div>
              <p className="overline mb-2">Phân tích theo hạng mục</p>
              <h2 className="ui-heading text-h3">Biểu đồ hoạt động</h2>
            </div>
            <button onClick={refresh} className="p-2 text-smoke-gray hover:text-ink-black transition-colors" aria-label="Làm mới">
              <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
            </button>
          </div>

          <div className="grid grid-cols-1 @xl:grid-cols-2 @4xl:grid-cols-4 gap-6">
            {loading
              ? Array.from({ length: 4 }, (_, i) => <div key={i} className="h-48 bg-ink-100 rounded-lg animate-pulse" />)
              : categories.map((entry, idx) => <CategoryDonut key={entry.name} entry={entry} idx={idx} />)}
          </div>
        </div>
      </div>
    ),
    // Nhật ký gần đây: mặc định thu gọn; bấm tiêu đề mới hiện danh sách
    recent: (
  <div data-reveal className="ui-card p-6">
          <button type="button" onClick={() => setShowRecent((v) => !v)} aria-expanded={showRecent}
            className="w-full flex items-center justify-between gap-4 text-left group">
            <div>
              <p className="overline mb-2">Nhật ký gần đây</p>
              <h2 className="ui-heading text-h3">Hoạt động mới nhất{!loading && recent.length > 0 && <span className="ml-2 text-ink-400 font-semibold text-[18px]">({recent.length})</span>}</h2>
            </div>
            <span className="shrink-0 flex items-center gap-1.5 text-body-sm font-semibold text-brand-700">
              {showRecent ? 'Thu gọn' : 'Xem'}
              <ChevronDown size={18} className={cn('transition-transform', showRecent && 'rotate-180')} />
            </span>
          </button>

          {showRecent && <div className="grid grid-cols-1 gap-4 mt-6">
            {loading ? (
              Array.from({ length: 4 }, (_, i) => <div key={i} className="h-20 bg-ink-100 rounded-lg animate-pulse" />)
            ) : recent.length > 0 ? (
              recent.map((act, idx) => (
                <div key={idx} className="flex items-center gap-4 p-5 ui-card hover-card overflow-hidden group">
                  <div className={`shrink-0 w-12 h-12 rounded-2xl flex items-center justify-center ${act.isDone ? 'bg-paper-white text-ink-black' : 'bg-blush-peach text-sienna-brown'}`}>
                    {act.isDone ? <CheckCircle2 size={20} /> : <AlertCircle size={20} />}
                  </div>
                  <div className="flex-1 min-w-0">
                    <h3 className="text-[16px] text-ink-black line-clamp-2 leading-tight mb-1">{act.title}</h3>
                    <p className="text-[15px] text-slate-gray line-clamp-2 mb-1.5">📍 {act.location}</p>
                    <div className="flex items-center gap-2">
                      <span className="steep-tag">{act.category.split(',')[0]}</span>
                      <span className="text-[13px] text-ash-gray flex items-center gap-1.5">
                        <Clock size={12} /> {act.time}
                      </span>
                    </div>
                  </div>
                  <ChevronRight size={16} className="text-smoke-gray group-hover:translate-x-1 transition-transform" />
                </div>
              ))
            ) : (
              <div className="col-span-full py-12 text-center opacity-30 flex flex-col items-center">
                <ActivityIcon size={40} strokeWidth={1} />
                <p className="text-[15px] mt-3">Hiện chưa có hoạt động</p>
              </div>
            )}
          </div>}
        </div>
    ),
    audit: <div data-reveal><AuditCharts /></div>,
    wastewater: <div data-reveal><WastewaterChart /></div>,
  };

  return (
    <>
      <p data-reveal className="text-body text-ink-500 flex items-center gap-2">
        <RefreshCw size={15} className="text-brand-500" />
        Cập nhật lúc: {new Date().toLocaleTimeString('vi-VN')} · {new Date().toLocaleDateString('vi-VN')}
      </p>
      {group === 'prod' ? <DashboardCharts /> : (
        // Thứ tự riêng của người dùng (menu tài khoản → Sắp xếp biểu đồ); chưa sắp xếp thì theo mặc định
        <div className="flex flex-col gap-12">
          {envOrder.map((c) => <div key={c.id}>{envBlocks[c.id]}</div>)}
        </div>
      )}
    </>
  );
}

// Biểu đồ vành khuyên cho một hạng mục: hoàn thành / đang xử lý / chưa xử lý.
const CategoryDonut: React.FC<{ entry: CategoryStat; idx: number }> = ({ entry, idx }) => {
  const completed = entry.processed;
  const pending = entry.pending;
  const inProgressOnly = Math.max(0, entry.detected - completed - pending);
  const data = [
    { name: 'Hoàn thành', value: completed, grad: `gradGreen-${idx}` },
    { name: 'Đang xử lý', value: inProgressOnly, grad: `gradAmber-${idx}` },
    { name: 'Chưa xử lý', value: pending, grad: `gradRed-${idx}` },
  ].filter((d) => d.value > 0);

  return (
    <div data-reveal className="flex flex-col ui-card hover-card overflow-hidden group">
      <div className="h-48 w-full relative bg-ink-50" id={`activity-chart-${idx}`}>
        <ResponsiveContainer width="100%" height="100%" minWidth={100} minHeight={100}>
          <PieChart>
            <defs>
              <linearGradient id={`gradGreen-${idx}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#1ba3e0" />
                <stop offset="100%" stopColor="#0b4f9c" />
              </linearGradient>
              <linearGradient id={`gradAmber-${idx}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#f59102" />
                <stop offset="100%" stopColor="#d97400" />
              </linearGradient>
              <linearGradient id={`gradRed-${idx}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#c2382c" />
                <stop offset="100%" stopColor="#a32a20" />
              </linearGradient>
              <filter id="vividShadow" height="150%">
                <feGaussianBlur in="SourceAlpha" stdDeviation="3" />
                <feOffset dx="0" dy="10" result="offsetblur" />
                <feComponentTransfer>
                  <feFuncA type="linear" slope="0.5" />
                </feComponentTransfer>
                <feMerge>
                  <feMergeNode />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
            </defs>
            <Pie
              data={data}
              cx="50%"
              cy="50%"
              startAngle={90}
              endAngle={-270}
              innerRadius={35}
              outerRadius={75}
              paddingAngle={4}
              dataKey="value"
              stroke="none"
              filter="url(#vividShadow)"
              animationDuration={1800}
              labelLine={false}
              label={({ cx, cy, midAngle, innerRadius, outerRadius, percent }) => {
                if (percent < 0.1) return null;
                const radius = innerRadius + (outerRadius - innerRadius) * 0.5;
                const x = cx + radius * Math.cos(-midAngle * (Math.PI / 180));
                const y = cy + radius * Math.sin(-midAngle * (Math.PI / 180));
                return (
                  <text x={x} y={y} fill="white" textAnchor="middle" dominantBaseline="central" className="text-[13px] font-black drop-shadow-lg">
                    {(percent * 100).toFixed(0)}%
                  </text>
                );
              }}
            >
              {data.map((d) => (
                <Cell key={d.name} fill={`url(#${d.grad})`} className="transition-all duration-500 hover:opacity-80 cursor-pointer" />
              ))}
            </Pie>
            <Tooltip
              content={({ active, payload }) => {
                if (!active || !payload?.length) return null;
                const d = payload[0].payload;
                return (
                  <div className="bg-white p-3.5 rounded-lg border border-ink-200 shadow-md">
                    <p className="overline mb-1.5">{d.name}</p>
                    <p className="text-[20px] text-ink-black leading-none" style={{ fontWeight: 500 }}>{d.value}</p>
                  </div>
                );
              }}
            />
          </PieChart>
        </ResponsiveContainer>
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 text-center pointer-events-none">
          <p className="overline text-[11px] leading-none mb-1.5">Tổng</p>
          <p className="font-display font-bold text-[22px] text-ink-800 leading-none"><CountUp value={entry.detected} /></p>
        </div>
      </div>

      <p className="px-4 py-3 text-center text-body-sm font-semibold text-ink-800 border-t border-ink-100 leading-snug">{entry.name}</p>

      <div className="grid grid-cols-3 border-t border-ink-100 divide-x divide-ink-100 mt-auto">
        <StatCell label="Hoàn thành" value={completed} tone="text-success" />
        <StatCell label="Đang xử lý" value={entry.processing} tone="text-accent-600" />
        <StatCell label="Chưa xử lý" value={pending} tone="text-danger" />
      </div>
    </div>
  );
};

function StatCell({ label, value, tone }: { label: string; value: number; tone: string }) {
  return (
    <div className="flex flex-col items-center py-3 px-1">
      <span className="text-[11px] text-ink-400 mb-1 leading-none">{label}</span>
      <span className={cn('font-display font-bold text-[17px] leading-none', tone)}><CountUp value={value} /></span>
    </div>
  );
}
