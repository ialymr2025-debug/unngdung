import React, { useState, useEffect, useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  ChevronRight, 
  ChevronDown, 
  Wrench, 
  AlertCircle, 
  CheckCircle2, 
  Search, 
  RefreshCw, 
  Activity, 
  AlertTriangle 
} from 'lucide-react';

const SNAPSHOT_DATE = "28/06/2026";
const APPS_SCRIPT_URL = "https://script.google.com/macros/s/AKfycbyRQdsmfTozZ64V6FoqnopeD-49tzjGtu0zBIXybP9gC0iTcTuJe7TeQ5PfKEKOHcRzFg/exec";

interface DefectRow {
  stt: number | null;
  kyHieu: string | number | null;
  heThong: string;
  noidung: string;
  trangthai: 'Y' | 'G' | 'R' | string;
  vattu: string | null;
  xuly: string | null;
  ghichu: string | null;
}

interface SheetData {
  summary: {
    "Chưa xử lý": number;
    "Đã xử lý": number;
    "Khẩn cấp": number;
    "Tổng": number;
  };
  headers: string[];
  rows: any[][];
}

const SHEET_ORDER = ["Tồn tại H5-T5", "Tồn tại H6-T6", "Thiết bị phụ"] as const;
type SheetName = typeof SHEET_ORDER[number];

const STATUS_LABEL: Record<string, string> = {
  Y: "Chưa xử lý",
  G: "Đã xử lý",
  R: "Khẩn cấp"
};

const DEFAULT_EMPTY_DATA: Record<SheetName, SheetData> = {
  "Tồn tại H5-T5": {
    "summary": { "Chưa xử lý": 0, "Đã xử lý": 0, "Khẩn cấp": 0, "Tổng": 0 },
    "headers": ["STT", "Ký hiệu", "Hệ thống", "Khiếm khuyết, tồn tại chưa được xử lý", "Trạng thái", "Vật tư thay thế", "Nội dung xử lý", "Ghi chú"],
    "rows": []
  },
  "Tồn tại H6-T6": {
    "summary": { "Chưa xử lý": 0, "Đã xử lý": 0, "Khẩn cấp": 0, "Tổng": 0 },
    "headers": ["STT", "Ký hiệu", "Hệ thống", "Khiếm khuyết, tồn tại chưa được xử lý", "Trạng thái", "Vật tư thay thế", "Nội dung xử lý", "Ghi chú"],
    "rows": []
  },
  "Thiết bị phụ": {
    "summary": { "Chưa xử lý": 0, "Đã xử lý": 0, "Khẩn cấp": 0, "Tổng": 0 },
    "headers": ["STT", "Ký hiệu", "Hệ thống", "Khiếm khuyết, tồn tại chưa được xử lý", "Trạng thái", "Vật tư thay thế", "Nội dung xử lý", "Ghi chú"],
    "rows": []
  }
};

export default function EquipmentDefectsDashboard() {
  const [data, setData] = useState<Record<SheetName, SheetData>>(DEFAULT_EMPTY_DATA);
  const [sheetStatus, setSheetStatus] = useState<Record<SheetName, 'live' | 'failed' | 'checking'>>({
    "Tồn tại H5-T5": 'checking',
    "Tồn tại H6-T6": 'checking',
    "Thiết bị phụ": 'checking'
  });
  const [activeSheet, setActiveSheet] = useState<SheetName>("Tồn tại H5-T5");
  const [lastUpdated, setLastUpdated] = useState<string | null>(null);

  // Filter state for each sheet
  const [filters, setFilters] = useState<Record<SheetName, { status: string; system: string; search: string; collapsed: Record<string, boolean> }>>({
    "Tồn tại H5-T5": { status: 'ALL', system: 'ALL', search: '', collapsed: {} },
    "Tồn tại H6-T6": { status: 'ALL', system: 'ALL', search: '', collapsed: {} },
    "Thiết bị phụ": { status: 'ALL', system: 'ALL', search: '', collapsed: {} }
  });

  const activeFilters = filters[activeSheet];

  // Fetch live data
  const fetchLiveData = async () => {
    setSheetStatus({
      "Tồn tại H5-T5": 'checking',
      "Tồn tại H6-T6": 'checking',
      "Thiết bị phụ": 'checking'
    });

    try {
      const res = await fetch(APPS_SCRIPT_URL, { credentials: 'omit' });
      if (!res.ok) throw new Error('HTTP Status ' + res.status);
      const json = await res.json();

      const newData = { ...DEFAULT_EMPTY_DATA };
      const newStatus = { ...sheetStatus };

      SHEET_ORDER.forEach(name => {
        if (json[name] && Array.isArray(json[name].rows) && json[name].rows.length) {
          newData[name] = json[name];
          newStatus[name] = 'live';
        } else {
          newData[name] = DEFAULT_EMPTY_DATA[name];
          newStatus[name] = 'failed';
        }
      });

      setData(newData);
      setSheetStatus(newStatus);
      if (json._updatedAt) {
        setLastUpdated(json._updatedAt);
      } else {
        setLastUpdated(new Date().toLocaleTimeString('vi-VN') + " - " + new Date().toLocaleDateString('vi-VN'));
      }
    } catch (err) {
      console.warn('Apps Script fetch failed:', err);
      const failedStatus: Record<SheetName, 'failed'> = {
        "Tồn tại H5-T5": 'failed',
        "Tồn tại H6-T6": 'failed',
        "Thiết bị phụ": 'failed'
      };
      setData(DEFAULT_EMPTY_DATA);
      setSheetStatus(failedStatus);
    }
  };

  useEffect(() => {
    fetchLiveData();
  }, []);

  const updateActiveFilter = (key: 'status' | 'system' | 'search', value: string) => {
    setFilters(prev => ({
      ...prev,
      [activeSheet]: {
        ...prev[activeSheet],
        [key]: value
      }
    }));
  };

  const toggleGroupCollapse = (gname: string) => {
    setFilters(prev => {
      const currentCollapsed = prev[activeSheet].collapsed;
      return {
        ...prev,
        [activeSheet]: {
          ...prev[activeSheet],
          collapsed: {
            ...currentCollapsed,
            [gname]: !currentCollapsed[gname]
          }
        }
      };
    });
  };

  // Convert raw rows to typed objects safely
  const processedRows = useMemo<DefectRow[]>(() => {
    const rawRows = data[activeSheet]?.rows || [];
    return rawRows.map(row => ({
      stt: row[0] !== undefined ? row[0] : null,
      kyHieu: row[1] !== undefined ? row[1] : null,
      heThong: row[2] || '(Chưa phân loại)',
      noidung: row[3] || '',
      trangthai: row[4] || 'Y',
      vattu: row[5] || null,
      xuly: row[6] || null,
      ghichu: row[7] || null,
    }));
  }, [data, activeSheet]);

  // Unique list of systems in active sheet
  const systemsList = useMemo(() => {
    const systems = processedRows.map(r => r.heThong).filter(Boolean);
    return Array.from(new Set(systems)).sort();
  }, [processedRows]);

  // Filtered rows
  const filteredRows = useMemo(() => {
    return processedRows.filter(row => {
      // Filter status
      if (activeFilters.status !== 'ALL' && row.trangthai !== activeFilters.status) return false;
      // Filter system
      if (activeFilters.system !== 'ALL' && row.heThong !== activeFilters.system) return false;
      // Search text filter
      if (activeFilters.search) {
        const queryStr = activeFilters.search.toLowerCase();
        const hay = [
          row.kyHieu,
          row.heThong,
          row.noidung,
          row.vattu,
          row.xuly,
          row.ghichu
        ].filter(Boolean).join(' ').toLowerCase();

        if (!hay.includes(queryStr)) return false;
      }
      return true;
    });
  }, [processedRows, activeFilters]);

  // Grouped and sorted rows
  const groupedRows = useMemo(() => {
    const groups: Record<string, DefectRow[]> = {};
    filteredRows.forEach(row => {
      const key = row.heThong;
      if (!groups[key]) groups[key] = [];
      groups[key].push(row);
    });

    // Sort group names by outstanding count (most unresolved items first)
    return Object.keys(groups).sort((a, b) => {
      const countA = groups[a].filter(r => r.trangthai !== 'G').length;
      const countB = groups[b].filter(r => r.trangthai !== 'G').length;
      return countB - countA;
    }).map(gname => ({
      name: gname,
      items: [...groups[gname]].reverse()
    }));
  }, [filteredRows]);

  // Calculations for Active Sheet Hero section
  const activeStats = useMemo(() => {
    const rawRows = data[activeSheet]?.rows || [];
    const total = rawRows.length;
    const completed = rawRows.filter(r => r[4] === 'G').length;
    const pending = rawRows.filter(r => r[4] === 'Y').length;
    const urgent = rawRows.filter(r => r[4] === 'R').length;
    const percent = total > 0 ? Math.round((completed / total) * 100) : 0;

    return { total, completed, pending, urgent, percent };
  }, [data, activeSheet]);

  // Synchronized counts for navigation
  const navStats = useMemo(() => {
    const stats: Record<SheetName, { total: number; completed: number; pending: number; urgent: number; percent: number }> = {} as any;
    SHEET_ORDER.forEach(name => {
      const rawRows = data[name]?.rows || [];
      const total = rawRows.length || 1;
      const completed = rawRows.filter(r => r[4] === 'G').length;
      const pending = rawRows.filter(r => r[4] === 'Y').length;
      const urgent = rawRows.filter(r => r[4] === 'R').length;
      const percent = Math.round((completed / total) * 100);
      stats[name] = { total: rawRows.length, completed, pending, urgent, percent };
    });
    return stats;
  }, [data]);

  const liveCount = SHEET_ORDER.filter(n => sheetStatus[n] === 'live').length;
  const isSyncSuccess = liveCount === SHEET_ORDER.length;

  const isCurrentlyCheckingAll = Object.values(sheetStatus).every(v => v === 'checking');
  const isFailedAll = Object.values(sheetStatus).every(v => v === 'failed');
  const hasNoData = SHEET_ORDER.every(name => !data[name]?.rows?.length);

  // Bảng màu ngữ nghĩa theo trạng thái (đồng bộ hệ thiết kế Deep Teal)
  const STATUS_UI: Record<string, { dot: string; chip: string; leftBar: string; text: string; bar: string }> = {
    Y: { dot: 'bg-accent-500', chip: 'bg-accent-50 text-accent-700 border border-accent-200', leftBar: 'border-l-accent-500', text: 'text-accent-700', bar: 'bg-accent-500' },
    G: { dot: 'bg-success',    chip: 'bg-success/10 text-success border border-success/20',    leftBar: 'border-l-success',    text: 'text-success',    bar: 'bg-success' },
    R: { dot: 'bg-danger',     chip: 'bg-danger/10 text-danger border border-danger/20',       leftBar: 'border-l-danger',     text: 'text-danger',     bar: 'bg-danger' },
  };
  const su = (s: string) => STATUS_UI[s] || STATUS_UI.Y;

  return (
    <div className="flex-1 flex flex-col lg:flex-row h-full w-full font-sans text-ink-800 bg-paper-white lg:overflow-hidden overflow-y-auto min-h-0">
      {/* SIDEBAR */}
      <aside className="w-full lg:w-[320px] bg-fog-white border-b lg:border-b-0 lg:border-r border-hairline p-5 flex flex-col shrink-0 lg:h-full">
        <div className="mb-5">
          <div className="text-caption font-semibold text-brand-600 flex items-center gap-2 mb-2">
            <span className="w-1.5 h-1.5 rounded-full bg-brand-500 inline-block" />
            NMTĐ Ialy Mở rộng
          </div>
          <h2 className="text-h5 font-display font-bold text-ink-800 tracking-tight leading-tight flex items-center gap-2">
            <Wrench size={18} className="text-brand-600" /> Tồn tại thiết bị IMR
          </h2>
        </div>

        {/* Sync Pill status */}
        <div
          className={`flex items-center gap-2.5 p-3 rounded-xl border text-caption leading-relaxed mb-5 transition-colors ${
            isSyncSuccess
              ? 'bg-brand-50 border-brand-200 text-brand-700'
              : liveCount > 0
                ? 'bg-accent-50 border-accent-200 text-accent-800'
                : 'bg-ink-100 border-ink-200 text-ink-500'
          }`}
        >
          <span
            className={`w-2.5 h-2.5 rounded-full flex-none ${
              isSyncSuccess ? 'bg-brand-500' : liveCount > 0 ? 'bg-accent-500' : 'bg-ink-300 animate-pulse'
            }`}
          />
          <div className="flex-1">
            {isSyncSuccess ? (
              <span className="font-semibold">Đã kết nối {lastUpdated ? `(${lastUpdated})` : ''}</span>
            ) : liveCount > 0 ? (
              <span>Kết nối {liveCount}/{SHEET_ORDER.length} sheet; còn lại dùng snapshot {SNAPSHOT_DATE}.</span>
            ) : (
              <span>Không kết nối được Google Sheets — đang dùng snapshot ngày {SNAPSHOT_DATE}.</span>
            )}
          </div>
          <button
            onClick={fetchLiveData}
            className="p-1.5 hover:bg-ink-100 rounded-lg text-ink-400 hover:text-ink-800 transition-all"
            title="Tải lại dữ liệu"
          >
            <RefreshCw size={13} className={Object.values(sheetStatus).some(v => v === 'checking') ? 'animate-spin' : ''} />
          </button>
        </div>

        <div className="overline mb-2.5">Bảng dữ liệu</div>

        {/* Navigation items list */}
        <div className="space-y-1.5 flex-1 overflow-y-auto custom-scrollbar pr-1">
          {SHEET_ORDER.map(name => {
            const stats = navStats[name];
            const isActive = activeSheet === name;
            const circ = 2 * Math.PI * 13;
            const offset = circ * (1 - stats.percent / 100);

            return (
              <button
                key={name}
                onClick={() => setActiveSheet(name)}
                className={`w-full flex items-center gap-3 p-3 rounded-xl border text-left transition-all ${
                  isActive
                    ? 'bg-white border-brand-200 shadow-sm'
                    : 'bg-transparent border-transparent hover:bg-white/60'
                }`}
              >
                {/* Radial progress circle */}
                <div className="relative w-9 h-9 flex-none">
                  <svg className="w-full h-full transform -rotate-90" viewBox="0 0 32 32">
                    <circle className="stroke-ink-200" cx="16" cy="16" r="13" fill="none" strokeWidth="3" />
                    <circle
                      className="stroke-brand-500 transition-all duration-500"
                      cx="16" cy="16" r="13" fill="none" strokeWidth="3"
                      strokeDasharray={circ}
                      strokeDashoffset={offset}
                      strokeLinecap="round"
                    />
                  </svg>
                  <div className="absolute inset-0 flex items-center justify-center text-[11px] font-bold text-ink-600">
                    {stats.percent}%
                  </div>
                </div>

                <div className="flex-1 min-w-0">
                  <div className={`text-body-sm font-semibold truncate leading-snug ${isActive ? 'text-ink-800' : 'text-ink-600'}`}>
                    {name}
                  </div>
                  <div className="flex gap-2 text-caption mt-0.5">
                    <span className="text-accent-700">{stats.pending} chờ xử lý</span>
                    {stats.urgent > 0 && <span className="text-danger">{stats.urgent} khẩn</span>}
                  </div>
                </div>

                {/* Connection status dot per sheet */}
                <span
                  className={`w-1.5 h-1.5 rounded-full flex-none ${
                    sheetStatus[name] === 'live' ? 'bg-brand-500' : sheetStatus[name] === 'failed' ? 'bg-ink-300' : 'bg-accent-400 animate-pulse'
                  }`}
                  title={sheetStatus[name] === 'live' ? 'Trực tuyến' : sheetStatus[name] === 'failed' ? 'Dùng snapshot' : 'Đang kiểm tra'}
                />
              </button>
            );
          })}
        </div>
      </aside>

      {/* MAIN CONTENT */}
      <main className="flex-1 p-5 lg:p-8 w-full lg:overflow-y-auto custom-scrollbar lg:h-full min-h-0">
        <div className="max-w-[1200px] mx-auto">
        {/* Page Head */}
        <div className="mb-6">
          <div className="overline mb-1.5">Bảng theo dõi · {data[activeSheet]?.rows?.length || 0} mục</div>
          <h1 className="text-h2 font-display font-bold text-ink-800 tracking-tight">{activeSheet}</h1>
        </div>

        {isCurrentlyCheckingAll && hasNoData ? (
          <div className="flex flex-col items-center justify-center py-24 text-center">
            <div className="relative w-16 h-16 mb-6">
              <div className="absolute inset-0 rounded-full border-4 border-brand-200 animate-ping" />
              <div className="relative flex items-center justify-center w-16 h-16 rounded-full bg-brand-50 border border-brand-200">
                <Activity className="w-8 h-8 text-brand-600 animate-pulse" />
              </div>
            </div>
            <h3 className="text-h5 font-semibold text-ink-800 mb-2">Đang nạp dữ liệu từ Google Sheets…</h3>
            <p className="text-body-sm text-ink-500 max-w-md leading-relaxed">
              Vui lòng đợi trong giây lát. Hệ thống đang quét và đồng bộ dữ liệu khiếm khuyết thực tế từ bảng tính điều hành tại Nhà máy Thủy điện Ialy Mở rộng.
            </p>
          </div>
        ) : isFailedAll && hasNoData ? (
          <div className="flex flex-col items-center justify-center py-20 text-center bg-danger/5 border border-danger/15 rounded-2xl p-8">
            <AlertTriangle className="w-14 h-14 text-danger mb-4" />
            <h3 className="text-h5 font-semibold text-ink-800 mb-2">Không thể tải dữ liệu thực tế</h3>
            <p className="text-body-sm text-ink-500 max-w-md leading-relaxed mb-6">
              Kết nối tới Google Sheets qua Google Apps Script bị gián đoạn. Vui lòng kiểm tra kết nối mạng hoặc thử lại bằng nút bên dưới.
            </p>
            <button
              onClick={fetchLiveData}
              className="ui-btn ui-btn-primary px-5 py-2.5"
            >
              <RefreshCw size={15} /> Thử lại ngay
            </button>
          </div>
        ) : (
          <>
            {/* HERO SECTION — GAUGE + TILES */}
            <div className="grid grid-cols-1 md:grid-cols-[auto_1fr] gap-6 md:gap-8 items-center ui-card p-6 md:p-8 mb-6 relative overflow-hidden">
              <div className="absolute -right-16 -top-16 w-56 h-56 rounded-full bg-brand-500/5 blur-3xl pointer-events-none" />

              {/* Gauge */}
              <div className="relative w-32 h-32 md:w-36 md:h-36 mx-auto md:mx-0 flex-none">
                <svg className="w-full h-full transform -rotate-90" viewBox="0 0 144 144">
                  <circle className="stroke-ink-200" cx="72" cy="72" r="62" fill="none" strokeWidth="10" />
                  <circle
                    className="stroke-brand-500 transition-all duration-700"
                    cx="72" cy="72" r="62" fill="none" strokeWidth="10"
                    style={{
                      strokeDasharray: 2 * Math.PI * 62,
                      strokeDashoffset: 2 * Math.PI * 62 * (1 - activeStats.percent / 100),
                    }}
                    strokeLinecap="round"
                  />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center">
                  <span className="text-h3 font-display font-bold text-ink-800">{activeStats.percent}%</span>
                  <span className="text-caption text-ink-400 mt-0.5">Đã xử lý</span>
                </div>
              </div>

              {/* Stat tiles */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 w-full">
                {[
                  { v: activeStats.total, label: 'Tổng tồn tại', cls: 'text-ink-800' },
                  { v: activeStats.pending, label: 'Chưa xử lý', cls: 'text-accent-600' },
                  { v: activeStats.completed, label: 'Đã xử lý', cls: 'text-success' },
                  { v: activeStats.urgent, label: 'Khẩn cấp', cls: 'text-danger' },
                ].map((t) => (
                  <div key={t.label} className="bg-fog-white border border-hairline rounded-xl p-4">
                    <div className={`text-h4 font-display font-bold leading-none ${t.cls}`}>{t.v}</div>
                    <div className="text-caption text-ink-500 mt-2">{t.label}</div>
                  </div>
                ))}
              </div>
            </div>

            {/* TOOLBAR */}
            <div className="flex flex-wrap gap-3 items-center mb-5 sticky top-0 z-10 bg-paper-white/95 backdrop-blur-md py-3 border-b border-hairline">
              <div className="flex gap-1.5 flex-wrap">
                {[
                  { id: 'ALL', label: 'Tất cả', active: 'bg-ink-800 text-white border-ink-800' },
                  { id: 'Y', label: 'Chưa xử lý', active: 'bg-accent-50 text-accent-700 border-accent-300' },
                  { id: 'G', label: 'Đã xử lý', active: 'bg-success/10 text-success border-success/30' },
                  { id: 'R', label: 'Khẩn cấp', active: 'bg-danger/10 text-danger border-danger/30' },
                ].map(chip => {
                  const isActive = activeFilters.status === chip.id;
                  return (
                    <button
                      key={chip.id}
                      onClick={() => updateActiveFilter('status', chip.id)}
                      className={`text-caption font-medium px-3 py-1.5 rounded-full border transition-all ${
                        isActive ? chip.active : 'bg-white text-ink-500 border-hairline hover:border-ink-300 hover:text-ink-700'
                      }`}
                    >
                      {chip.label}
                    </button>
                  );
                })}
              </div>

              <select
                value={activeFilters.system}
                onChange={(e) => updateActiveFilter('system', e.target.value)}
                className="bg-white border border-hairline rounded-lg text-ink-800 text-body-sm px-3 py-2 outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/15"
              >
                <option value="ALL">Tất cả hệ thống</option>
                {systemsList.map(sys => (
                  <option key={sys} value={sys}>{sys}</option>
                ))}
              </select>

              <div className="relative flex-1 min-w-[200px]">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-ink-400" />
                <input
                  type="text"
                  placeholder="Tìm ký hiệu, nội dung, hệ thống…"
                  value={activeFilters.search}
                  onChange={(e) => updateActiveFilter('search', e.target.value)}
                  className="w-full pl-9 pr-4 py-2 bg-white border border-hairline rounded-lg text-ink-800 text-body-sm outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/15 placeholder:text-ink-400"
                />
              </div>

              <div className="text-caption text-ink-400">
                Hiển thị <b className="text-ink-700">{filteredRows.length}</b> / {data[activeSheet]?.rows?.length || 0}
              </div>
            </div>

            {/* GROUPS LIST */}
            <div className="space-y-3">
              {groupedRows.length === 0 ? (
                <div className="text-center py-16 text-ink-400 bg-fog-white border border-hairline rounded-xl">
                  <AlertTriangle className="w-12 h-12 mx-auto mb-3 text-ink-300" />
                  <div className="text-body-sm">Không tìm thấy tồn tại nào khớp với bộ lọc hiện tại.</div>
                </div>
              ) : (
                groupedRows.map(group => {
                  const isCollapsed = !!activeFilters.collapsed[group.name];
                  const items = group.items;
                  const completed = items.filter(r => r.trangthai === 'G').length;
                  const pending = items.filter(r => r.trangthai === 'Y').length;
                  const urgent = items.filter(r => r.trangthai === 'R').length;
                  const total = items.length;

                  return (
                    <div key={group.name} className="bg-white border border-hairline rounded-xl overflow-hidden shadow-sm">
                      {/* Group Header */}
                      <div
                        onClick={() => toggleGroupCollapse(group.name)}
                        className="flex items-center justify-between gap-4 p-4 cursor-pointer hover:bg-fog-white transition-colors select-none"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <motion.div animate={{ rotate: isCollapsed ? 0 : 90 }} transition={{ duration: 0.15 }} className="text-ink-400 shrink-0">
                            <ChevronRight className="w-4 h-4" />
                          </motion.div>
                          <h3 className="text-body-sm font-semibold text-ink-800 truncate">{group.name}</h3>
                          <span className="text-caption text-ink-400 shrink-0">· {total} mục</span>
                        </div>

                        <div className="flex items-center gap-3 shrink-0">
                          <div className="hidden sm:flex w-32 h-1.5 rounded-full bg-ink-100 overflow-hidden">
                            <span style={{ width: `${(completed / total) * 100}%` }} className="bg-success h-full block" />
                            <span style={{ width: `${(pending / total) * 100}%` }} className="bg-accent-500 h-full block" />
                            <span style={{ width: `${(urgent / total) * 100}%` }} className="bg-danger h-full block" />
                          </div>
                          <div className="flex gap-2.5 text-caption">
                            {pending > 0 && <span className="text-accent-700">{pending} chờ</span>}
                            {urgent > 0 && <span className="text-danger font-medium">{urgent} khẩn</span>}
                            {completed > 0 && <span className="text-success">{completed} xong</span>}
                          </div>
                        </div>
                      </div>

                      {/* Group Body */}
                      <AnimatePresence initial={false}>
                        {!isCollapsed && (
                          <motion.div
                            initial={{ height: 0, opacity: 0 }}
                            animate={{ height: 'auto', opacity: 1 }}
                            exit={{ height: 0, opacity: 0 }}
                            transition={{ duration: 0.2 }}
                            className="border-t border-hairline bg-fog-white/50"
                          >
                            <div className="p-3 sm:p-4 space-y-3">
                              {items.map((row, index) => {
                                const s = su(row.trangthai);
                                return (
                                  <div
                                    key={index}
                                    className={`bg-white border border-hairline border-l-[3px] ${s.leftBar} rounded-lg p-4 transition-shadow hover:shadow-sm`}
                                  >
                                    <div className="flex items-center justify-between gap-3 mb-2">
                                      <span className="text-caption font-semibold bg-ink-50 text-ink-700 border border-hairline px-2 py-0.5 rounded-md">
                                        Ký hiệu: {row.kyHieu || '—'}
                                      </span>
                                      <span className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-0.5 rounded-full ${s.chip}`}>
                                        <span className={`w-1.5 h-1.5 rounded-full ${s.dot}`} />
                                        {STATUS_LABEL[row.trangthai] || row.trangthai}
                                      </span>
                                    </div>

                                    <div className="text-body-sm leading-relaxed text-ink-800 mb-1">
                                      {row.noidung}
                                    </div>

                                    {(row.vattu || row.xuly || row.ghichu) && (
                                      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5 mt-3">
                                        {row.vattu && (
                                          <div className="bg-fog-white border border-hairline rounded-lg p-3">
                                            <div className="text-[11px] uppercase tracking-wide text-brand-600 font-semibold mb-1">Vật tư thay thế</div>
                                            <div className="text-caption text-ink-600 whitespace-pre-line leading-relaxed">{row.vattu}</div>
                                          </div>
                                        )}
                                        {row.xuly && (
                                          <div className="bg-fog-white border border-hairline rounded-lg p-3">
                                            <div className="text-[11px] uppercase tracking-wide text-brand-600 font-semibold mb-1">Nội dung xử lý</div>
                                            <div className="text-caption text-ink-600 whitespace-pre-line leading-relaxed">{row.xuly}</div>
                                          </div>
                                        )}
                                        {row.ghichu && (
                                          <div className="bg-fog-white border border-hairline rounded-lg p-3">
                                            <div className="text-[11px] uppercase tracking-wide text-brand-600 font-semibold mb-1">Ghi chú</div>
                                            <div className="text-caption text-ink-600 whitespace-pre-line leading-relaxed">{row.ghichu}</div>
                                          </div>
                                        )}
                                      </div>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>
                  );
                })
              )}
            </div>
          </>
        )}
        </div>
      </main>
    </div>
  );
}
