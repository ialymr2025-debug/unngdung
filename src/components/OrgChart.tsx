import React, { useEffect, useState } from 'react';
import { X, Network, Pencil, Save, Phone } from 'lucide-react';
import { cn } from '../lib/utils';
import { supabase } from '../lib/supabase';
import { LEADERS, fetchLeaders, shiftOf, type Leader } from './ShiftSchedule';

// Trưởng kíp của 5 kíp (theo thứ tự kíp 1 → 5).
const TRUONG_KIP = ['Nguyễn Lâm Tiến', 'Đỗ Văn Anh', 'Trịnh Xuân An', 'Tào Trọng Thi', 'Vũ Huy Hùng'];

// Sơ đồ nhân sự Phân xưởng Vận hành Ialy:
// Quản đốc → Phó Quản đốc → khối quản lý (03 QLKT + TKPX) và khối vận hành (5 kíp).
// Tên cán bộ quản lý lưu trong bảng settings (id 'org_chart', JSON) — admin sửa;
// tên trưởng ca 5 kíp dùng chung danh bạ với Bảng phân ca trực.

interface OrgNames { qd: string; pqd: string; qlkt: [string, string, string]; tkpx: string }
const DEFAULT_NAMES: OrgNames = {
  qd: 'Nguyễn Văn Nghị',
  pqd: 'Nguyễn Hoàng Phi',
  qlkt: ['Đỗ Thanh Phong', 'Trần Thanh Chương', 'Nguyễn Hùng'],
  tkpx: 'Nguyễn Thị Hiền',
};
const SHIFT_BADGE: Record<string, { label: string; cls: string }> = {
  N: { label: 'Ca Ngày', cls: 'bg-amber-100 text-amber-800' },
  C: { label: 'Ca Chiều', cls: 'bg-sky-100 text-sky-800' },
  K: { label: 'Ca Khuya', cls: 'bg-indigo-600 text-white' },
  O: { label: 'Nghỉ', cls: 'bg-ink-100 text-ink-500' },
  F: { label: 'Nghỉ phép', cls: 'bg-rose-100 text-rose-700' },
};

const clean = (v: unknown) => (typeof v === 'string' ? v.trim().slice(0, 60) : '');

// Mỗi khối một sắc: lãnh đạo (Quản đốc, Phó) xanh nhạt, khối kỹ thuật xanh nước, khối vận hành vàng cam.
// (sky/indigo trong dự án đã bị ép về xanh chính nên dùng mã màu trực tiếp.)
type Tone = 'lead' | 'deputy' | 'tech' | 'ops';
const TONE: Record<Tone, { card: string; role: string; name: string }> = {
  lead: { card: 'bg-brand-50 border-brand-300 shadow-sm', role: 'text-brand-600', name: 'text-brand-900' },
  deputy: { card: 'bg-brand-50 border-brand-300 shadow-sm', role: 'text-brand-600', name: 'text-brand-900' },
  tech: { card: 'bg-white border-[#bfe6f7] border-t-[3px] border-t-[#1ba3e0] shadow-sm', role: 'text-[#0b7cb0]', name: 'text-ink-900' },
  ops: { card: 'bg-white border-accent-200 border-t-[3px] border-t-accent-500 shadow-sm', role: 'text-accent-700', name: 'text-ink-900' },
};

interface PersonProps {
  role: string; name: string; tone: Tone; editing?: boolean; onChange?: (v: string) => void; extra?: React.ReactNode; compact?: boolean;
}
const PersonCard: React.FC<PersonProps> = ({ role, name, tone, editing, onChange, extra, compact }) => {
  const t = TONE[tone];
  return (
    <div className={cn('rounded-xl border px-4 py-3 min-w-0 text-center', t.card, compact && 'py-2.5')}>
      <div className="min-w-0 flex-1">
        <p className={cn('text-[11px] font-semibold uppercase tracking-[0.12em]', t.role)}>{role}</p>
        {editing ? (
          <input
            value={name}
            maxLength={60}
            onChange={(e) => onChange?.(e.target.value)}
            placeholder="Họ tên"
            className="mt-1 w-full h-8 px-2 text-center text-[14px] text-ink-900 bg-white border border-ink-300 rounded-md focus:outline-none focus:border-ink-900"
          />
        ) : (
          <p className={cn('text-[15px] font-semibold truncate', name ? t.name : 'text-ink-300 italic font-normal')}>
            {name || 'Chưa cập nhật'}
          </p>
        )}
        {extra}
      </div>
    </div>
  );
};

// Nhóm con có đường nối kiểu cây (desktop); mobile xếp lưới, không vẽ nhánh ngang.
function Branch({ title, count, cols, pill, children }: { title: string; count: string; cols: string; pill: string; children: React.ReactNode }) {
  return (
    <div className="relative">
      <div className="flex items-center justify-center gap-2 mb-4">
        <span className={cn('px-3 py-1 rounded-full text-[12px] font-semibold', pill)}>{title}</span>
        <span className="text-[12px] text-ink-400">{count}</span>
      </div>
      <div className={cn('grid gap-3 relative', cols)}>{children}</div>
    </div>
  );
}

const VLine = ({ h = 'h-6' }: { h?: string }) => <div className={cn('mx-auto w-0.5 bg-brand-200', h)} />;

export default function OrgChart({ onClose }: { onClose: () => void }) {
  const [names, setNames] = useState<OrgNames>(DEFAULT_NAMES);
  const [leaders, setLeaders] = useState<Leader[]>(LEADERS);
  const [meal, setMeal] = useState<Record<string, string | null>>({});
  useEffect(() => {
    const names = [...leaders.map((l) => l.name), ...TRUONG_KIP].join('|');
    fetch(`/api/leader-shifts?names=${encodeURIComponent(names)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => { if (d?.shifts) setMeal(d.shifts); })
      .catch(() => { /* lỗi thì dùng lịch kíp */ });
  }, [leaders]);
  // Ca thực tế theo lịch từng người trong Bảng cơm ca (N/C/K/O, F = nghỉ phép).
  // changed = khác lịch kíp: đổi ca, đi thay, nghỉ phép…
  const shiftFor = (name: string, kipIdx: number): { code: string; changed: boolean } => {
    const byKip = shiftOf(kipIdx, today);
    const v = meal[name];
    if (v === 'N' || v === 'C' || v === 'K' || v === 'O') return { code: v, changed: v !== byKip };
    if (v === 'F') return { code: 'F', changed: byKip !== 'O' }; // nghỉ phép
    if (v) return { code: 'O', changed: byKip !== 'O' }; // mã khác → nghỉ
    return { code: byKip, changed: false };
  };
  const [canEdit, setCanEdit] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<OrgNames>(DEFAULT_NAMES);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState('');
  const today = new Date();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  useEffect(() => {
    let alive = true;
    supabase.from('settings').select('url').eq('id', 'org_chart').maybeSingle().then(({ data }) => {
      if (!alive || !data?.url) return;
      try {
        const o = JSON.parse(data.url);
        const q = Array.isArray(o?.qlkt) ? o.qlkt : [];
        const D = DEFAULT_NAMES;
        setNames({
          qd: clean(o?.qd) || D.qd,
          pqd: clean(o?.pqd) || D.pqd,
          qlkt: [clean(q[0]) || D.qlkt[0], clean(q[1]) || D.qlkt[1], clean(q[2]) || D.qlkt[2]],
          tkpx: clean(o?.tkpx) || D.tkpx,
        });
      } catch { /* giữ mặc định */ }
    });
    fetchLeaders().then((l) => { if (alive && l) setLeaders(l); });
    supabase.rpc('is_admin').then(({ data }) => { if (alive) setCanEdit(data === true); });
    return () => { alive = false; };
  }, []);

  const view = editing ? draft : names;
  const set = (patch: Partial<OrgNames>) => setDraft((d) => ({ ...d, ...patch }));
  const setQ = (i: number, v: string) => setDraft((d) => { const q = [...d.qlkt] as OrgNames['qlkt']; q[i] = v; return { ...d, qlkt: q }; });

  const save = async () => {
    const out: OrgNames = { qd: clean(draft.qd), pqd: clean(draft.pqd), qlkt: draft.qlkt.map(clean) as OrgNames['qlkt'], tkpx: clean(draft.tkpx) };
    setSaving(true); setErr('');
    const { error } = await supabase.from('settings').upsert(
      { id: 'org_chart', url: JSON.stringify(out), updatedAt: new Date().toISOString() },
      { onConflict: 'id' },
    );
    setSaving(false);
    if (error) { setErr('Không lưu được: ' + error.message); return; }
    setNames(out); setEditing(false);
  };

  return (
    <div className="fixed inset-0 z-[400] flex items-center justify-center p-2 sm:p-6">
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose} />
      <div className="relative w-full max-w-[1200px] h-full max-h-[94vh] flex flex-col bg-[#f3f6fa] rounded-xl shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between gap-3 px-5 py-4 bg-gradient-to-br from-[#062f63] to-[#1566b8] text-white shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <Network size={20} className="shrink-0" />
            <div className="min-w-0">
              <h3 className="text-white text-[15px] sm:text-[17px] font-bold uppercase tracking-[0.12em] truncate">Cơ cấu tổ chức & nhân sự</h3>
              <p className="text-[11.5px] text-white/60 truncate">Phân xưởng Vận hành Ialy</p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {canEdit && !editing && (
              <button onClick={() => { setDraft(names); setErr(''); setEditing(true); }} className="inline-flex items-center gap-1.5 px-3 h-8 text-[12px] font-semibold border border-white/40 rounded-md hover:bg-white hover:text-brand-800">
                <Pencil size={13} /> Sửa tên
              </button>
            )}
            {editing && (
              <>
                <button onClick={() => setEditing(false)} disabled={saving} className="px-3 h-8 text-[12px] font-semibold border border-white/40 rounded-md hover:bg-white/10">Huỷ</button>
                <button onClick={save} disabled={saving} className="inline-flex items-center gap-1.5 px-3 h-8 text-[12px] font-semibold bg-white text-brand-800 rounded-md disabled:opacity-60">
                  <Save size={13} /> {saving ? 'Đang lưu…' : 'Lưu'}
                </button>
              </>
            )}
            <button onClick={onClose} className="w-9 h-9 flex items-center justify-center rounded-md hover:bg-white/10" aria-label="Đóng"><X size={20} /></button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4 sm:p-8">
          {err && <p className="mb-4 text-[13px] text-red-600">{err}</p>}

          {/* Cấp lãnh đạo */}
          <div className="max-w-[320px] mx-auto">
            <PersonCard role="Quản đốc" name={view.qd} tone="lead" editing={editing} onChange={(v) => set({ qd: v })} />
          </div>
          <VLine />
          <div className="max-w-[320px] mx-auto">
            <PersonCard role="Phó Quản đốc" name={view.pqd} tone="deputy" editing={editing} onChange={(v) => set({ pqd: v })} />
          </div>
          <VLine h="h-8" />

          {/* Nhánh ngang nối hai khối (desktop) */}
          <div className="hidden lg:block relative h-6 mx-[25%]">
            <div className="absolute top-0 left-0 right-0 h-0.5 bg-brand-200" />
            <div className="absolute top-0 left-0 w-0.5 h-full bg-[#8fd3f2]" />
            <div className="absolute top-0 right-0 w-0.5 h-full bg-accent-300" />
          </div>

          <div className="grid lg:grid-cols-2 gap-8 lg:gap-6 items-start">
            <Branch title="Khối quản lý kỹ thuật" count="4 người" cols="grid-cols-1 sm:grid-cols-2" pill="bg-[#e0f3fb] text-[#0b6e9e]">
              {[0, 1, 2].map((i) => (
                <PersonCard key={i} compact tone="tech" role={`QLKT ${i + 1}`} name={view.qlkt[i]} editing={editing} onChange={(v) => setQ(i, v)} />
              ))}
              <PersonCard compact tone="tech" role="TKPX" name={view.tkpx} editing={editing} onChange={(v) => set({ tkpx: v })} />
            </Branch>

            <Branch title="Khối vận hành ca" count="5 kíp" cols="grid-cols-1 sm:grid-cols-2" pill="bg-accent-100 text-accent-800">
              {leaders.map((ld, k) => {
                const tk = TRUONG_KIP[ld.kip - 1] || '';
                const sc = shiftFor(ld.name, k), sk = shiftFor(tk, k);
                const b = SHIFT_BADGE[sc.code];
                const bk = SHIFT_BADGE[sk.code];
                const changedCls = 'bg-[#ffe600] text-[#3d3200] ring-2 ring-[#e0b800]';
                return (
                  <PersonCard
                    key={ld.kip}
                    compact
                    tone="ops"
                    role={`Kíp ${ld.kip} · Trưởng ca`}
                    name={ld.name}
                    extra={
                      <>
                      <div className="mt-1 flex items-center justify-center gap-2 flex-wrap">
                        <span className={cn('px-1.5 py-0.5 rounded text-[10.5px] font-semibold', sc.changed ? changedCls : b.cls)} title={sc.changed ? 'Khác lịch kíp (đổi ca / đi thay / nghỉ phép)' : undefined}>Hôm nay: {b.label}{sc.changed && ' · đổi ca'}</span>
                        <a href={`tel:${ld.phone}`} className="inline-flex items-center gap-1 text-[12px] text-brand-700 hover:underline"><Phone size={11} />{ld.phone}</a>
                      </div>
                      <div className="mt-2 pt-2 border-t border-accent-100 flex items-center justify-center gap-2 flex-wrap">
                        <span className="text-[12.5px] text-ink-600">Trưởng kíp: <b className="text-ink-900">{tk || '—'}</b></span>
                        {tk && <span className={cn('px-1.5 py-0.5 rounded text-[10.5px] font-semibold', sk.changed ? changedCls : bk.cls)} title={sk.changed ? 'Khác lịch kíp (đổi ca / đi thay / nghỉ phép)' : undefined}>Hôm nay: {bk.label}{sk.changed && ' · đổi ca'}</span>}
                      </div>
                      </>
                    }
                  />
                );
              })}
            </Branch>
          </div>

          <p className="mt-8 text-center text-[12px] text-ink-400">
            {editing ? 'Tên trưởng ca 5 kíp sửa trong Bảng phân ca trực (mục 1.3).' : 'Trưởng ca và ca trực hôm nay lấy theo Bảng phân ca trực.'}
          </p>
        </div>
      </div>
    </div>
  );
}
