import React, { useEffect, useState } from 'react';
import { X, Network, Pencil, Save, Phone } from 'lucide-react';
import { cn } from '../lib/utils';
import { supabase } from '../lib/supabase';
import { LEADERS, fetchLeaders, shiftOf, type Leader } from './ShiftSchedule';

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
};

const clean = (v: unknown) => (typeof v === 'string' ? v.trim().slice(0, 60) : '');
interface PersonProps {
  role: string; name: string; dark?: boolean; editing?: boolean; onChange?: (v: string) => void; extra?: React.ReactNode; compact?: boolean;
}
const PersonCard: React.FC<PersonProps> = ({ role, name, dark, editing, onChange, extra, compact }) => {
  return (
    <div className={cn('rounded-xl border px-4 py-3 min-w-0 text-center',
      dark ? 'bg-ink-900 border-ink-900 text-white shadow-lg' : 'bg-white border-ink-200 shadow-sm', compact && 'py-2.5')}>
      <div className="min-w-0 flex-1">
        <p className={cn('text-[11px] font-semibold uppercase tracking-[0.12em]', dark ? 'text-white/60' : 'text-ink-400')}>{role}</p>
        {editing ? (
          <input
            value={name}
            maxLength={60}
            onChange={(e) => onChange?.(e.target.value)}
            placeholder="Họ tên"
            className="mt-1 w-full h-8 px-2 text-center text-[14px] text-ink-900 bg-white border border-ink-300 rounded-md focus:outline-none focus:border-ink-900"
          />
        ) : (
          <p className={cn('text-[15px] font-semibold truncate', dark ? 'text-white' : name ? 'text-ink-900' : 'text-ink-300 italic font-normal')}>
            {name || 'Chưa cập nhật'}
          </p>
        )}
        {extra}
      </div>
    </div>
  );
};

// Nhóm con có đường nối kiểu cây (desktop); mobile xếp lưới, không vẽ nhánh ngang.
function Branch({ title, count, cols, children }: { title: string; count: string; cols: string; children: React.ReactNode }) {
  return (
    <div className="relative">
      <div className="flex items-center justify-center gap-2 mb-4">
        <span className="px-3 py-1 rounded-full bg-ink-100 text-[12px] font-semibold text-ink-700">{title}</span>
        <span className="text-[12px] text-ink-400">{count}</span>
      </div>
      <div className={cn('grid gap-3 relative', cols)}>{children}</div>
    </div>
  );
}

const VLine = ({ h = 'h-6' }: { h?: string }) => <div className={cn('mx-auto w-px bg-ink-300', h)} />;

export default function OrgChart({ onClose }: { onClose: () => void }) {
  const [names, setNames] = useState<OrgNames>(DEFAULT_NAMES);
  const [leaders, setLeaders] = useState<Leader[]>(LEADERS);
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

  const stats = [
    { n: '01', l: 'Quản đốc' }, { n: '01', l: 'Phó Quản đốc' }, { n: '03', l: 'QLKT' }, { n: '01', l: 'TKPX' }, { n: '05', l: 'Kíp vận hành' },
  ];

  return (
    <div className="fixed inset-0 z-[400] flex items-center justify-center p-2 sm:p-6">
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose} />
      <div className="relative w-full max-w-[1200px] h-full max-h-[94vh] flex flex-col bg-[#f6f8f8] rounded-xl shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between gap-3 px-5 py-4 bg-black text-white shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <Network size={20} className="shrink-0" />
            <div className="min-w-0">
              <h3 className="text-white text-[15px] sm:text-[17px] font-bold uppercase tracking-[0.12em] truncate">Cơ cấu tổ chức & nhân sự</h3>
              <p className="text-[11.5px] text-white/60 truncate">Phân xưởng Vận hành Ialy</p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {canEdit && !editing && (
              <button onClick={() => { setDraft(names); setErr(''); setEditing(true); }} className="inline-flex items-center gap-1.5 px-3 h-8 text-[12px] font-semibold border border-white/40 rounded-md hover:bg-white hover:text-black">
                <Pencil size={13} /> Sửa tên
              </button>
            )}
            {editing && (
              <>
                <button onClick={() => setEditing(false)} disabled={saving} className="px-3 h-8 text-[12px] font-semibold border border-white/40 rounded-md hover:bg-white/10">Huỷ</button>
                <button onClick={save} disabled={saving} className="inline-flex items-center gap-1.5 px-3 h-8 text-[12px] font-semibold bg-white text-black rounded-md disabled:opacity-60">
                  <Save size={13} /> {saving ? 'Đang lưu…' : 'Lưu'}
                </button>
              </>
            )}
            <button onClick={onClose} className="w-9 h-9 flex items-center justify-center rounded-md hover:bg-white/10" aria-label="Đóng"><X size={20} /></button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4 sm:p-8">
          {err && <p className="mb-4 text-[13px] text-red-600">{err}</p>}

          {/* Tổng quân số theo chức danh */}
          <div className="grid grid-cols-3 sm:grid-cols-5 gap-2 max-w-[760px] mx-auto mb-8">
            {stats.map((s) => (
              <div key={s.l} className="bg-white border border-ink-200 rounded-lg px-3 py-2.5 text-center">
                <p className="font-display text-[24px] font-extrabold leading-none text-ink-900">{s.n}</p>
                <p className="mt-1 text-[11.5px] text-ink-500">{s.l}</p>
              </div>
            ))}
          </div>

          {/* Cấp lãnh đạo */}
          <div className="max-w-[320px] mx-auto">
            <PersonCard role="Quản đốc" name={view.qd} dark editing={editing} onChange={(v) => set({ qd: v })} />
          </div>
          <VLine />
          <div className="max-w-[320px] mx-auto">
            <PersonCard role="Phó Quản đốc" name={view.pqd} editing={editing} onChange={(v) => set({ pqd: v })} />
          </div>
          <VLine h="h-8" />

          {/* Nhánh ngang nối hai khối (desktop) */}
          <div className="hidden lg:block relative h-6 mx-[25%]">
            <div className="absolute top-0 left-0 right-0 h-px bg-ink-300" />
            <div className="absolute top-0 left-0 w-px h-full bg-ink-300" />
            <div className="absolute top-0 right-0 w-px h-full bg-ink-300" />
          </div>

          <div className="grid lg:grid-cols-2 gap-8 lg:gap-6 items-start">
            <Branch title="Khối quản lý kỹ thuật" count="4 người" cols="grid-cols-1 sm:grid-cols-2">
              {[0, 1, 2].map((i) => (
                <PersonCard key={i} compact role={`QLKT ${i + 1}`} name={view.qlkt[i]} editing={editing} onChange={(v) => setQ(i, v)} />
              ))}
              <PersonCard compact role="TKPX" name={view.tkpx} editing={editing} onChange={(v) => set({ tkpx: v })} />
            </Branch>

            <Branch title="Khối vận hành ca" count="5 kíp" cols="grid-cols-1 sm:grid-cols-2">
              {leaders.map((ld, k) => {
                const b = SHIFT_BADGE[shiftOf(k, today)];
                return (
                  <PersonCard
                    key={ld.kip}
                    compact
                    role={`Kíp ${ld.kip} · Trưởng ca`}
                    name={ld.name}
                    extra={
                      <div className="mt-1 flex items-center justify-center gap-2 flex-wrap">
                        <span className={cn('px-1.5 py-0.5 rounded text-[10.5px] font-semibold', b.cls)}>Hôm nay: {b.label}</span>
                        <a href={`tel:${ld.phone}`} className="inline-flex items-center gap-1 text-[12px] text-brand-700 hover:underline"><Phone size={11} />{ld.phone}</a>
                      </div>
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
