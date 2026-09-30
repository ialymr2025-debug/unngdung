import React, { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, X, CalendarDays, Phone, FileText, Pencil, Save } from 'lucide-react';
import { cn } from '../lib/utils';
import { supabase } from '../lib/supabase';

// Chu kỳ đảo ca 5 ngày: SHIFTS[kíp][ngày trong chu kỳ], mốc 01/10/2025.
// Đã đối chiếu khớp với "Lịch trực ca vận hành Quý 3 năm 2026" (Số 943/VHIALY).
export const SHIFTS = [
  ['N', 'C', 'O', 'K', 'O'],
  ['K', 'O', 'N', 'C', 'O'],
  ['C', 'O', 'K', 'O', 'N'],
  ['O', 'N', 'C', 'O', 'K'],
  ['O', 'K', 'O', 'N', 'C'],
] as const;
export const BASE_DATE = new Date(2025, 9, 1);

type Shift = 'N' | 'C' | 'K' | 'O';

const SHIFT_INFO: Record<Shift, { name: string; time: string; cls: string }> = {
  N: { name: 'Ca Ngày', time: '08h00 – 16h00', cls: 'bg-amber-100 text-amber-800' },
  C: { name: 'Ca Chiều', time: '16h00 – 22h30', cls: 'bg-sky-100 text-sky-800' },
  K: { name: 'Ca Khuya', time: '22h30 hôm trước – 08h00', cls: 'bg-indigo-600 text-white' },
  O: { name: 'Nghỉ', time: '', cls: 'text-ink-300' },
};

export interface Leader { kip: number; name: string; phone: string }

// Giá trị mặc định khi chưa có bảng shift_leaders trên DB.
export const LEADERS: Leader[] = [
  { kip: 1, name: 'Nguyễn Tiến Danh', phone: '0915768271' },
  { kip: 2, name: 'Tạ Văn Hà', phone: '0914148610' },
  { kip: 3, name: 'Nguyễn Văn Trường', phone: '01689443369' },
  { kip: 4, name: 'Bùi Chí Thanh', phone: '0914228684' },
  { kip: 5, name: 'Hoàng Tấn Hùng', phone: '0912199903' },
];

// Đọc danh bạ trưởng ca đã lưu (bảng settings, id 'shift_leaders'); null nếu chưa có.
export async function fetchLeaders(): Promise<Leader[] | null> {
  const { data, error } = await supabase.from('settings').select('url').eq('id', 'shift_leaders').maybeSingle();
  if (error || !data?.url) return null;
  try {
    const arr = JSON.parse(data.url);
    if (!Array.isArray(arr)) return null;
    return LEADERS.map((d) => {
      const r = arr.find((x: any) => x && x.kip === d.kip);
      return r && typeof r.name === 'string' && typeof r.phone === 'string'
        ? { kip: d.kip, name: r.name.slice(0, 60), phone: r.phone.slice(0, 15) }
        : d;
    });
  } catch { return null; }
}

export const DOW = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];

export function shiftOf(kipIdx: number, d: Date): Shift {
  const a = Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
  const b = Date.UTC(BASE_DATE.getFullYear(), BASE_DATE.getMonth(), BASE_DATE.getDate());
  const days = Math.round((a - b) / 86400000);
  return SHIFTS[kipIdx][((days % 5) + 5) % 5] as Shift;
}

// ---- Âm lịch Việt Nam (thuật toán Hồ Ngọc Đức, múi giờ +7) ----
const TZ = 7;
function jdFromDate(dd: number, mm: number, yy: number) {
  const a = Math.floor((14 - mm) / 12), y = yy + 4800 - a, m = mm + 12 * a - 3;
  return dd + Math.floor((153 * m + 2) / 5) + 365 * y + Math.floor(y / 4) - Math.floor(y / 100) + Math.floor(y / 400) - 32045;
}
function newMoon(k: number) {
  const T = k / 1236.85, T2 = T * T, T3 = T2 * T, dr = Math.PI / 180;
  let Jd1 = 2415020.75933 + 29.53058868 * k + 0.0001178 * T2 - 0.000000155 * T3;
  Jd1 += 0.00033 * Math.sin((166.56 + 132.87 * T - 0.009173 * T2) * dr);
  const M = 359.2242 + 29.10535608 * k - 0.0000333 * T2 - 0.00000347 * T3;
  const Mpr = 306.0253 + 385.81691806 * k + 0.0107306 * T2 + 0.00001236 * T3;
  const F = 21.2964 + 390.67050646 * k - 0.0016528 * T2 - 0.00000239 * T3;
  let C1 = (0.1734 - 0.000393 * T) * Math.sin(M * dr) + 0.0021 * Math.sin(2 * dr * M);
  C1 = C1 - 0.4068 * Math.sin(Mpr * dr) + 0.0161 * Math.sin(dr * 2 * Mpr) - 0.0004 * Math.sin(dr * 3 * Mpr);
  C1 = C1 + 0.0104 * Math.sin(dr * 2 * F) - 0.0051 * Math.sin(dr * (M + Mpr)) - 0.0074 * Math.sin(dr * (M - Mpr));
  C1 = C1 + 0.0004 * Math.sin(dr * (2 * F + M)) - 0.0004 * Math.sin(dr * (2 * F - M)) - 0.0006 * Math.sin(dr * (2 * F + Mpr));
  C1 = C1 + 0.001 * Math.sin(dr * (2 * F - Mpr)) + 0.0005 * Math.sin(dr * (2 * Mpr + M));
  const deltat = T < -11 ? 0.001 + 0.000839 * T + 0.0002261 * T2 - 0.00000845 * T3 - 0.000000081 * T * T3 : -0.000278 + 0.000265 * T + 0.000262 * T2;
  return Jd1 + C1 - deltat;
}
function sunLong(jdn: number) {
  const T = (jdn - 2451545.0) / 36525, T2 = T * T, dr = Math.PI / 180;
  const M = 357.5291 + 35999.0503 * T - 0.0001559 * T2 - 0.00000048 * T * T2;
  const L0 = 280.46645 + 36000.76983 * T + 0.0003032 * T2;
  let DL = (1.9146 - 0.004817 * T - 0.000014 * T2) * Math.sin(dr * M);
  DL += (0.019993 - 0.000101 * T) * Math.sin(dr * 2 * M) + 0.00029 * Math.sin(dr * 3 * M);
  let L = (L0 + DL) * dr;
  L = L - Math.PI * 2 * Math.floor(L / (Math.PI * 2));
  return L;
}
const getNewMoonDay = (k: number) => Math.floor(newMoon(k) + 0.5 + TZ / 24);
const getSunLongitude = (d: number) => Math.floor((sunLong(d - 0.5 - TZ / 24) / Math.PI) * 6);
function getLunarMonth11(yy: number) {
  const off = jdFromDate(31, 12, yy) - 2415021;
  const k = Math.floor(off / 29.530588853);
  let nm = getNewMoonDay(k);
  if (getSunLongitude(nm) >= 9) nm = getNewMoonDay(k - 1);
  return nm;
}
function getLeapMonthOffset(a11: number) {
  const k = Math.floor((a11 - 2415021.076998695) / 29.530588853 + 0.5);
  let last = 0, i = 1, arc = getSunLongitude(getNewMoonDay(k + i));
  do { last = arc; i++; arc = getSunLongitude(getNewMoonDay(k + i)); } while (arc !== last && i < 14);
  return i - 1;
}
export function toLunar(dd: number, mm: number, yy: number): { day: number; month: number } {
  const dayNumber = jdFromDate(dd, mm, yy);
  const k = Math.floor((dayNumber - 2415021.076998695) / 29.530588853);
  let monthStart = getNewMoonDay(k + 1);
  if (monthStart > dayNumber) monthStart = getNewMoonDay(k);
  let a11 = getLunarMonth11(yy), b11 = a11;
  if (a11 >= monthStart) a11 = getLunarMonth11(yy - 1); else b11 = getLunarMonth11(yy + 1);
  const day = dayNumber - monthStart + 1;
  const diff = Math.floor((monthStart - a11) / 29);
  let month = diff + 11;
  if (b11 - a11 > 365) {
    const leap = getLeapMonthOffset(a11);
    if (diff >= leap) month = diff + 10;
  }
  if (month > 12) month -= 12;
  return { day, month };
}

// Ngày nghỉ lễ (không tính công thường): dương lịch cố định + Giỗ Tổ, Tết âm lịch.
export function isHoliday(d: Date) {
  const dm = `${d.getDate()}/${d.getMonth() + 1}`;
  if (['1/1', '30/4', '1/5', '1/9', '2/9'].includes(dm)) return true;
  const l = toLunar(d.getDate(), d.getMonth() + 1, d.getFullYear());
  if (l.month === 3 && l.day === 10) return true;
  if (l.month === 1 && l.day <= 3) return true;
  const next = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1);
  const ln = toLunar(next.getDate(), next.getMonth() + 1, next.getFullYear());
  return ln.month === 1 && ln.day === 1; // 30 (hoặc 29) Tết
}

const sameDay = (a: Date, b: Date) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

export default function ShiftSchedule({ onClose }: { onClose: () => void }) {
  const today = new Date();
  const [ym, setYm] = useState({ y: today.getFullYear(), m: today.getMonth() });
  const [focusKip, setFocusKip] = useState<number | null>(null);

  // Danh bạ trưởng ca: lưu trong bảng settings sẵn có (id 'shift_leaders',
  // cột url chứa JSON) — mọi người đọc, chỉ admin ghi (RLS settings_write).
  const [leaders, setLeaders] = useState<Leader[]>(LEADERS);
  const [canEdit, setCanEdit] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<Leader[]>(LEADERS);
  const [saving, setSaving] = useState(false);
  const [editErr, setEditErr] = useState('');

  useEffect(() => {
    let alive = true;
    fetchLeaders().then((l) => { if (alive && l) setLeaders(l); });
    supabase.rpc('is_admin').then(({ data }) => { if (alive) setCanEdit(data === true); });
    return () => { alive = false; };
  }, []);

  const startEdit = () => { setDraft(leaders.map((l) => ({ ...l }))); setEditErr(''); setEditing(true); };
  const saveLeaders = async () => {
    const rows = draft.map((l) => ({ kip: l.kip, name: l.name.trim(), phone: l.phone.replace(/\s+/g, '') }));
    for (const r of rows) {
      if (!r.name || r.name.length > 60) return setEditErr(`Kíp ${r.kip}: tên trưởng ca không hợp lệ (1–60 ký tự).`);
      if (!/^[0-9.+]{8,15}$/.test(r.phone)) return setEditErr(`Kíp ${r.kip}: số điện thoại không hợp lệ.`);
    }
    setSaving(true); setEditErr('');
    const { error } = await supabase.from('settings').upsert(
      { id: 'shift_leaders', url: JSON.stringify(rows), updatedAt: new Date().toISOString() },
      { onConflict: 'id' },
    );
    setSaving(false);
    if (error) { setEditErr('Không lưu được: ' + error.message); return; }
    setLeaders(rows);
    setEditing(false);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const days = useMemo(() => {
    const n = new Date(ym.y, ym.m + 1, 0).getDate();
    return Array.from({ length: n }, (_, i) => {
      const d = new Date(ym.y, ym.m, i + 1);
      const al = toLunar(i + 1, ym.m + 1, ym.y);
      return { d, dow: d.getDay(), al: al.day === 1 ? `${al.day}/${al.month}` : String(al.day) };
    });
  }, [ym]);


  // Lịch quý được ban hành trước → xuất quý KẾ TIẾP so với tháng đang xem
  // (đang xem tháng 10–12/2026 → Quý 1/2027). Không lùi về trước quý kế tiếp
  // của hôm nay (quý hiện tại đã ban hành rồi).
  const target = (() => {
    const idx = (y: number, m: number) => y * 4 + Math.floor(m / 3);
    const next = idx(today.getFullYear(), today.getMonth()) + 1;
    const t = Math.max(next, idx(ym.y, ym.m) + 1);
    return { y: Math.floor(t / 4), q: (t % 4) + 1 };
  })();

  const move = (delta: number) => setYm(({ y, m }) => {
    const d = new Date(y, m + delta, 1);
    return { y: d.getFullYear(), m: d.getMonth() };
  });

  return (
    <div className="fixed inset-0 z-[400] flex items-center justify-center p-2 sm:p-6">
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose} />
      <div className="relative w-full max-w-[1400px] max-h-full flex flex-col bg-white rounded-xl shadow-2xl overflow-hidden">
        {/* Đầu */}
        <div className="flex items-center justify-between gap-3 px-5 py-4 bg-black text-white">
          <div className="flex items-center gap-3 min-w-0">
            <CalendarDays size={20} className="shrink-0" />
            <div className="min-w-0">
              <h3 className="text-white text-[15px] sm:text-[17px] font-bold uppercase tracking-[0.12em] truncate">Bảng phân ca trực vận hành</h3>
              <p className="text-[11.5px] text-white/60">Chu kỳ 5 ngày · Kíp 1 – Kíp 5 · Tính tự động theo lịch đảo ca</p>
            </div>
          </div>
          <button onClick={onClose} className="w-9 h-9 flex items-center justify-center rounded-md hover:bg-white/10" aria-label="Đóng">
            <X size={20} />
          </button>
        </div>

        <div className="overflow-y-auto p-4 sm:p-6 space-y-5">
          {/* Danh bạ 5 trưởng ca */}
          <div>
            <div className="flex items-center justify-between gap-3 mb-2">
              <p className="text-[11px] font-bold tracking-[0.18em] text-ink-400">TRƯỞNG CA 5 KÍP</p>
              {canEdit && !editing && (
                <button onClick={startEdit} className="inline-flex items-center gap-1.5 px-2.5 h-7 text-[12px] font-semibold border border-ink-200 rounded-md text-ink-600 hover:border-ink-900 hover:text-ink-900">
                  <Pencil size={13} /> Sửa
                </button>
              )}
              {editing && (
                <div className="flex items-center gap-2">
                  <button onClick={() => setEditing(false)} disabled={saving} className="px-3 h-7 text-[12px] font-semibold border border-ink-200 rounded-md text-ink-600 hover:bg-ink-50">Huỷ</button>
                  <button onClick={saveLeaders} disabled={saving} className="inline-flex items-center gap-1.5 px-3 h-7 text-[12px] font-semibold rounded-md bg-ink-900 text-white hover:bg-black disabled:opacity-60">
                    <Save size={13} /> {saving ? 'Đang lưu…' : 'Lưu'}
                  </button>
                </div>
              )}
            </div>
            {editErr && <p className="mb-2 text-[13px] text-red-600">{editErr}</p>}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2">
              {editing
                ? draft.map((ld, i) => (
                    <div key={ld.kip} className="border border-ink-900 rounded-lg px-3 py-2.5 space-y-1.5">
                      <span className="block text-[12px] font-semibold text-ink-500">Kíp {ld.kip}</span>
                      <input
                        value={ld.name}
                        maxLength={60}
                        onChange={(e) => setDraft((d) => d.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))}
                        placeholder="Họ tên trưởng ca"
                        className="w-full h-8 px-2 text-[13.5px] border border-ink-200 rounded-md focus:outline-none focus:border-ink-900"
                      />
                      <input
                        value={ld.phone}
                        maxLength={15}
                        inputMode="tel"
                        onChange={(e) => setDraft((d) => d.map((x, j) => (j === i ? { ...x, phone: e.target.value } : x)))}
                        placeholder="Số điện thoại"
                        className="w-full h-8 px-2 text-[13.5px] border border-ink-200 rounded-md focus:outline-none focus:border-ink-900"
                      />
                    </div>
                  ))
                : leaders.map((ld, k) => {
                const s = shiftOf(k, today);
                return (
                  <a
                    key={ld.kip}
                    href={`tel:${ld.phone}`}
                    className="flex items-center gap-3 border border-ink-200 rounded-lg px-3 py-2.5 hover:border-ink-900 transition-colors"
                    title={`Gọi TC ${ld.name}`}
                  >
                    <span className={cn('w-8 h-8 rounded-md flex items-center justify-center text-[14px] font-extrabold shrink-0', s === 'O' ? 'border border-ink-200 text-ink-300' : SHIFT_INFO[s].cls)} title={`Hôm nay: ${SHIFT_INFO[s].name}`}>{s}</span>
                    <span className="min-w-0">
                      <span className="block text-[12px] text-ink-400">Kíp {ld.kip}</span>
                      <span className="block text-[14px] font-semibold text-ink-900 truncate">{ld.name}</span>
                      <span className="flex items-center gap-1 text-[13px] text-brand-700"><Phone size={12} /> {ld.phone}</span>
                    </span>
                  </a>
                );
              })}
            </div>
          </div>

          {/* Điều khiển tháng + lọc kíp */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <button onClick={() => move(-1)} className="w-9 h-9 flex items-center justify-center border border-ink-200 rounded-md hover:bg-ink-50" aria-label="Tháng trước"><ChevronLeft size={18} /></button>
              <span className="min-w-[150px] text-center text-[16px] font-bold uppercase tracking-[0.08em] text-ink-900">Tháng {ym.m + 1} / {ym.y}</span>
              <button onClick={() => move(1)} className="w-9 h-9 flex items-center justify-center border border-ink-200 rounded-md hover:bg-ink-50" aria-label="Tháng sau"><ChevronRight size={18} /></button>
              <button onClick={() => setYm({ y: today.getFullYear(), m: today.getMonth() })} className="ml-1 px-3 h-9 text-[12px] font-semibold uppercase tracking-[0.1em] border border-ink-900 rounded-md hover:bg-ink-900 hover:text-white transition-colors">Hôm nay</button>
              <button
                onClick={() => import('../services/shiftDocx').then((m) => m.exportQuarterDocx(target.y, target.q, leaders)).catch((e) => alert('Không xuất được file Word: ' + (e?.message || e)))}
                className="inline-flex items-center gap-1.5 px-3 h-9 text-[12px] font-semibold uppercase tracking-[0.1em] bg-[#185abd] text-white rounded-md hover:bg-[#124a9c] transition-colors"
                title="Tải file Word lịch cả quý theo mẫu văn bản (không có ảnh chữ ký)"
              >
                <FileText size={15} /> Word quý {target.q}/{target.y}
              </button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              <button onClick={() => setFocusKip(null)} className={cn('px-3 h-8 text-[12px] font-semibold rounded-full border', focusKip === null ? 'bg-ink-900 text-white border-ink-900' : 'border-ink-200 text-ink-600')}>Tất cả</button>
              {[0, 1, 2, 3, 4].map((k) => (
                <button key={k} onClick={() => setFocusKip(k)} className={cn('px-3 h-8 text-[12px] font-semibold rounded-full border', focusKip === k ? 'bg-ink-900 text-white border-ink-900' : 'border-ink-200 text-ink-600')}>Kíp {k + 1}</button>
              ))}
            </div>
          </div>

          {/* Bảng tháng */}
          <div className="overflow-x-auto border border-ink-200 rounded-lg">
            <table className="w-full border-collapse text-center text-[12.5px]">
              <thead>
                <tr className="bg-ink-50">
                  <th className="sticky left-0 z-10 bg-ink-50 px-3 py-1.5 text-left font-semibold text-ink-600 border-b border-ink-200">Thứ</th>
                  {days.map(({ d, dow }) => (
                    <th key={d.getDate()} className={cn('min-w-[32px] px-0.5 py-1.5 font-semibold border-b border-ink-200', dow === 0 || dow === 6 ? 'bg-ink-200/70 text-ink-800' : 'text-ink-600', sameDay(d, today) && '!bg-black !text-white')}>{DOW[dow]}</th>
                  ))}
                  <th className="px-2 py-1.5 font-semibold text-ink-600 border-b border-l border-ink-200 whitespace-nowrap">Số ca</th>
                </tr>
                <tr>
                  <th className="sticky left-0 z-10 bg-white px-3 py-1 text-left font-semibold text-ink-600 border-b border-ink-100">Ngày DL</th>
                  {days.map(({ d, dow }) => (
                    <th key={d.getDate()} className={cn('py-1 font-bold border-b border-ink-100', (dow === 0 || dow === 6) && 'bg-ink-100', sameDay(d, today) && '!bg-black !text-white')}>{d.getDate()}</th>
                  ))}
                  <th className="border-b border-l border-ink-100" />
                </tr>
                <tr>
                  <th className="sticky left-0 z-10 bg-white px-3 py-1 text-left font-normal italic text-ink-400 border-b border-ink-200">Ngày ÂL</th>
                  {days.map(({ d, dow, al }) => (
                    <th key={d.getDate()} className={cn('py-1 font-normal italic text-[11px] text-ink-400 border-b border-ink-200', (dow === 0 || dow === 6) && 'bg-ink-100', sameDay(d, today) && '!bg-black !text-white/80')}>{al}</th>
                  ))}
                  <th className="border-b border-l border-ink-200" />
                </tr>
              </thead>
              <tbody>
                {[0, 1, 2, 3, 4].map((k) => {
                  const row = days.map(({ d }) => shiftOf(k, d));
                  const worked = row.filter((s) => s !== 'O').length;
                  return (
                    <tr key={k} className={cn(focusKip !== null && focusKip !== k && 'opacity-25')}>
                      <td className="sticky left-0 z-10 bg-white px-3 py-2 text-left font-bold text-ink-800 whitespace-nowrap border-b border-ink-100">Kíp {k + 1}</td>
                      {row.map((s, i) => (
                        <td key={i} className={cn('p-0.5 border-b border-ink-100', sameDay(days[i].d, today) && 'bg-black/5')}>
                          <span className={cn('block rounded py-1 font-bold', SHIFT_INFO[s].cls)}>{s}</span>
                        </td>
                      ))}
                      <td className="px-2 font-bold text-ink-800 border-b border-l border-ink-100">{worked}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Chú thích */}
          <div className="flex flex-wrap gap-x-5 gap-y-2 text-[12.5px] text-ink-600">
            {(['N', 'C', 'K'] as Shift[]).map((s) => (
              <span key={s} className="inline-flex items-center gap-2">
                <span className={cn('w-6 h-6 rounded flex items-center justify-center font-bold', SHIFT_INFO[s].cls)}>{s}</span>
                {SHIFT_INFO[s].name}: {SHIFT_INFO[s].time}
              </span>
            ))}
            <span className="inline-flex items-center gap-2"><span className="w-6 h-6 rounded border border-ink-200 flex items-center justify-center font-bold text-ink-300">O</span>Nghỉ</span>
          </div>
          <p className="text-[12px] text-ink-400">
            Lịch tính tự động theo chu kỳ đảo ca. Ngày lễ/đổi ca đột xuất theo văn bản của Phân xưởng (VD: Số 943/VHIALY ngày 19/6/2026).
          </p>
        </div>
      </div>
    </div>
  );
}
