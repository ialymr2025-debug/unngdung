// Giao diện "cổng EVN" (kiểu trang nội bộ Công ty): banner, thanh menu xanh, hai cột danh mục
// Cổng thông tin hai bên, nội dung (mặc định Dashboard) ở giữa. Chuyển về giao diện cũ bằng nút trên menu.
import React, { useEffect, useMemo, useState, type ReactNode } from 'react';
import { ChevronDown, ChevronRight, Home, LogOut, Menu, Search, Settings, ShieldCheck, Undo2, X } from 'lucide-react';
import { cn } from '../../lib/utils';
import { normalizeVi } from '../../lib/text';
import { PORTAL_TABS, flattenPortalLinks, type PortalCat, type PortalItem, type PortalNode } from '../portal/config';
import { pushRecent } from '../portal/recentStore';
import { searchOneDrive, type OneDriveHit } from '../../services/onedriveUpload';
import type { MainView } from './AppHeader';
import { HeroVideo } from '../HeroVideo';
import { PortalItemCard } from '../portal/PortalTree';
import { BuiltinTool, builtinToolFor } from '../portal/builtinTools';
import CompetitionBoard from '../CompetitionBoard';

export type UiLayout = 'classic' | 'modern';
const LAYOUT_KEY = 'vhialy-ui-layout';

/** Giao diện đang chọn (lưu trên trình duyệt này; mặc định giao diện mới kiểu cổng EVN). */
export function useUiLayout(): [UiLayout, (l: UiLayout) => void] {
  const [layout, setLayout] = useState<UiLayout>(() => {
    try { return localStorage.getItem(LAYOUT_KEY) === 'modern' ? 'modern' : 'classic'; } catch { return 'classic'; }
  });
  const set = (l: UiLayout) => {
    setLayout(l);
    try { localStorage.setItem(LAYOUT_KEY, l); } catch { /* chế độ riêng tư: chỉ nhớ trong phiên */ }
  };
  return [layout, set];
}

// Cột trái 3 nhóm đầu, cột phải 2 nhóm còn lại.
const LEFT_CATS: PortalCat[] = ['qt', 'vh', 'at'];
const RIGHT_CATS: PortalCat[] = ['kt', 'tc'];
// Tiêu đề ngắn ở cột bên (mặc định dùng heading của nhóm).
const SIDE_TITLE: Partial<Record<PortalCat, string>> = { at: 'An toàn và Môi trường', kt: 'Quản lý kỹ thuật' };

type Props = {
  isAdmin: boolean;
  view: MainView;
  onNavigate: (v: MainView) => void;
  badgeCount: number;
  items: PortalItem[];
  userName: string;
  account: string;
  onOpenProfile: () => void;
  onOpenChangePassword: () => void;
  onOpenOneDrive: () => void;
  onSignOut: () => void;
  onSwitchLayout: () => void;
  /** Nhóm Cổng thông tin đang mở ở giữa (null = Trang chủ / Dashboard). */
  cat: PortalCat | null;
  onCat: (c: PortalCat | null) => void;
  children: ReactNode;
};

export function ClassicLayout(props: Props) {
  const { isAdmin, view, onNavigate, badgeCount, items, userName, children } = props;
  const { cat, onCat } = props;
  const fullPage = view === 'repository';
  const [navOpen, setNavOpen] = useState(false);
  // Thanh ngang: Trang chủ | 5 nhóm Cổng thông tin | Thông báo | Quản trị
  const menu: { key: string; label: string; active: boolean; go: () => void; badge?: number }[] = [
    { key: 'home', label: 'Trang chủ', active: view === 'portal' && !cat, go: () => { onCat(null); onNavigate('portal'); } },
    ...PORTAL_TABS.map((t) => ({ key: t.id, label: t.tab, active: view === 'portal' && cat === t.id, go: () => { onCat(t.id); onNavigate('portal'); } })),
    { key: 'repo', label: 'Thông báo', active: view === 'repository', go: () => onNavigate('repository'), badge: badgeCount },
    ...(isAdmin ? [{ key: 'admin', label: 'Quản trị', active: view === 'admin', go: () => onNavigate('admin') }] : []),
  ];
  const current = menu.find((m) => m.active);

  return (
    <div className="flex-1 overflow-y-auto custom-scrollbar bg-[#eef2f7]">
      <div className="max-w-[1480px] mx-auto bg-white shadow-sm">
        {/* Banner (ẩn ở trang Thông báo để khung trao đổi đủ cao) */}
        {!fullPage && <div className="relative h-[96px] sm:h-[260px] overflow-hidden">
          <HeroVideo src="/videos/ialy-0041.mp4" poster="/videos/ialy-0041.jpg" />
          <div className="absolute inset-0 bg-gradient-to-r from-white/85 via-white/30 to-transparent" />
          <div className="relative h-full flex items-center gap-3 sm:gap-5 px-4 sm:px-8">
            <div className="leading-tight">
              <div className="font-display font-extrabold text-[#1b3f94] text-[15px] leading-snug sm:text-[30px] tracking-wide uppercase">Cổng thông tin &amp; tiện ích vận hành Ialy</div>
              <div className="font-bold text-[#c8102e] text-[12px] sm:text-[18px] uppercase mt-0.5 sm:mt-1">Phân xưởng Vận hành Ialy</div>
            </div>
          </div>
        </div>}

        {/* Thanh menu */}
        <nav className="relative bg-[#2f86e0] border-y border-[#1d6fc4] flex items-center">
          <button onClick={menu[0].go} className="shrink-0 m-1.5 w-9 h-9 rounded-full bg-[#ff6a13] text-white flex items-center justify-center" title="Trang chủ">
            <Home size={18} />
          </button>
          {/* Máy tính: các mục trên một hàng */}
          <div className="hidden lg:flex flex-1 min-w-0 items-center overflow-x-auto custom-scrollbar">
            {menu.map((m, i) => (
              <div key={m.key} className="flex items-center shrink-0">
                {i > 0 && <span className="text-white/70 select-none">|</span>}
                <button
                  onClick={m.go}
                  className={cn('relative px-3 py-3 text-[12.5px] font-bold uppercase text-white whitespace-nowrap hover:bg-white/15', m.active && 'bg-white/20')}
                >
                  {m.label}
                  {!!m.badge && <span className="ml-1.5 inline-flex min-w-5 h-5 px-1 rounded-full bg-[#ff6a13] text-[11px] items-center justify-center">{m.badge}</span>}
                </button>
              </div>
            ))}
          </div>
          {/* Điện thoại: tên mục đang xem + nút ☰ mở danh sách */}
          <button onClick={() => setNavOpen((o) => !o)} className="lg:hidden flex-1 min-w-0 flex items-center gap-2 px-1 py-2 text-left text-white" aria-expanded={navOpen}>
            <span className="truncate text-[13px] font-bold uppercase">{current?.label || 'Trang chủ'}</span>
            {!!badgeCount && <span className="shrink-0 inline-flex min-w-5 h-5 px-1 rounded-full bg-[#ff6a13] text-[11px] font-bold items-center justify-center">{badgeCount}</span>}
            <span className="ml-auto shrink-0 w-9 h-9 rounded flex items-center justify-center bg-white/15">{navOpen ? <X size={18} /> : <Menu size={18} />}</span>
          </button>
          <div className="flex items-center shrink-0 pr-2 gap-1">
            <button onClick={props.onSwitchLayout} className="flex items-center gap-1.5 px-2.5 lg:px-3 py-2 rounded text-[12px] font-bold text-white bg-white/15 hover:bg-white/25 whitespace-nowrap" title="Quay lại giao diện cũ">
              <Undo2 size={14} /> <span className="hidden lg:inline">Giao diện cũ</span>
            </button>
            <AccountMenu name={userName} account={props.account} isAdmin={isAdmin}
              onProfile={props.onOpenProfile} onPassword={props.onOpenChangePassword} onSignOut={props.onSignOut} />
          </div>
          {navOpen && (
            <>
              <div className="lg:hidden fixed inset-0 z-[230]" onClick={() => setNavOpen(false)} />
              <ul className="lg:hidden absolute left-0 right-0 top-full z-[235] bg-white border-b border-[#d7e3f1] shadow-lg">
                {menu.map((m) => (
                  <li key={m.key}>
                    <button
                      onClick={() => { setNavOpen(false); m.go(); }}
                      className={cn('w-full flex items-center gap-2 px-4 py-3 border-b border-[#edf1f6] text-left text-[14px] font-semibold', m.active ? 'text-[#0b4f9c] bg-[#eef5fd]' : 'text-ink-700')}
                    >
                      <ChevronRight size={15} strokeWidth={3.5} className="text-[#2f86e0]" /> {m.label}
                      {!!m.badge && <span className="ml-auto inline-flex min-w-5 h-5 px-1 rounded-full bg-[#ff6a13] text-white text-[11px] items-center justify-center">{m.badge}</span>}
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
        </nav>

        {fullPage ? (
          // Thông báo / Góp ý / Khảo sát: chiếm trọn bề ngang như giao diện cũ, không có hai cột danh mục.
          <main className="min-w-0">{children}</main>
        ) : (
        <div className="grid grid-cols-1 lg:grid-cols-[260px_minmax(0,1fr)_280px] gap-3 p-2 sm:p-3">
          {/* Nội dung giữa (trên điện thoại hiện trước) */}
          <div className="lg:hidden"><SideSearch items={items} /></div>
          <main className="min-w-0 lg:order-2 lg:border border-[#d7e3f1] bg-[#f7f9fc] p-1 sm:p-5">
            {view === 'portal' && cat ? <CatContent cat={cat} items={items} /> : children}
          </main>
          {/* Hai cột danh mục: chỉ máy tính (điện thoại đã có các nhóm trong menu ☰) */}
          <aside className="hidden lg:block lg:order-1 space-y-3">
            {LEFT_CATS.map((c) => <CatBox key={c} cat={c} items={items} />)}
          </aside>
          <aside className="hidden lg:block lg:order-3 space-y-3">
            <SideSearch items={items} />
            {RIGHT_CATS.map((c) => <CatBox key={c} cat={c} items={items} />)}
          </aside>
        </div>
        )}

        <footer className="bg-[#2f86e0] text-white/90 text-center text-[12px] py-3">
          © {new Date().getFullYear()} Công ty Thủy điện Ialy — Phân xưởng Vận hành
        </footer>
      </div>
    </div>
  );
}

/* ---------------- Menu tài khoản (góc phải thanh ngang) ---------------- */
function AccountMenu({ name, account, isAdmin, onProfile, onPassword, onSignOut }: {
  name: string; account: string; isAdmin: boolean; onProfile: () => void; onPassword: () => void; onSignOut: () => void;
}) {
  const [open, setOpen] = useState(false);
  const act = (fn: () => void) => () => { setOpen(false); fn(); };
  return (
    <div className="relative">
      <button onClick={() => setOpen((o) => !o)} className="flex items-center gap-2 pl-1 pr-2 py-1 rounded hover:bg-white/15 text-white" aria-label="Tài khoản">
        <span className="w-8 h-8 rounded-full bg-white text-[#1d6fc4] flex items-center justify-center text-[13px] font-bold">{(name || account || '?')[0].toUpperCase()}</span>
        <span className="hidden md:flex flex-col items-start leading-tight text-left">
          <span className="text-[12.5px] font-bold">{name}</span>
          <span className="text-[11px] text-white/75">@{account}</span>
        </span>
        <ChevronDown size={14} className={cn('transition-transform', open && 'rotate-180')} />
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-[240]" onClick={() => setOpen(false)} />
          <div className="absolute right-0 mt-1 w-60 bg-white border border-ink-200 rounded-md shadow-lg z-[250] overflow-hidden text-[13.5px]">
            <div className="px-4 py-3 border-b border-ink-100">
              <p className="font-semibold text-ink-800 truncate">{name}</p>
              <p className="text-ink-400 truncate">@{account}</p>
              {isAdmin && <span className="inline-block mt-1.5 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-accent-100 text-accent-800">Quản trị viên</span>}
            </div>
            <button onClick={act(onProfile)} className="w-full flex items-center gap-2 px-4 py-2.5 text-ink-700 hover:bg-ink-50"><Settings size={15} /> Cập nhật hồ sơ</button>
            <button onClick={act(onPassword)} className="w-full flex items-center gap-2 px-4 py-2.5 text-ink-700 hover:bg-ink-50"><ShieldCheck size={15} /> Đổi mật khẩu</button>
            <button onClick={act(onSignOut)} className="w-full flex items-center gap-2 px-4 py-2.5 text-danger hover:bg-danger/5 border-t border-ink-100"><LogOut size={15} /> Đăng xuất</button>
          </div>
        </>
      )}
    </div>
  );
}

/* ---------------- Nội dung giữa khi chọn một nhóm trên thanh ngang ---------------- */
function CatContent({ cat, items }: { cat: PortalCat; items: PortalItem[] }) {
  const tab = PORTAL_TABS.find((t) => t.id === cat)!;
  const list = items.filter((i) => i.category === cat);
  return (
    <div className="space-y-4">
      <h2 className="text-[20px] font-extrabold text-[#c8102e] uppercase border-b-2 border-[#2f86e0] pb-2">{tab.heading}</h2>
      {list.length === 0 && <p className="text-body-sm text-ink-400 py-10 text-center">Nhóm này chưa có đầu mục nào.</p>}
      {list.map((item) => <PortalItemCard key={item.id} item={item} />)}
      {cat === 'qt' && <CompetitionBoard />}
    </div>
  );
}

/* ---------------- Một nhóm danh mục (tiêu đề xanh + danh sách) ---------------- */
function CatBox({ cat, items }: { cat: PortalCat; items: PortalItem[]; key?: string }) {
  const tab = PORTAL_TABS.find((t) => t.id === cat)!;
  const list = items.filter((i) => i.category === cat);
  return (
    <section className="border border-[#d7e3f1] bg-white">
      <h3 className="bg-[#2f86e0] text-white text-[13.5px] font-bold uppercase px-3 py-2 flex items-center gap-2">
        <span className="text-[9px]">◆</span> {SIDE_TITLE[cat] || tab.heading}
      </h3>
      {list.length === 0 ? (
        <p className="px-3 py-3 text-[13px] text-ink-400">Đang tải…</p>
      ) : (
        <ul>{list.map((it) => <CatItem key={it.id} item={it} />)}</ul>
      )}
    </section>
  );
}

// Mục con: mũi tên xanh nhỏ hơn, không dùng biểu tượng riêng của từng mục.
const SubBullet = () => <ChevronRight size={13} strokeWidth={3.5} className="shrink-0 mt-[3px] text-[#2f86e0]" />;
const Bullet = () => <ChevronRight size={15} strokeWidth={3.5} className="shrink-0 mt-[3px] text-[#2f86e0]" />;

function CatItem({ item }: { item: PortalItem; key?: string }) {
  const [open, setOpen] = useState(false);
  const subs = item.subItems || [];
  const row = 'w-full flex items-start gap-2 px-3 py-2 text-left text-[14px] text-[#1d5fb0] hover:bg-[#eef5fd] hover:text-[#0b4f9c]';
  if (!subs.length) {
    return (
      <li className="border-b border-[#edf1f6] last:border-none">
        {item.href ? (
          <a href={item.href} target="_blank" rel="noopener noreferrer" className={row} onClick={() => pushRecent(item.id, item.title, item.href!)}>
            <Bullet /> <span>{item.title}</span>
          </a>
        ) : (
          <ToolOrText label={item.title} className={row} icon={<Bullet />} />
        )}
      </li>
    );
  }
  return (
    <li className="border-b border-[#edf1f6] last:border-none">
      <button onClick={() => setOpen((o) => !o)} className={row} aria-expanded={open}>
        <Bullet /> <span className="flex-1">{item.title}</span>
        {open ? <ChevronDown size={15} className="mt-0.5 shrink-0" /> : <ChevronRight size={15} className="mt-0.5 shrink-0" />}
      </button>
      {open && <NodeList nodes={subs} cardId={item.id} depth={1} />}
    </li>
  );
}

function NodeList({ nodes, cardId, depth }: { nodes: PortalNode[]; cardId: string; depth: number }) {
  return (
    <ul className="pb-1">
      {nodes.map((n, i) => <NodeRow key={`${n.label}-${i}`} node={n} cardId={cardId} depth={depth} />)}
    </ul>
  );
}

function NodeRow({ node, cardId, depth }: { node: PortalNode; cardId: string; depth: number; key?: string }) {
  const [open, setOpen] = useState(false);
  const kids = depth === 1 ? node.childItems : depth === 2 ? node.grandChildItems : undefined;
  const pad = { paddingLeft: 12 + depth * 14 };
  const cls = 'w-full flex items-start gap-1.5 pr-3 py-1.5 text-left text-[13px] text-ink-700 hover:bg-[#eef5fd] hover:text-[#0b4f9c]';
  return (
    <li>
      {kids?.length ? (
        <>
          <button onClick={() => setOpen((o) => !o)} className={cls} style={pad}>
            {open ? <ChevronDown size={13} className="mt-0.5 shrink-0" /> : <ChevronRight size={13} className="mt-0.5 shrink-0" />}
            <span>{node.label}</span>
          </button>
          {open && <NodeList nodes={kids} cardId={cardId} depth={depth + 1} />}
        </>
      ) : node.href ? (
        <a href={node.href} target="_blank" rel="noopener noreferrer" className={cls} style={pad} onClick={() => pushRecent(cardId, node.label, node.href!)}>
          <SubBullet /><span>{node.label}</span>
        </a>
      ) : (
        <ToolOrText label={node.label} className={cls} style={pad} icon={<SubBullet />} />
      )}
    </li>
  );
}

/** Mục không có link: nếu là công cụ có sẵn (1.1 Chức năng nhiệm vụ, 1.2 Cơ cấu tổ chức, Bảng phân ca…) thì bấm để mở. */
function ToolOrText({ label, className, style, icon }: { label: string; className: string; style?: React.CSSProperties; icon: ReactNode }) {
  const tool = builtinToolFor(label);
  const [open, setOpen] = useState(false);
  if (!tool) return <div className={cn(className, 'text-ink-400 cursor-default')} style={style}>{icon}<span>{label}</span></div>;
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={className} style={style}>{icon}<span>{label}</span></button>
      {open && <BuiltinTool tool={tool} onClose={() => setOpen(false)} />}
    </>
  );
}

/* ---------------- Ô tìm kiếm cột phải: mục Cổng thông tin + file OneDrive ---------------- */
function SideSearch({ items }: { items: PortalItem[] }) {
  const [q, setQ] = useState('');
  const index = useMemo(() => flattenPortalLinks(items), [items]);
  const results = useMemo(() => {
    const n = normalizeVi(q);
    return n ? index.filter((r) => normalizeVi(r.label).includes(n)).slice(0, 10) : [];
  }, [q, index]);
  const [hits, setHits] = useState<OneDriveHit[]>([]);
  const [loading, setLoading] = useState(false);
  useEffect(() => {
    const s = q.trim();
    setHits([]);
    if (s.length < 2) { setLoading(false); return; }
    setLoading(true);
    const ctl = new AbortController();
    const t = setTimeout(() => {
      searchOneDrive(s, ctl.signal).then(setHits).catch(() => {}).finally(() => { if (!ctl.signal.aborted) setLoading(false); });
    }, 400);
    return () => { clearTimeout(t); ctl.abort(); };
  }, [q]);

  return (
    <section className="border border-[#d7e3f1] bg-white">
      <div className="flex">
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Tìm kiếm…"
          className="flex-1 min-w-0 px-3 py-2 text-[14px] outline-none"
        />
        <span className="w-10 flex items-center justify-center bg-[#c8102e] text-white"><Search size={16} /></span>
      </div>
      {q.trim() && (
        <div className="border-t border-[#d7e3f1] max-h-[360px] overflow-y-auto custom-scrollbar text-[13px]">
          {results.map((r) => (
            <a key={`${r.href}|${r.path.join('/')}`} href={r.href} target="_blank" rel="noopener noreferrer" onClick={() => pushRecent(r.cardId, r.label, r.href)}
              className="block px-3 py-2 border-b border-[#edf1f6] text-[#1d5fb0] hover:bg-[#eef5fd]">{r.label}</a>
          ))}
          {hits.map((h) => (
            <a key={h.url} href={h.url} target="_blank" rel="noopener noreferrer" className="block px-3 py-2 border-b border-[#edf1f6] text-ink-700 hover:bg-[#eef5fd]">
              <span className="text-ink-400 mr-1">☁</span>{h.name}
            </a>
          ))}
          {loading && <p className="px-3 py-2 text-ink-400">Đang tìm trên OneDrive…</p>}
          {!loading && !results.length && !hits.length && <p className="px-3 py-2 text-ink-400">Không tìm thấy.</p>}
        </div>
      )}
    </section>
  );
}
