import React, { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Trophy, RefreshCw, Medal } from 'lucide-react';
import { cn } from '../lib/utils';

// Bảng xếp hạng thi đua cá nhân theo tháng.
// Nguồn: sheet thi đua (API /api/competition-data) — cột B thời gian, cột C họ tên.
// Mỗi hoạt động (1 dòng) của một người trong tháng: +1 điểm.
// Chỉ xếp hạng người có điểm trong tháng đang xem.

interface Activity { time: string; name: string; reason?: string; points?: number }

// "Date(2026,4,19,20,53,0)" (tháng tính từ 0)
function parseDate(a: Activity): Date | null {
  const m = String(a.time ?? '').match(/^Date\((\d+),(\d+),(\d+)/);
  return m ? new Date(+m[1], +m[2], +m[3]) : null;
}

// Chuẩn hoá tên: gộp khoảng trắng, viết hoa chữ đầu mỗi từ ("Hà Văn chăn " → "Hà Văn Chăn")
const normName = (s: string) =>
  s.normalize('NFC').replace(/\s+/g, ' ').trim().split(' ')
    .map((w) => (w ? w[0].toLocaleUpperCase('vi') + w.slice(1).toLocaleLowerCase('vi') : w)).join(' ');

type Row = { name: string; points: number; plus: number; byCat: Record<string, number>; rank: number };

export default function CompetitionBoard() {
  const now = new Date();
  const [ym, setYm] = useState({ y: now.getFullYear(), m: now.getMonth() });
  const [acts, setActs] = useState<Activity[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = () => {
    setLoading(true); setError('');
    fetch('/api/competition-data')
      .then((r) => { if (!r.ok) throw new Error(); return r.json(); })
      .then((res: { items?: Activity[] }) => setActs(Array.isArray(res.items) ? res.items : []))
      .catch(() => setError('Không tải được dữ liệu thi đua. Thử lại sau.'))
      .finally(() => setLoading(false));
  };
  useEffect(load, []);

  const { rows, penaltyOnly } = useMemo<{ rows: Row[]; penaltyOnly: Row[] }>(() => {
    const map = new Map<string, Row>();
    for (const a of acts || []) {
      const d = parseDate(a);
      const who = normName(String(a.name || ''));
      if (!d || !who || d.getFullYear() !== ym.y || d.getMonth() !== ym.m) continue;
      const key = who.toLocaleLowerCase('vi');
      const r = map.get(key) || { name: who, points: 0, plus: 0, byCat: {}, rank: 0 };
      const pt = Number.isFinite(a.points) ? Number(a.points) : 1;
      r.points += pt;
      if (pt > 0) r.plus += pt;
      const why = a.reason || 'Khác';
      r.byCat[why] = (r.byCat[why] || 0) + pt;
      map.set(key, r);
    }
    // Chỉ xếp hạng người có điểm cộng trong tháng; điểm trừ tính vào tổng
    const list = [...map.values()].filter((r) => r.plus > 0).sort((a, b) => b.points - a.points || a.name.localeCompare(b.name, 'vi'));
    list.forEach((r, i) => { r.rank = i > 0 && r.points === list[i - 1].points ? list[i - 1].rank : i + 1; });
    const penaltyOnly = [...map.values()].filter((r) => r.plus === 0 && r.points < 0).sort((a, b) => a.points - b.points || a.name.localeCompare(b.name, 'vi'));
    return { rows: list, penaltyOnly };
  }, [acts, ym]);

  // Tháng gần nhất có điểm (để gợi ý khi tháng đang xem trống)
  const latestWithData = useMemo(() => {
    let best: Date | null = null;
    for (const a of acts || []) { const d = parseDate(a); if (d && a.name && (!best || d > best)) best = d; }
    return best;
  }, [acts]);

  const move = (k: number) => setYm(({ y, m }) => { const d = new Date(y, m + k, 1); return { y: d.getFullYear(), m: d.getMonth() }; });
  const isFuture = ym.y > now.getFullYear() || (ym.y === now.getFullYear() && ym.m >= now.getMonth());
  const top = rows.slice(0, 3);
  const maxPts = rows[0]?.points || 1;
  const MEDAL = ['#d4a017', '#9aa4ad', '#b8733a'];

  return (
    <section data-reveal className="steep-card p-5 sm:p-6 mt-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="flex items-center gap-2 text-[12px] font-semibold uppercase tracking-[0.14em] text-brand-700"><Trophy size={14} /> Thi đua cá nhân</p>
          <h3 className="mt-1 text-[22px] text-ink-black leading-snug" style={{ fontWeight: 520 }}>Bảng xếp hạng tháng {ym.m + 1}/{ym.y}</h3>
          <p className="mt-1 text-[13px] text-ink-500">Mỗi hoạt động trong tháng (phong trào diệt chuột, phát hiện tồn tại/điểm không phù hợp): <b className="text-ink-800">+1 điểm</b>. Có tên trong báo cáo vi phạm PCT, LCT của tháng: <b className="text-red-700">−5 điểm</b>. Chỉ xếp hạng cá nhân có điểm cộng.</p>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={() => move(-1)} className="w-9 h-9 flex items-center justify-center border border-ink-200 rounded-md hover:bg-ink-50" aria-label="Tháng trước"><ChevronLeft size={18} /></button>
          <button onClick={() => move(1)} disabled={isFuture} className="w-9 h-9 flex items-center justify-center border border-ink-200 rounded-md hover:bg-ink-50 disabled:opacity-30" aria-label="Tháng sau"><ChevronRight size={18} /></button>
          <button onClick={load} className="w-9 h-9 flex items-center justify-center rounded-md text-ink-400 hover:text-ink-900 hover:bg-ink-50" aria-label="Làm mới"><RefreshCw size={16} className={loading ? 'animate-spin' : ''} /></button>
        </div>
      </div>

      {error ? (
        <p className="mt-6 py-8 text-center text-[14px] text-red-600">{error}</p>
      ) : loading && !acts ? (
        <div className="mt-6 grid sm:grid-cols-3 gap-3">{[0, 1, 2].map((i) => <div key={i} className="h-28 rounded-lg bg-ink-100 animate-pulse" />)}</div>
      ) : rows.length === 0 ? (
        <div className="mt-6 py-10 text-center border border-dashed border-ink-200 rounded-lg">
          <p className="text-[14px] text-ink-500">Tháng {ym.m + 1}/{ym.y} chưa có cá nhân nào có điểm.</p>
          {latestWithData && (latestWithData.getFullYear() !== ym.y || latestWithData.getMonth() !== ym.m) && (
            <button onClick={() => setYm({ y: latestWithData.getFullYear(), m: latestWithData.getMonth() })} className="mt-3 px-3 h-8 text-[12.5px] font-semibold border border-ink-900 rounded-md hover:bg-ink-900 hover:text-white">
              Xem tháng {latestWithData.getMonth() + 1}/{latestWithData.getFullYear()}
            </button>
          )}
        </div>
      ) : (
        <>
          {/* Top 3 */}
          <div className="mt-6 grid sm:grid-cols-3 gap-3">
            {top.map((r) => (
              <div key={r.name} className={cn('rounded-lg border p-4 flex items-center gap-3', r.rank === 1 ? 'border-ink-900 bg-ink-900 text-white' : 'border-ink-200 bg-white')}>
                <span className="w-11 h-11 rounded-full flex items-center justify-center shrink-0" style={{ background: r.rank <= 3 ? MEDAL[r.rank - 1] : '#e5e9e8' }}>
                  <Medal size={20} className="text-white" />
                </span>
                <div className="min-w-0">
                  <p className={cn('text-[11px] font-semibold uppercase tracking-[0.12em]', r.rank === 1 ? 'text-white/60' : 'text-ink-400')}>Hạng {r.rank}</p>
                  <p className={cn('text-[16px] font-semibold truncate', r.rank === 1 ? 'text-white' : 'text-ink-900')}>{r.name}</p>
                  <p className={cn('text-[13px]', r.rank === 1 ? 'text-white/80' : 'text-ink-500')}><b className={r.rank === 1 ? 'text-white' : 'text-ink-900'}>{r.points}</b> điểm</p>
                </div>
              </div>
            ))}
          </div>

          {/* Toàn bộ bảng */}
          <div className="mt-5 overflow-x-auto">
            <table className="w-full text-[14px]">
              <thead>
                <tr className="text-left text-[11.5px] uppercase tracking-[0.1em] text-ink-400 border-b border-ink-200">
                  <th className="py-2 pr-3 w-14 font-semibold">Hạng</th>
                  <th className="py-2 pr-3 font-semibold whitespace-nowrap">Cá nhân</th>
                  <th className="py-2 pr-3 font-semibold hidden sm:table-cell">Lý do</th>
                  <th className="py-2 font-semibold text-right sm:w-40">Điểm</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.name} className="border-b border-ink-100 last:border-0">
                    <td className="py-2.5 pr-3 font-bold text-ink-800">{r.rank}</td>
                    <td className="py-2.5 pr-3 text-ink-900 whitespace-nowrap">{r.name}</td>
                    <td className="py-2.5 pr-3 hidden sm:table-cell">
                      <div className="flex flex-wrap gap-1">
                        {(Object.entries(r.byCat) as [string, number][]).map(([c, n]) => (
                          <span key={c} className={cn('px-2 py-0.5 rounded-full text-[11.5px]', n < 0 ? 'bg-red-50 text-red-700' : 'bg-ink-100 text-ink-600')}>{c} · {n > 0 ? `+${n}` : n}</span>
                        ))}
                      </div>
                    </td>
                    <td className="py-2.5">
                      <div className="flex items-center justify-end gap-2">
                        <div className="w-12 sm:w-24 h-2 rounded-full bg-ink-100 overflow-hidden">
                          <div className="h-full rounded-full bg-brand-600" style={{ width: `${(r.points / maxPts) * 100}%` }} />
                        </div>
                        <span className="w-7 text-right font-bold text-ink-900 tabular-nums">{r.points}</span>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
      {!error && acts && penaltyOnly.length > 0 && (
        <div className="mt-5 rounded-lg border border-red-200 bg-red-50/60 p-4">
          <p className="text-[13px] font-semibold text-red-800">Bị trừ điểm trong tháng — chưa được xếp hạng vì không có điểm cộng</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {penaltyOnly.map((r) => (
              <span key={r.name} className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-white border border-red-200 text-[12.5px] text-ink-800">
                {r.name} <b className="text-red-700">{r.points}</b>
              </span>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
