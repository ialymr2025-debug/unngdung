// Trang Cổng thông tin: hero video, thanh chọn nhóm, ô tìm nhanh, các đầu mục.
import { useEffect, useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { ArrowRight, ChevronDown, Cloud, CornerDownRight, ExternalLink, Search, X } from 'lucide-react';
import { cn } from '../../lib/utils';
import { normalizeVi } from '../../lib/text';
import { HeroVideo } from '../HeroVideo';
import CompetitionBoard from '../CompetitionBoard';
import { PortalItemCard } from './PortalTree';
import { PORTAL_CAT_BADGE, PORTAL_CAT_LABELS, PORTAL_TABS, flattenPortalLinks, type PortalCat, type PortalItem } from './config';
import { pushRecent } from './recentStore';
import { searchOneDrive, type OneDriveHit } from '../../services/onedriveUpload';

const MAX_SEARCH_RESULTS = 12;

const fileIcon = (name: string) => {
  const ext = (name.split('.').pop() || '').toLowerCase();
  if (ext === 'pdf') return '📕';
  if (['xls', 'xlsx', 'xlsm', 'csv'].includes(ext)) return '📗';
  if (['doc', 'docx'].includes(ext)) return '📘';
  if (['ppt', 'pptx'].includes(ext)) return '📙';
  if (['jpg', 'jpeg', 'png', 'gif'].includes(ext)) return '🖼️';
  return '📄';
};

const PLANT_STATS = [
  { v: '1.080', l: 'MW công suất' },
  { v: '3,68', l: 'Tỷ kWh/năm' },
  { v: '24/7', l: 'Vận hành' },
];

// Thanh chọn nhóm là sticky: khi đã dính trên đầu thì scrollIntoView coi như "đang thấy"
// và không cuộn. Vì vậy cuộn tới một mốc KHÔNG sticky đặt ngay trước thanh đó.
const contentAnchor = () => document.getElementById('portal-content-anchor');
const scrollToContent = () => contentAnchor()?.scrollIntoView({ behavior: 'smooth', block: 'start' });
// Bấm tab ở thanh trên: chỉ cuộn khi đã cuộn quá đầu danh sách (để thấy đầu mục của nhóm mới).
const scrollToContentIfBelow = () => { const a = contentAnchor(); if (a && a.getBoundingClientRect().top < 0) scrollToContent(); };

type Props = {
  items: PortalItem[];
  tab: PortalCat;
  onTabChange: (tab: PortalCat) => void;
  oneDriveVerified: boolean;
  onOpenOneDrive: () => void;
  onOpenNotifications: () => void;
};

export function PortalView({ items, tab: activeTab, onTabChange, oneDriveVerified, onOpenOneDrive, onOpenNotifications }: Props) {

  const current = PORTAL_TABS.find((t) => t.id === activeTab) || PORTAL_TABS[0];
  const tabItems = items.filter((i) => i.category === current.id);

  return (
    <>
      {/* Hero — video toàn khung */}
      <section className="relative shrink-0 h-[calc(100vh-100px)] min-h-[520px] bg-black text-white overflow-hidden">
        <HeroVideo src="/videos/ialy-0041.mp4" poster="/videos/ialy-0041.jpg" />
        <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/20 to-black/30" />
        <div className="relative z-10 h-full max-w-[1400px] mx-auto px-6 sm:px-10 lg:px-16 flex flex-col justify-end pb-[10vh]">
          <h2 className="font-display text-white text-[40px] sm:text-[60px] lg:text-[76px] font-extrabold uppercase leading-[0.95] tracking-[-0.01em] max-w-[900px]">
            Cổng thông tin & Tiện ích<br />vận hành Ialy
          </h2>
          <div className="mt-8 grid grid-cols-2 sm:flex gap-3 max-w-[420px] sm:max-w-none">
            <button onClick={scrollToContent} className="spx-btn">Khám phá</button>
            <button onClick={onOpenNotifications} className="spx-btn spx-btn-dim">Thông báo</button>
          </div>
        </div>
        <button
          onClick={scrollToContent}
          className="absolute bottom-6 left-1/2 -translate-x-1/2 z-10 text-white/60 hover:text-white animate-bounce"
          aria-label="Cuộn xuống"
        >
          <ChevronDown size={28} />
        </button>
      </section>

      {/* Thanh chọn nhóm — dính trên cùng khi cuộn */}
      <div id="portal-content-anchor" aria-hidden="true" />
      <div id="portal-content" className="shrink-0 bg-[#062f63] border-t border-white/10 sticky top-0 z-40">
        <div className="pointer-events-none absolute right-0 top-0 bottom-0 w-10 bg-gradient-to-l from-[#062f63] to-transparent sm:hidden" />
        <div className="max-w-7xl mx-auto px-6 flex gap-1 overflow-x-auto no-scrollbar">
          {PORTAL_TABS.map((t) => (
            <button
              key={t.id}
              onClick={() => { onTabChange(t.id); scrollToContentIfBelow(); }}
              className={cn(
                'relative shrink-0 px-4 py-4 text-[12px] font-semibold uppercase tracking-[0.14em] transition-colors',
                activeTab === t.id ? 'text-white after:absolute after:inset-x-4 after:bottom-0 after:h-[2px] after:bg-white' : 'text-white/55 hover:text-white'
              )}
            >
              {t.tab}
            </button>
          ))}
        </div>
      </div>

      <div className="p-6 max-w-7xl mx-auto w-full space-y-6">
        {/* Tìm kiếm nhanh đầu mục + file OneDrive (dùng chung với giao diện mới) */}
        <PortalSearch items={items} />

        {/* Nhắc xác thực OneDrive */}
        {!oneDriveVerified && (
          <div data-reveal className="steep-accent p-8 md:p-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
            <div className="max-w-[640px]">
              <h4 className="steep-heading text-[26px] text-sienna-brown mb-2.5">Chưa mở được tài liệu OneDrive/SharePoint?</h4>
              <p className="text-[17px] leading-[1.35] text-sienna-brown/80">
                Xác thực tài khoản EVN một lần duy nhất để mở thẳng tất cả bản vẽ, quy trình và nhật ký vận hành.
              </p>
            </div>
            <button onClick={onOpenOneDrive} className="steep-pill shrink-0 bg-sienna-brown text-blush-peach border border-sienna-brown hover:brightness-125">
              <Cloud size={16} />
              Kết nối ngay
            </button>
          </div>
        )}

        <AnimatePresence mode="wait">
          <motion.div key={current.id} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="space-y-4">
            <h3 data-reveal className="steep-heading text-[26px] text-ink-black mb-4">{current.heading}</h3>

            {tabItems.length === 0 && (
              <p className="text-body-sm text-ink-400 py-10 text-center">
                Nhóm này chưa có đầu mục nào. Quản trị viên thêm trong tab Quản trị → Cổng thông tin.
              </p>
            )}

            {tabItems.map((item) => <PortalItemCard key={item.id} item={item} />)}

            {current.id === 'qt' && <CompetitionBoard />}
          </motion.div>
        </AnimatePresence>
      </div>

      {/* Màn video thứ hai: khẩu hiệu + lối tắt 5 nhóm */}
      <section id="portal-section-2" className="relative shrink-0 min-h-[calc(100vh-100px)] bg-black text-white overflow-hidden">
        <HeroVideo src="/videos/ialy-0047.mp4" poster="/videos/ialy-0047.jpg" />
        <div className="absolute inset-0 bg-gradient-to-r from-black/85 via-black/50 to-black/30" />
        <div className="relative z-10 min-h-[calc(100vh-100px)] max-w-[1400px] mx-auto px-6 sm:px-10 lg:px-16 py-16 grid lg:grid-cols-[minmax(0,1fr)_400px] gap-12 lg:gap-20 items-center">
          <div>
            <p className="text-[12px] sm:text-[13px] font-semibold tracking-[0.35em] text-white/70 mb-4 uppercase">Nhà máy Thủy điện Ialy &amp; Ialy mở rộng</p>
            <h2 className="font-display text-white text-[34px] sm:text-[50px] lg:text-[60px] font-extrabold uppercase leading-[1] max-w-[760px]">
              An toàn – Hiệu quả<br />Chất lượng – Liên tục
            </h2>
            <div className="mt-10 grid grid-cols-3 max-w-[620px] border-t border-white/25">
              {PLANT_STATS.map((st, i) => (
                <div key={st.l} className={cn('pt-5 pr-4', i > 0 && 'pl-4 sm:pl-6 border-l border-white/25')}>
                  <div className="font-display text-[34px] sm:text-[48px] font-extrabold leading-none">{st.v}</div>
                  <div className="mt-2 text-[10.5px] sm:text-[12px] font-semibold tracking-[0.18em] uppercase text-white/65">{st.l}</div>
                </div>
              ))}
            </div>
          </div>
          <div className="flex flex-col gap-1">
            <p className="text-[12px] font-semibold tracking-[0.3em] text-white/60 mb-2">5 NHÓM NGHIỆP VỤ</p>
            {PORTAL_TABS.map((t) => (
              <button
                key={t.id}
                onClick={() => { onTabChange(t.id); scrollToContent(); }}
                className="group w-full flex items-center justify-between gap-4 border-b border-white/25 py-3 text-left text-[13px] sm:text-[14px] font-semibold uppercase tracking-[0.14em] text-white/85 hover:text-white hover:border-white transition-colors"
              >
                {t.tab}
                <ArrowRight size={16} className="shrink-0 transition-transform group-hover:translate-x-1" />
              </button>
            ))}
          </div>
        </div>
      </section>

      <footer className="mt-auto border-t border-hairline py-8 px-8 bg-paper-white flex items-center justify-between shrink-0">
        <span className="steep-tag leading-none">Phân xưởng Vận hành Ialy</span>
      </footer>
    </>
  );
}

/** Ô tìm nhanh: đầu mục Cổng thông tin (theo tên và đường dẫn) + file OneDrive. Dùng ở cả hai giao diện. */
export function PortalSearch({ items }: { items: PortalItem[] }) {
  const [search, setSearch] = useState('');

  // Chỉ mục & kết quả tìm kiếm nhanh
  const searchIndex = useMemo(() => flattenPortalLinks(items), [items]);
  const results = useMemo(() => {
    const q = normalizeVi(search);
    if (!q) return [];
    return searchIndex
      .filter((r) => normalizeVi(r.label).includes(q) || r.path.some((p) => normalizeVi(p).includes(q)))
      .slice(0, MAX_SEARCH_RESULTS);
  }, [search, searchIndex]);

  // File trên OneDrive (thư mục 41. Dung Chung VHIALY): gọi máy chủ sau khi ngừng gõ 400 ms
  const [driveHits, setDriveHits] = useState<OneDriveHit[]>([]);
  const [driveState, setDriveState] = useState<'idle' | 'loading' | 'error'>('idle');
  const [driveErr, setDriveErr] = useState('');
  useEffect(() => {
    const q = search.trim();
    setDriveHits([]);
    if (q.length < 2) { setDriveState('idle'); return; }
    setDriveState('loading');
    const ctl = new AbortController();
    const t = setTimeout(() => {
      searchOneDrive(q, ctl.signal)
        .then((items) => { setDriveHits(items); setDriveState('idle'); })
        .catch((e) => { if (!ctl.signal.aborted) { console.warn('[onedrive search]', e); setDriveErr(e instanceof Error ? e.message : String(e)); setDriveState('error'); } });
    }, 400);
    return () => { clearTimeout(t); ctl.abort(); };
  }, [search]);

  return (
    <div data-reveal className="relative z-30">
      <div className="relative">
        <Search size={19} className="absolute left-4 top-1/2 -translate-y-1/2 text-ink-400 pointer-events-none" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') setSearch('');
            if (e.key === 'Enter' && results[0]) {
              pushRecent(results[0].cardId, results[0].label, results[0].href);
              window.open(results[0].href, '_blank', 'noopener,noreferrer');
            }
          }}
          placeholder="Tìm nhanh tài liệu, quy trình…"
          title="Tìm nhanh đầu mục, tài liệu, quy trình (vd: kpi, nhật ký)"
          className="w-full h-14 pl-12 pr-11 rounded-lg bg-white border border-ink-200 text-body text-ink-800 shadow-sm outline-none transition-colors focus:border-brand-500 focus:ring-2 focus:ring-brand-500/15 placeholder:text-ink-400"
        />
        {search && (
          <button
            onClick={() => setSearch('')}
            className="absolute right-3 top-1/2 -translate-y-1/2 w-8 h-8 flex items-center justify-center rounded-md text-ink-400 hover:text-ink-800 hover:bg-ink-50 transition-colors"
            aria-label="Xoá tìm kiếm"
          >
            <X size={17} />
          </button>
        )}
      </div>

      {search.trim() && (
        <div className="absolute left-0 right-0 mt-2 bg-white border border-ink-200 rounded-lg shadow-lg overflow-hidden max-h-[420px] overflow-y-auto custom-scrollbar">
          {results.length > 0 && (
            <>
              <div className="px-4 py-2.5 text-caption text-ink-400 border-b border-ink-100 bg-ink-50/60">
                {results.length} kết quả — bấm để mở trong tab mới
              </div>
              {results.map((r) => (
                <a
                  key={`${r.href}|${r.path.join('/')}`}
                  href={r.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => pushRecent(r.cardId, r.label, r.href)}
                  onAuxClick={(e) => { if (e.button === 1) pushRecent(r.cardId, r.label, r.href); }}
                  className="group flex items-center gap-3 px-4 py-3 border-b border-ink-100 last:border-none hover:bg-brand-50 transition-colors"
                >
                  <span className="w-8 h-8 shrink-0 rounded-md bg-brand-50 group-hover:bg-white flex items-center justify-center text-[15px] transition-colors">
                    {r.icon || '📄'}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="text-body-sm font-medium text-ink-800 truncate group-hover:text-brand-700 transition-colors">{r.label}</div>
                    <div className="flex items-center gap-1 text-caption text-ink-400 truncate">
                      <CornerDownRight size={12} className="shrink-0" />
                      <span className="truncate">{r.path.join(' › ')}</span>
                    </div>
                  </div>
                  <span className={cn('shrink-0 px-2 py-0.5 rounded-full text-[11px] font-semibold', PORTAL_CAT_BADGE[r.category] || 'bg-ink-100 text-ink-600')}>
                    {PORTAL_CAT_LABELS[r.category]}
                  </span>
                  <ExternalLink size={14} className="shrink-0 text-ink-300 opacity-0 group-hover:opacity-100 transition-opacity" />
                </a>
              ))}
            </>
          )}
          {(driveHits.length > 0 || driveState === 'loading') && (
            <>
              <div className="px-4 py-2.5 text-caption text-ink-400 border-y border-ink-100 bg-ink-50/60 flex items-center gap-2">
                <Cloud size={13} className="shrink-0" />
                {driveState === 'loading' ? 'Đang tìm file trên OneDrive…' : `${driveHits.length} file trên OneDrive`}
              </div>
              {driveHits.map((h) => (
                <a
                  key={h.url}
                  href={h.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group flex items-center gap-3 px-4 py-3 border-b border-ink-100 last:border-none hover:bg-brand-50 transition-colors"
                >
                  <span className="w-8 h-8 shrink-0 rounded-md bg-brand-50 group-hover:bg-white flex items-center justify-center text-[15px] transition-colors">
                    {h.folder ? '📁' : fileIcon(h.name)}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="text-body-sm font-medium text-ink-800 truncate group-hover:text-brand-700 transition-colors">{h.name}</div>
                    <div className="flex items-center gap-1 text-caption text-ink-400 truncate">
                      <CornerDownRight size={12} className="shrink-0" />
                      <span className="truncate">{h.parent || 'OneDrive'}{h.modified ? ` · sửa ${new Date(h.modified).toLocaleDateString('vi-VN')}` : ''}</span>
                    </div>
                  </div>
                  <ExternalLink size={14} className="shrink-0 text-ink-300 opacity-0 group-hover:opacity-100 transition-opacity" />
                </a>
              ))}
            </>
          )}
          {results.length === 0 && driveHits.length === 0 && driveState !== 'loading' && (
            <div className="px-4 py-8 text-center">
              <Search size={26} className="mx-auto text-ink-300 mb-2" strokeWidth={1.5} />
              <p className="text-body-sm text-ink-500">Không tìm thấy đầu mục nào khớp “{search.trim()}”.</p>
              <p className="text-caption text-ink-400 mt-1">Thử từ khoá ngắn hơn hoặc không dấu.</p>
              {driveState === 'error' && <p className="text-caption text-danger mt-2">Không tìm được file trên OneDrive: {driveErr}</p>}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
