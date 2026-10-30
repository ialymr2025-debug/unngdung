// Sản lượng tháng (mặc định tháng mới nhất, chọn được tháng khác) so với CHỈ TIÊU THÁNG do quản trị viên nhập tay.
// Chỉ tiêu là CHUNG cho 2 nhà máy. Dạng thanh tiến độ (bullet):
//   thanh = lũy kế tháng (Ialy + Ialy MR xếp chồng); nền = chỉ tiêu.
//   Chưa đạt: bình quân ngày còn lại phải phát = (chỉ tiêu − lũy kế) ÷ số ngày còn lại → phát thiếu thì mức này tự tăng.
// Chỉ tiêu lưu ở bảng settings (id "target-yyyy-mm", cột url = JSON {total}); chỉ admin ghi được (RLS).
import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { Pencil, Target } from 'lucide-react';
import { db, doc, onSnapshot, serverTimestamp, setDoc } from '../lib/fireshim';
import { useAuthUser, useIsAdmin } from '../hooks/useAuth';
import { cn } from '../lib/utils';

type DayRow = { day: number; ialy: number; mr: number };
type Targets = { total: number };

const C_IALY = '#1566b8';
const C_MR = '#e07d00';
const fmt = (v: number) => v.toLocaleString('vi-VN', { maximumFractionDigits: 1 });
const parseNum = (s: string) => Math.max(0, Number(s.replace(/\./g, '').replace(',', '.')) || 0);

export function MonthTargetChart({ idPrefix = '' }: { idPrefix?: string }) {
  const { user } = useAuthUser();
  const isAdmin = useIsAdmin(user);
  const [want, setWant] = useState(''); // tháng người dùng chọn ('' = tháng mới nhất)
  const [month, setMonth] = useState('');
  const [months, setMonths] = useState<string[]>([]);
  const [days, setDays] = useState<DayRow[]>([]);
  const [latestDay, setLatestDay] = useState(0);
  const [error, setError] = useState('');
  const [targets, setTargets] = useState<Targets | null>(null);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let off = false;
    setEditing(false);
    fetch(`/api/production-month${want ? `?month=${want}` : ''}`)
      .then(async (r) => { const d = await r.json(); if (!r.ok) throw new Error(d.error || 'Lỗi'); return d; })
      .then((d: { month: string; months?: string[]; days: DayRow[]; latestDay: number }) => {
        if (off) return;
        setMonth(d.month); setMonths(d.months || []); setDays(d.days || []); setLatestDay(d.latestDay || 0); setError('');
      })
      .catch((e) => { if (!off) setError(e instanceof Error ? e.message : 'Không tải được dữ liệu'); });
    return () => { off = true; };
  }, [want]);

  // Chỉ tiêu của tháng (theo dõi trực tiếp: admin sửa là mọi người thấy ngay)
  useEffect(() => {
    if (!month) return;
    setTargets(null);
    return onSnapshot(doc(db, 'settings', `target-${month}`), (snap) => {
      try {
        const v = snap.exists() ? JSON.parse(snap.data()?.url || 'null') : null;
        // Chỉ tiêu chung 2 nhà máy ({total}); bản lưu cũ dạng {ialy, mr} thì cộng lại.
        const total = v ? Number(v.total) || (Number(v.ialy) || 0) + (Number(v.mr) || 0) : 0;
        setTargets(total > 0 ? { total } : null);
      } catch { setTargets(null); }
    }, () => setTargets(null));
  }, [month]);

  const y = +month.slice(0, 4), m = +month.slice(5, 7);
  const daysInMonth = month ? new Date(y, m, 0).getDate() : 30;
  const remainDays = Math.max(0, daysInMonth - latestDay);
  const sumIaly = days.reduce((a, d) => a + d.ialy, 0);
  const sumMR = days.reduce((a, d) => a + d.mr, 0);
  const target = targets?.total || 0;

  const startEdit = () => {
    setDraft(targets?.total ? String(targets.total) : '');
    setEditing(true);
  };
  const save = async () => {
    setSaving(true);
    try {
      await setDoc(doc(db, 'settings', `target-${month}`), { url: JSON.stringify({ total: parseNum(draft) }), updatedAt: serverTimestamp() }, { merge: true });
      setEditing(false);
    } catch (e) {
      alert('Không lưu được chỉ tiêu: ' + (e instanceof Error ? e.message : ''));
    } finally {
      setSaving(false);
    }
  };

  const monthLabel = month ? `${m}/${y}` : '';
  // Các tháng có số liệu + các tháng còn lại tới hết năm (để nhập trước chỉ tiêu tháng 11, 12…)
  const options = (() => {
    const last = months[months.length - 1] || month;
    if (!last) return months;
    const ly = +last.slice(0, 4);
    const future = Array.from({ length: 12 - +last.slice(5, 7) }, (_, i) => `${ly}-${String(+last.slice(5, 7) + i + 1).padStart(2, '0')}`);
    return [...months, ...future];
  })();
  return (
    <motion.div
      id={`${idPrefix}chart-month-target`}
      initial={{ opacity: 0, y: 26, scale: 0.985 }}
      whileInView={{ opacity: 1, y: 0, scale: 1 }}
      viewport={{ once: true, margin: '0px 0px -60px 0px' }}
      transition={{ duration: 0.52, ease: [0.16, 1, 0.3, 1], delay: 0.1 }}
      className="p-4 sm:p-8 bg-white rounded-lg border border-ink-200 shadow-sm flex flex-col col-span-1 @4xl:col-span-2 overflow-hidden hover-card"
    >
      <div className="flex flex-wrap justify-between items-start gap-3 mb-5">
        <div>
          <h3 className="text-xl font-black text-slate-900 tracking-tighter leading-none">Sản lượng tháng {monthLabel}</h3>
          <p className="text-sm text-slate-500 font-medium mt-1">
            Đơn vị: MWh{latestDay ? ` · số liệu đến ngày ${latestDay}/${m}` : ''}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select value={month} onChange={(e) => setWant(e.target.value)} disabled={!options.length} aria-label="Chọn tháng"
            className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-1.5 text-sm font-bold text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500/20 cursor-pointer">
            {!months.length && month && <option value={month}>Tháng {monthLabel}</option>}
            {options.slice().reverse().map((mo) => <option key={mo} value={mo}>Tháng {+mo.slice(5, 7)}/{mo.slice(0, 4)}{months.includes(mo) ? '' : ' (chưa có số liệu)'}</option>)}
          </select>
          {isAdmin && month && !editing && (
            <button type="button" onClick={startEdit}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 text-sm font-bold text-blue-700 hover:bg-blue-50">
              {targets ? <Pencil size={14} /> : <Target size={14} />}{targets ? 'Sửa chỉ tiêu' : 'Nhập chỉ tiêu'}
            </button>
          )}
        </div>
      </div>

      {editing && (
        <div className="mb-5 p-4 rounded-lg border border-blue-200 bg-blue-50/50 flex flex-wrap items-end gap-3">
          <p className="w-full text-sm font-bold text-slate-700">Chỉ tiêu tháng {monthLabel} (MWh)</p>
          <label className="flex flex-col gap-1 text-xs font-bold text-slate-500">
            Chỉ tiêu chung Ialy + Ialy MR
            <input inputMode="decimal" value={draft} onChange={(e) => setDraft(e.target.value)} autoFocus
              className="w-48 px-3 py-2 rounded-md border border-slate-300 bg-white text-sm text-slate-900 outline-none focus:border-blue-500" placeholder="vd 320000" />
          </label>
          <button type="button" onClick={save} disabled={saving} className="px-4 py-2 rounded-md bg-blue-700 text-white text-sm font-bold hover:bg-blue-800 disabled:opacity-60">{saving ? 'Đang lưu…' : 'Lưu'}</button>
          <button type="button" onClick={() => setEditing(false)} className="px-4 py-2 rounded-md border border-slate-300 text-sm font-bold text-slate-600 hover:bg-white">Huỷ</button>
        </div>
      )}

      {error ? (
        <p className="text-sm text-red-600 py-10 text-center">{error}</p>
      ) : (
        <div className="flex flex-col gap-6">
          {!targets && (
            <p className="text-sm text-slate-500">Chưa có chỉ tiêu tháng {monthLabel} nên chưa tính được % hoàn thành{isAdmin ? ' — bấm “Nhập chỉ tiêu” để nhập.' : '.'}</p>
          )}
          <TargetBar ialy={sumIaly} mr={sumMR} target={target} daysInMonth={daysInMonth} latestDay={latestDay} remainDays={remainDays} />
        </div>
      )}
    </motion.div>
  );
}

/** Một thanh tiến độ chung: Ialy + Ialy MR xếp chồng trên nền chỉ tiêu tháng.
 *  Chưa đạt thì ghi bình quân các ngày còn lại phải phát = (chỉ tiêu − lũy kế) ÷ số ngày còn lại. */
function TargetBar({ ialy, mr, target, daysInMonth, latestDay, remainDays }: {
  ialy: number; mr: number; target: number; daysInMonth: number; latestDay: number; remainDays: number;
}) {
  const cum = ialy + mr;
  const has = target > 0;
  const scale = Math.max(target, cum, 1);
  const pct = has ? (cum / target) * 100 : 0;
  const remain = Math.max(0, target - cum);
  const needDays = latestDay === 0 ? daysInMonth : remainDays;
  const needAvg = needDays > 0 ? remain / needDays : 0;
  const w = (v: number) => `${Math.min(100, (v / scale) * 100)}%`;

  return (
    <div>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 mb-2">
        <p className="text-[15px] font-black text-slate-900">Lũy kế 2 nhà máy</p>
        <p className="text-sm text-slate-600">
          <b className="text-slate-900 text-[16px]">{fmt(cum)}</b>{has ? <> / {fmt(target)} MWh · <b className="text-[16px] text-blue-700">{fmt(pct)}%</b></> : ' MWh'}
        </p>
      </div>
      <div className="relative w-full h-8 rounded-md bg-slate-100 overflow-hidden">
        <motion.div className="absolute inset-y-0 left-0 flex" initial={{ width: 0 }} animate={{ width: w(cum) }} transition={{ duration: 0.9, ease: [0.16, 1, 0.3, 1] }}>
          <div className="h-full" style={{ width: cum ? `${(ialy / cum) * 100}%` : 0, background: C_IALY }} />
          <div className="h-full border-l-2 border-white" style={{ width: cum ? `${(mr / cum) * 100}%` : 0, background: C_MR }} />
        </motion.div>
      </div>
      <div className="flex flex-wrap gap-x-5 gap-y-1 mt-2 text-xs font-bold text-slate-600">
        <span className="flex items-center gap-1.5"><i className="w-3 h-3 rounded-sm" style={{ background: C_IALY }} />Ialy {fmt(ialy)} MWh</span>
        <span className="flex items-center gap-1.5"><i className="w-3 h-3 rounded-sm" style={{ background: C_MR }} />Ialy MR {fmt(mr)} MWh</span>
      </div>
      {has && (
        <p className="mt-3 text-[13.5px] text-slate-600">
          {remain <= 0
            ? <>Bình quân {needDays} ngày còn lại phải phát <b className="text-slate-900 text-[15px]">0 MWh/ngày</b>
                <span className="font-bold text-emerald-700"> · đã đạt chỉ tiêu tháng (vượt {fmt(cum - target)} MWh)</span></>
            : needDays === 0
            ? <span className="font-bold text-red-700">Chưa đạt chỉ tiêu tháng · thiếu {fmt(remain)} MWh</span>
            : <>Bình quân {needDays} ngày còn lại phải phát <b className="text-slate-900 text-[15px]">{fmt(needAvg)} MWh/ngày</b>
                <span className="text-slate-500"> · còn thiếu {fmt(remain)} MWh</span></>}
        </p>
      )}
    </div>
  );
}
