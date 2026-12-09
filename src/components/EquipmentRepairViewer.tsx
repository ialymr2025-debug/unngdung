// Danh mục thiết bị sửa chữa 2027–2028 (Ialy & Ialy MR) — đọc /api/equipment-repair (file thiet_bi_Ialy_IMR.xlsx trên OneDrive).
// Mở từ mục trong Cổng thông tin (builtinTools). Lọc năm / nhà máy / loại SCL–SCTX / tìm kiếm; nhóm theo Năm → Nhà máy → Nhóm.
import { useEffect, useMemo, useState } from 'react';
import { Wrench, X, RefreshCw, Search } from 'lucide-react';

type Row = { nam: string; nhaMay: string; nhom: string; stt: string; danhMuc: string; hinhThuc: string; ghiChu: string; nguon: string };

const typeOf = (nhom: string) => (nhom.trim().toUpperCase().startsWith('SCTX') ? 'SCTX' : 'SCL');
// Năm đầu tiên trong file là kế hoạch đã duyệt, các năm sau là đề xuất (giống bản HTML gốc: 2027 duyệt, 2028 chờ duyệt)
const plantLabel = (p: string) => p.replace(/^NMTĐ\s*/i, '');

const selectCls = 'h-9 px-2.5 rounded-md bg-ink-50 border border-ink-200 text-[13px] font-semibold text-ink-700 outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/15';

export default function EquipmentRepairViewer({ onClose }: { onClose: () => void }) {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [err, setErr] = useState('');
  const [loading, setLoading] = useState(false);
  const [year, setYear] = useState('all');
  const [plant, setPlant] = useState('all');
  const [type, setType] = useState('all');
  const [q, setQ] = useState('');

  const load = (fresh = false) => {
    setLoading(true); setErr('');
    fetch(`/api/equipment-repair${fresh ? '?fresh=1' : ''}`)
      .then((r) => r.json())
      .then((j) => (j.error ? setErr(j.error) : setRows(j.rows || [])))
      .catch(() => setErr('Không tải được dữ liệu'))
      .finally(() => setLoading(false));
  };
  useEffect(() => { load(); }, []);
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose]);

  const years = useMemo(() => [...new Set((rows || []).map((r) => r.nam).filter(Boolean))].sort(), [rows]);
  const plants = useMemo(() => [...new Set((rows || []).map((r) => r.nhaMay).filter(Boolean))].sort(), [rows]);
  const approvedYear = years[0];

  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    return (rows || []).filter((r) =>
      (year === 'all' || r.nam === year) && (plant === 'all' || r.nhaMay === plant) && (type === 'all' || typeOf(r.nhom) === type)
      && (!s || r.danhMuc.toLowerCase().includes(s) || r.ghiChu.toLowerCase().includes(s)));
  }, [rows, year, plant, type, q]);

  // Năm | Nhà máy → Nhóm → dòng
  const groups = useMemo(() => {
    const m = new Map<string, Map<string, Row[]>>();
    for (const r of filtered) {
      const k = `${r.nam} | ${r.nhaMay}`;
      if (!m.has(k)) m.set(k, new Map());
      const g = m.get(k)!;
      if (!g.has(r.nhom)) g.set(r.nhom, []);
      g.get(r.nhom)!.push(r);
    }
    return [...m].sort(([a], [b]) => a.localeCompare(b)).map(([k, g]) => ({ k, year: k.split(' | ')[0], plant: k.split(' | ')[1], nhoms: [...g].sort(([a], [b]) => a.localeCompare(b, 'vi')) }));
  }, [filtered]);

  return (
    <div className="fixed inset-0 z-[400] flex items-center justify-center p-2 sm:p-6">
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose} />
      <div className="relative w-full max-w-[1300px] h-full max-h-[94vh] flex flex-col bg-ink-50 rounded-xl shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between gap-3 px-5 py-4 bg-gradient-to-br from-[#062f63] to-[#1566b8] text-white shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <Wrench size={20} className="shrink-0" />
            <div className="min-w-0">
              <h3 className="text-white text-[15px] sm:text-[17px] font-bold uppercase tracking-[0.1em] truncate">Danh mục thiết bị sửa chữa {years.length ? `${years[0]}${years.length > 1 ? `–${years[years.length - 1]}` : ''}` : ''}</h3>
              <p className="text-[11.5px] text-white/65 truncate">NM Ialy &amp; NM Ialy mở rộng · thiết bị điện chính + phụ</p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button onClick={() => load(true)} disabled={loading} className="inline-flex items-center gap-1.5 px-3 h-8 text-[12px] font-semibold border border-white/40 rounded-md hover:bg-white hover:text-brand-800 disabled:opacity-60">
              <RefreshCw size={13} className={loading ? 'animate-spin' : ''} /> Tải lại
            </button>
            <button onClick={onClose} className="w-9 h-9 flex items-center justify-center rounded-md hover:bg-white/10" aria-label="Đóng"><X size={20} /></button>
          </div>
        </div>

        {/* Bộ lọc */}
        <div className="shrink-0 flex flex-wrap items-center gap-2 px-4 sm:px-6 py-3 bg-white border-b border-ink-100">
          <select aria-label="Năm" value={year} onChange={(e) => setYear(e.target.value)} className={selectCls}>
            <option value="all">Tất cả năm</option>
            {years.map((y) => <option key={y} value={y}>Năm {y}</option>)}
          </select>
          <select aria-label="Nhà máy" value={plant} onChange={(e) => setPlant(e.target.value)} className={selectCls}>
            <option value="all">Tất cả nhà máy</option>
            {plants.map((p) => <option key={p} value={p}>{plantLabel(p)}</option>)}
          </select>
          <select aria-label="Loại" value={type} onChange={(e) => setType(e.target.value)} className={selectCls}>
            <option value="all">SCL + SCTX</option>
            <option value="SCL">SCL</option>
            <option value="SCTX">SCTX</option>
          </select>
          <label className="relative flex-1 min-w-[200px] max-w-[360px]">
            <Search size={15} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-400" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm danh mục, ghi chú…"
              className="w-full h-9 pl-8 pr-3 rounded-md bg-ink-50 border border-ink-200 text-[13px] text-ink-800 outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/15" />
          </label>
          <span className="ml-auto text-[12.5px] text-ink-500">
            <b className="text-brand-700">{filtered.length}</b> / {rows?.length ?? 0} danh mục
          </span>
        </div>

        <div className="flex-1 overflow-y-auto p-3 sm:p-6 space-y-4">
          {err ? (
            <p className="p-6 text-center text-[14px] text-red-600 bg-white rounded-lg border border-red-200">{err}</p>
          ) : rows === null ? (
            <div className="h-40 flex items-center justify-center"><div className="w-7 h-7 border-2 border-ink-200 border-t-brand-600 rounded-full animate-spin" /></div>
          ) : !groups.length ? (
            <p className="p-8 text-center text-[14px] text-ink-500 bg-white rounded-lg border border-ink-100">Không có dữ liệu phù hợp bộ lọc.</p>
          ) : groups.map((g) => {
            const ok = g.year === approvedYear;
            const n = g.nhoms.reduce((a, [, rs]) => a + rs.length, 0);
            return (
              <section key={g.k} className="bg-white rounded-lg border border-ink-100 shadow-sm overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-2 px-4 sm:px-5 py-3 border-b border-ink-100">
                  <h4 className="text-[16px] font-bold text-ink-800">{g.plant} · năm {g.year}</h4>
                  <span className="flex items-center gap-2 text-[12.5px] text-ink-500">
                    {n} danh mục
                    <span className={`px-2.5 py-0.5 rounded-full text-[11.5px] font-bold ${ok ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'}`}>
                      {ok ? 'Đã phê duyệt' : 'Đề xuất – chờ duyệt'}
                    </span>
                  </span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-[13px]">
                    <thead className="bg-ink-50 text-left text-[12px] text-ink-500">
                      <tr>
                        <th className="px-3 py-2 font-semibold w-10">#</th>
                        <th className="px-3 py-2 font-semibold">Danh mục</th>
                        <th className="px-3 py-2 font-semibold">Hình thức</th>
                        <th className="px-3 py-2 font-semibold">Ghi chú / căn cứ</th>
                        <th className="px-3 py-2 font-semibold">Nguồn</th>
                      </tr>
                    </thead>
                    <tbody>
                      {g.nhoms.map(([nhom, rs]) => (
                        <NhomRows key={nhom} nhom={nhom} rows={rs} />
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function NhomRows({ nhom, rows }: { key?: string; nhom: string; rows: Row[] }) {
  const sctx = typeOf(nhom) === 'SCTX';
  return (
    <>
      <tr>
        <td colSpan={5} className="px-3 py-2 bg-brand-50 border-y border-ink-100">
          <span className={`mr-2 px-2 py-0.5 rounded-full text-[11px] font-bold ${sctx ? 'bg-violet-100 text-violet-700' : 'bg-brand-100 text-brand-700'}`}>{sctx ? 'SCTX' : 'SCL'}</span>
          <b className="text-brand-800">{nhom || '(Chưa ghi nhóm)'}</b> <span className="text-[12px] text-ink-500">({rows.length})</span>
        </td>
      </tr>
      {rows.map((r, i) => (
        <tr key={i} className="align-top border-b border-ink-100 hover:bg-ink-50/60">
          <td className="px-3 py-2 text-ink-400 tabular-nums">{r.stt}</td>
          <td className="px-3 py-2 text-ink-800">{r.danhMuc}</td>
          <td className="px-3 py-2 whitespace-nowrap">
            {r.hinhThuc && <span className={`px-2 py-0.5 rounded-full text-[11.5px] font-semibold ${r.hinhThuc.includes('Đại tu') ? 'bg-amber-50 text-amber-700' : 'bg-brand-50 text-brand-700'}`}>{r.hinhThuc}</span>}
          </td>
          <td className="px-3 py-2 text-ink-600">{r.ghiChu}</td>
          <td className="px-3 py-2 text-[12px] text-ink-500">{r.nguon}</td>
        </tr>
      ))}
    </>
  );
}
