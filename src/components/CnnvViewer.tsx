import React, { useEffect, useMemo, useState } from 'react';
import { X, Search, BookOpen, ChevronDown, Building2, Star } from 'lucide-react';
import { cn } from '../lib/utils';
import { CNNV_GENERAL, CNNV_META, CNNV_UNITS, type CnnvUnit } from '../data/cnnv';

// Đơn vị của người dùng — luôn đứng đầu và mở sẵn.
const HOME_ARTICLE = 8;

// Bỏ dấu từng ký tự (1 ký tự → 1 ký tự) để tìm không dấu mà vẫn tô đúng vị trí.
const fold = (s: string) =>
  Array.from(s, (c) => (c === 'đ' || c === 'Đ' ? 'd' : c.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().charAt(0) || c)).join('');

function Hl({ text, q }: { text: string; q: string }) {
  if (!q) return <>{text}</>;
  const f = fold(text), parts: React.ReactNode[] = [];
  let i = 0, k = 0, at: number;
  while ((at = f.indexOf(q, i)) !== -1) {
    if (at > i) parts.push(text.slice(i, at));
    parts.push(<mark key={k++} className="bg-yellow-200 text-inherit rounded-sm px-0.5">{text.slice(at, at + q.length)}</mark>);
    i = at + q.length;
  }
  parts.push(text.slice(i));
  return <>{parts}</>;
}

const SHORT: Record<number, string> = {
  3: 'P.HC&LĐ', 4: 'P.KH&VT', 5: 'P.KT&AT', 6: 'P.TCKT', 7: 'P.CBSX',
  8: 'PXVH Ialy', 9: 'PXVH Sê San 3', 10: 'PXVH Pleikrông', 11: 'PX Thủy công', 12: 'PX Sửa chữa',
};

export default function CnnvViewer({ onClose }: { onClose: () => void }) {
  const [tab, setTab] = useState<'units' | 'general'>('units');
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState<Set<number>>(() => new Set([HOME_ARTICLE]));
  const q = fold(query.trim());

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const units = useMemo(() => {
    const ordered = [...CNNV_UNITS].sort((a, b) => (a.article === HOME_ARTICLE ? -1 : b.article === HOME_ARTICLE ? 1 : a.article - b.article));
    if (!q) return ordered.map((u) => ({ u, tasks: u.tasks, hitName: false, hitFunc: false }));
    return ordered
      .map((u) => ({
        u,
        hitName: fold(u.name).includes(q) || fold(SHORT[u.article] || '').includes(q),
        hitFunc: fold(u.func).includes(q),
        tasks: u.tasks.filter((t) => fold(t.text).includes(q)),
      }))
      .filter((r) => r.hitName || r.hitFunc || r.tasks.length)
      .map((r) => (r.hitName ? { ...r, tasks: r.u.tasks } : r));
  }, [q]);

  const general = useMemo(
    () => CNNV_GENERAL.map((s) => ({ ...s, items: q ? s.items.filter((t) => fold(t).includes(q)) : s.items })).filter((s) => s.items.length),
    [q],
  );
  const hitCount = q ? units.reduce((n, r) => n + r.tasks.length + (r.hitFunc ? 1 : 0), 0) : 0;

  const toggle = (a: number) => setOpen((s) => { const n = new Set(s); n.has(a) ? n.delete(a) : n.add(a); return n; });

  const UnitCard = ({ u, tasks, hitFunc }: { u: CnnvUnit; tasks: CnnvUnit['tasks']; hitFunc: boolean }) => {
    const isOpen = !!q || open.has(u.article);
    const home = u.article === HOME_ARTICLE;
    return (
      <div className={cn('border rounded-lg overflow-hidden', home ? 'border-ink-900' : 'border-ink-200')}>
        <button onClick={() => toggle(u.article)} className={cn('w-full text-left flex items-start gap-3 px-4 py-3', home ? 'bg-ink-900 text-white' : 'bg-white hover:bg-ink-50')}>
          <span className={cn('mt-0.5 shrink-0 text-[11px] font-bold tracking-[0.1em] px-2 py-1 rounded', home ? 'bg-white text-ink-900' : 'bg-ink-100 text-ink-600')}>Đ.{u.article}</span>
          <span className="flex-1 min-w-0">
            <span className={cn('flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[15.5px] font-bold', home ? 'text-white' : 'text-ink-900')}>
              <Hl text={u.name} q={q} />
              {home && <span className="inline-flex items-center gap-1 text-[10.5px] font-semibold uppercase tracking-[0.12em] text-yellow-300"><Star size={11} fill="currentColor" /> Đơn vị mình</span>}
            </span>
            {(!q || hitFunc || tasks.length === u.tasks.length) && (
              <span className={cn('block mt-1 text-[13.5px] leading-snug', home ? 'text-white/75' : 'text-ink-500')}><Hl text={u.func} q={q} /></span>
            )}
          </span>
          <span className={cn('hidden sm:inline shrink-0 text-[12px] mt-1', home ? 'text-white/60' : 'text-ink-400')}>{q ? `${tasks.length}/${u.tasks.length}` : `${u.tasks.length} nhiệm vụ`}</span>
          {!q && <ChevronDown size={18} className={cn('shrink-0 mt-0.5 transition-transform', isOpen && 'rotate-180', home ? 'text-white/70' : 'text-ink-400')} />}
        </button>
        {isOpen && tasks.length > 0 && (
          <ol className="divide-y divide-ink-100 bg-white">
            {tasks.map((t) => (
              <li key={t.no} className="flex gap-3 px-4 py-2.5 text-[14px] leading-relaxed text-ink-700">
                <span className="shrink-0 w-9 font-semibold text-ink-400">{t.no}</span>
                <span><Hl text={t.text} q={q} /></span>
              </li>
            ))}
          </ol>
        )}
      </div>
    );
  };

  return (
    <div className="fixed inset-0 z-[400] flex items-center justify-center p-2 sm:p-6">
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose} />
      <div className="relative w-full max-w-[1100px] h-full max-h-[92vh] flex flex-col bg-white rounded-xl shadow-2xl overflow-hidden">
        {/* Đầu */}
        <div className="flex items-center justify-between gap-3 px-5 py-4 bg-black text-white shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <BookOpen size={20} className="shrink-0" />
            <div className="min-w-0">
              <h3 className="text-white text-[15px] sm:text-[17px] font-bold uppercase tracking-[0.12em] truncate">Chức năng, nhiệm vụ các đơn vị</h3>
              <p className="text-[11.5px] text-white/60 truncate">Công ty Thủy điện Ialy · Hiệu lực từ {CNNV_META.effective} · Thay thế {CNNV_META.replaces}</p>
            </div>
          </div>
          <button onClick={onClose} className="w-9 h-9 flex items-center justify-center rounded-md hover:bg-white/10" aria-label="Đóng"><X size={20} /></button>
        </div>

        {/* Tìm kiếm + tab */}
        <div className="px-4 sm:px-6 pt-4 pb-3 border-b border-ink-100 space-y-3 shrink-0">
          <div className="relative">
            <Search size={18} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-400 pointer-events-none" />
            <input
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Tra cứu: ai chủ trì RCM, môi trường, đấu thầu, 5S, thiên tai… (gõ không dấu cũng được)"
              className="w-full h-11 pl-11 pr-10 rounded-lg border border-ink-200 text-[14.5px] focus:outline-none focus:border-ink-900"
            />
            {query && <button onClick={() => setQuery('')} className="absolute right-2 top-1/2 -translate-y-1/2 w-7 h-7 flex items-center justify-center rounded text-ink-400 hover:bg-ink-50" aria-label="Xoá"><X size={16} /></button>}
          </div>
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div className="flex gap-1.5">
              {([['units', 'Theo đơn vị'], ['general', 'Quy định chung']] as const).map(([id, label]) => (
                <button key={id} onClick={() => setTab(id)} className={cn('px-3.5 h-8 text-[12.5px] font-semibold rounded-full border', tab === id ? 'bg-ink-900 text-white border-ink-900' : 'border-ink-200 text-ink-600 hover:border-ink-900')}>{label}</button>
              ))}
            </div>
            {q && <span className="text-[12.5px] text-ink-500">{tab === 'units' ? `${hitCount} kết quả trong ${units.length} đơn vị` : `${general.reduce((n, s) => n + s.items.length, 0)} đoạn khớp`}</span>}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-3">
          {tab === 'units' ? (
            <>
              {!q && (
                <div className="flex flex-wrap gap-1.5 pb-1">
                  {CNNV_UNITS.map((u) => (
                    <button key={u.article} onClick={() => { setOpen((s) => new Set(s).add(u.article)); document.getElementById(`cnnv-${u.article}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }}
                      className="inline-flex items-center gap-1.5 px-2.5 h-7 text-[12px] rounded-md border border-ink-200 text-ink-600 hover:border-ink-900 hover:text-ink-900">
                      <Building2 size={12} /> {SHORT[u.article]}
                    </button>
                  ))}
                </div>
              )}
              {units.map((r) => (
                <div key={r.u.article} id={`cnnv-${r.u.article}`} className="scroll-mt-2">
                  <UnitCard u={r.u} tasks={r.tasks} hitFunc={r.hitFunc} />
                </div>
              ))}
              {q && units.length === 0 && <p className="py-10 text-center text-ink-400">Không tìm thấy nội dung khớp "{query}".</p>}
            </>
          ) : (
            <>
              {general.map((s) => (
                <div key={s.title} className="border border-ink-200 rounded-lg">
                  <p className="px-4 py-2.5 text-[13px] font-bold uppercase tracking-[0.1em] text-ink-800 bg-ink-50 border-b border-ink-100">{s.title}</p>
                  <div className="px-4 py-3 space-y-1.5">
                    {s.items.map((t, i) => (
                      <p key={i} className={cn('text-[14px] leading-relaxed', /^(\d+\.|Điều \d+)/.test(t) && !/^\d+\.\d+/.test(t) ? 'font-semibold text-ink-900 pt-1' : 'text-ink-700')}><Hl text={t} q={q} /></p>
                    ))}
                  </div>
                </div>
              ))}
              {!q && (
                <div className="border border-ink-200 rounded-lg px-4 py-3 text-[13.5px] text-ink-600 space-y-1">
                  <p className="font-semibold text-ink-800">Căn cứ ban hành</p>
                  {CNNV_META.bases.map((b) => <p key={b}>• {b}</p>)}
                </div>
              )}
              {q && general.length === 0 && <p className="py-10 text-center text-ink-400">Không tìm thấy nội dung khớp "{query}".</p>}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
