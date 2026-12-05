// Thẻ đầu mục cấp 1 và cây mục con (tối đa 3 tầng) của Cổng thông tin.
import React, { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { ChevronDown, CloudUpload, ExternalLink, Lock, MessagesSquare, Plus, Sparkles } from 'lucide-react';
import { cn } from '../../lib/utils';
import { collectLinks, type PortalItem, type PortalNode } from './config';
import { pushRecent, useRecent } from './recentStore';
import { BuiltinTool, ToolTag, builtinToolFor } from './builtinTools';
import { UploadDialog } from './UploadDialog';
import { DiscussionPanel } from './DiscussionPanel';
import { createGroup, slotKey, useDiscussionSlots, useDiscussionUnread } from '../../lib/discussion';
import { supabase } from '../../lib/supabase';
import { displayUsername } from '../../lib/auth';
import { isUploadableFolder, useOneDriveStatus } from '../../services/onedriveUpload';

// Id của đầu mục đang chứa, để mục con ghi nhận "vừa mở" đúng chỗ.
const CardIdCtx = createContext<string>('');

// Mở/đóng bằng cách bấm (không tự xổ khi rê chuột) — giống nhau trên máy tính lẫn điện thoại.
function useToggle() {
  const [open, setOpen] = useState(false);
  const toggle = useCallback(() => setOpen((v) => !v), []);
  return [open, toggle] as const;
}

// Enter / Space trên phần tử role="button" cũng mở/đóng được.
const onToggleKey = (toggle: () => void) => (e: React.KeyboardEvent) => {
  if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(); }
};

const expandMotion = (duration: number) => ({
  initial: { height: 0, opacity: 0 },
  animate: { height: 'auto', opacity: 1 },
  exit: { height: 0, opacity: 0 },
  transition: { duration, ease: 'easeInOut' as const },
  className: 'overflow-hidden',
});

/** Một đầu mục cấp 1 cùng toàn bộ cây mục con của nó. */
export const PortalItemCard: React.FC<{ item: PortalItem }> = ({ item }) => {
  const subItems = item.subItems || [];
  return (
    <AccordionCard
      id={item.id}
      title={item.title}
      badge={item.badge}
      href={item.href || undefined}
      subItems={subItems}
      empty={!item.href && subItems.length === 0}
    >
      {subItems.map((sub, sIdx) =>
        sub.childItems?.length ? (
          <SubAccordion key={sIdx} label={sub.label} desc={sub.desc}>
            {sub.childItems.map((child, cIdx) =>
              child.grandChildItems?.length ? (
                <SubSubAccordion key={cIdx} label={child.label} desc={child.desc}>
                  {child.grandChildItems.map((grand, gIdx) => (
                    <LinkRow key={gIdx} label={grand.label} desc={grand.desc} href={grand.href} level={4} path={[sub.label, child.label, grand.label]} />
                  ))}
                </SubSubAccordion>
              ) : (
                <LinkRow key={cIdx} label={child.label} desc={child.desc} href={child.href} level={3} path={[sub.label, child.label]} />
              )
            )}
          </SubAccordion>
        ) : (
          <LinkRow key={sIdx} label={sub.label} desc={sub.desc} href={sub.href} level={2} path={[sub.label]} />
        )
      )}
    </AccordionCard>
  );
};

// ---- Thẻ cấp 1 -------------------------------------------------------------

type AccordionCardProps = {
  id: string;
  title: string;
  badge?: string;
  href?: string;
  subItems: PortalNode[];
  empty: boolean;
  children: React.ReactNode;
};

function AccordionCard({ id, title, badge, href, subItems, empty, children }: AccordionCardProps) {
  const links = useMemo(() => collectLinks(subItems), [subItems]);
  const [isExpanded, toggle] = useToggle();
  const tool = builtinToolFor(title);
  const [toolOpen, setToolOpen] = useState(false);
  const titleEl = <div className="text-[18px] sm:text-[20px] text-ink-black leading-snug" style={{ fontWeight: 480 }}>{title}</div>;

  // Mục cấp 1 gắn công cụ tích hợp (VD 1.1 → tra cứu chức năng nhiệm vụ).
  if (tool && empty) {
    return (
      <>
        <button
          type="button"
          data-reveal
          onClick={() => setToolOpen(true)}
          className="steep-card w-full text-left px-5 sm:px-6 py-4 sm:py-5 hover:border-ink-black transition-colors"
        >
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">{titleEl}</div>
            <ToolTag tool={tool} />
          </div>
        </button>
        {toolOpen && <BuiltinTool tool={tool} onClose={() => setToolOpen(false)} />}
      </>
    );
  }

  // Chưa có link, chưa có mục con: chỉ hiện tên, không bấm được.
  if (empty) {
    return (
      <div data-reveal className="steep-card px-5 sm:px-6 py-4 sm:py-5">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">{titleEl}</div>
          <EmptyLinkTag />
        </div>
      </div>
    );
  }

  const header = (
    <div
      onClick={() => !href && toggle()}
      onKeyDown={href ? undefined : onToggleKey(toggle)}
      role={!href ? 'button' : undefined}
      tabIndex={!href ? 0 : undefined}
      aria-expanded={!href ? isExpanded : undefined}
      className={cn('flex items-center justify-between gap-4 px-5 sm:px-6 py-4 sm:py-5 transition-colors', !href && 'cursor-pointer')}
    >
      <div className="min-w-0">
        <div className="flex items-center gap-4 flex-wrap">
          <span className="text-[18px] sm:text-[20px] text-ink-black leading-snug" style={{ fontWeight: 480 }}>{title}</span>
          {badge && (
            <span className="px-2.5 py-1 text-[13px] bg-blush-peach text-sienna-brown rounded-full leading-none">
              {badge}
            </span>
          )}
        </div>
        {!href && <RecentChips cardId={id} links={links} />}
      </div>
      {!href ? (
        <ChevronDown
          size={18}
          className={cn('shrink-0 transition-transform duration-300', isExpanded ? 'rotate-180 text-brand-700' : 'text-slate-gray')}
        />
      ) : (
        <ExternalLink size={16} className="shrink-0 text-slate-gray" />
      )}
    </div>
  );

  return (
    <div
      data-reveal
      className={cn('steep-card overflow-hidden group transition-colors', isExpanded ? 'border-brand-300' : 'hover:border-brand-200')}
    >
      {href ? (
        <a href={href} target="_blank" rel="noopener noreferrer" className="block hover:bg-hairline transition-colors">
          {header}
        </a>
      ) : (
        <>
          {header}
          <AnimatePresence initial={false}>
            {isExpanded && (
              <motion.div {...expandMotion(0.25)}>
                <div className="px-5 pb-5 pt-1 flex flex-col gap-2.5">
                  <CardIdCtx.Provider value={id}>{children}</CardIdCtx.Provider>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </>
      )}
    </div>
  );
}

// "✨ Đề xuất": 2 mục con vừa được mở gần đây nhất trong đầu mục này.
function RecentChips({ cardId, links }: { cardId: string; links: Map<string, string> }) {
  const recent = useRecent(cardId);
  if (!links.size) return null;
  const items = recent.filter((r) => links.has(r.href)).slice(0, 2);
  if (!items.length) return null;
  return (
    <div className="mt-2 flex flex-wrap items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
      <span className="inline-flex items-center gap-1 text-[11.5px] font-semibold text-brand-700 mr-0.5">
        <Sparkles size={12} /> Đề xuất:
      </span>
      {items.map((r) => {
        const label = links.get(r.href) || r.label;
        return (
          <a
            key={r.href}
            href={r.href}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => pushRecent(cardId, label, r.href)}
            onAuxClick={(e) => { if (e.button === 1) pushRecent(cardId, label, r.href); }}
            className="inline-flex items-center gap-1 max-w-[260px] px-2.5 py-1 rounded-full border border-ink-200 bg-white text-[12px] text-ink-700 hover:border-ink-900 hover:text-ink-900 transition-colors"
            title={label}
          >
            <span className="truncate">{label}</span>
            <ExternalLink size={11} className="shrink-0 text-ink-400" />
          </a>
        );
      })}
    </div>
  );
}

// ---- Mục con ---------------------------------------------------------------

// Nhãn cho mục chưa gắn link — admin tự thêm sau trong Quản trị → Cổng thông tin.
function EmptyLinkTag() {
  return (
    <span className="shrink-0 px-2 py-0.5 rounded-full text-[11px] font-medium bg-ink-100 text-ink-400 whitespace-nowrap">
      Chưa có liên kết
    </span>
  );
}

// Icon đầu mục chung cho mọi mục con: mũi tên chevron xanh chuyển sắc.
function ItemIcon({ size = 24, className }: { size?: number; className?: string }) {
  return (
    <svg aria-hidden="true" viewBox="160 150 192 210" width={size} height={size} className={cn('shrink-0', className)}>
      <defs>
        <linearGradient id="item-icon-grad" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#5ac8fa" />
          <stop offset="1" stopColor="#0288d1" />
        </linearGradient>
      </defs>
      <path d="M165 158H258L347 256L258 352H165L253 256Z" fill="url(#item-icon-grad)" />
    </svg>
  );
}

type Level = 2 | 3 | 4;
const LINK_ROW_STYLE: Record<Level, { box: string; text: string; ext: number }> = {
  4: { box: 'relative z-10 ml-5 gap-2.5 p-2.5 px-3 rounded-xl', text: 'text-[14px]', ext: 12 },
  3: { box: 'relative z-10 gap-2.5 p-3 px-3.5 rounded-xl', text: 'text-[15px]', ext: 13 },
  2: { box: 'gap-3 p-4 rounded-2xl', text: 'text-[16px]', ext: 14 },
};

const LinkRow: React.FC<{ label: string; href?: string; desc?: string; level: Level; path: string[] }> = ({ label, href, desc, level, path }) => {
  const st = LINK_ROW_STYLE[level];
  const cardId = useContext(CardIdCtx);
  const tool = builtinToolFor(label);
  const [toolOpen, setToolOpen] = useState(false);
  const body = (
    <>
      <ItemIcon size={level === 2 ? 26 : 22} className="self-start" />
      <span className="flex-1 min-w-0">
        <span className={cn(st.text, 'block leading-snug', href ? (level === 2 ? 'text-ink-black' : 'text-slate-gray group-hover:text-ink-black transition-colors') : 'text-slate-gray')}>
          {label}
        </span>
        {desc && <span className="block mt-0.5 text-[13px] text-smoke-gray leading-snug">{desc}</span>}
      </span>
    </>
  );

  if (tool) {
    return (
      <>
        <button
          type="button"
          onClick={() => setToolOpen(true)}
          className={cn('group w-full text-left flex items-center bg-paper-white border border-hairline hover:border-ink-black transition-colors', st.box)}
        >
          {body}
          <ToolTag tool={tool} />
        </button>
        {toolOpen && <BuiltinTool tool={tool} onClose={() => setToolOpen(false)} />}
      </>
    );
  }

  // Mục chưa có liên kết: có thể gắn nhóm thảo luận (admin tạo, chỉ thành viên vào được).
  if (!href) return <DiscussionRow body={body} label={label} slot={slotKey(cardId, path)} box={st.box} />;

  const link = (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      onClick={() => pushRecent(cardId, label, href)}
      onAuxClick={(e) => { if (e.button === 1) pushRecent(cardId, label, href); }}
      className={cn('group flex flex-1 min-w-0 items-center bg-paper-white border border-hairline hover:border-ink-black transition-colors', st.box)}
    >
      {body}
      <ExternalLink size={st.ext} className="shrink-0 text-smoke-gray opacity-0 group-hover:opacity-100 transition-opacity" />
    </a>
  );

  if (!isUploadableFolder(href)) return link;
  return <UploadableLink link={link} label={label} href={href} cardId={cardId} level={level} />;
};

// Mục chưa có liên kết + nhóm thảo luận gắn tại đây (nếu có).
function DiscussionRow({ body, label, slot, box }: { body: React.ReactNode; label: string; slot: string; box: string }) {
  const { slots, isAdmin, unavailable } = useDiscussionSlots();
  const info = slots.get(slot);
  const unread = useDiscussionUnread().list.find((u) => u.slot === slot)?.unread || 0;
  const [open, setOpen] = useState(false);
  const [creating, setCreating] = useState(false);

  const create = async () => {
    if (!confirm(`Tạo nhóm thảo luận tại mục "${label}"?
Sau khi tạo, thêm thành viên trong khung "Thành viên". Chỉ thành viên mới xem được nội dung.`)) return;
    setCreating(true);
    try {
      const { data } = await supabase.auth.getUser();
      const u = data.user;
      if (!u?.email) throw new Error('Chưa đăng nhập');
      const meta = (u.user_metadata || {}) as { full_name?: string };
      await createGroup(slot, label, { email: u.email.toLowerCase(), name: meta.full_name || displayUsername(u.email) });
      setOpen(true);
    } catch (e) {
      alert('Không tạo được nhóm: ' + (e instanceof Error ? e.message : ''));
    } finally {
      setCreating(false);
    }
  };

  if (info && (info.isMember || isAdmin)) {
    return (
      <>
        <button type="button" onClick={() => setOpen(true)}
          className={cn('group w-full text-left flex items-center bg-paper-white border border-hairline hover:border-ink-black transition-colors', box)}>
          {body}
          <span className="shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-sky-100 text-sky-800 whitespace-nowrap">
            <MessagesSquare size={12} />Thảo luận · {info.memberCount}
          </span>
          {unread > 0 && <span className="shrink-0 ml-1.5 px-2 py-0.5 rounded-full text-[11px] font-bold bg-red-600 text-white whitespace-nowrap">{unread} mới</span>}
        </button>
        {open && <DiscussionPanel groupId={info.groupId} title={info.name} isAdmin={isAdmin} isMember={info.isMember} onClose={() => setOpen(false)} />}
      </>
    );
  }
  return (
    <div className={cn('flex items-center bg-paper-white border border-dashed border-hairline', box)}>
      {body}
      {info ? (
        <span title="Chỉ thành viên của nhóm mới xem được. Liên hệ admin để được thêm vào nhóm."
          className="shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-ink-100 text-ink-500 whitespace-nowrap">
          <Lock size={11} />Nhóm kín
        </span>
      ) : isAdmin && !unavailable ? (
        <button type="button" onClick={create} disabled={creating}
          className="shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold border border-sky-300 text-sky-800 hover:bg-sky-50 whitespace-nowrap disabled:opacity-50">
          <Plus size={12} />{creating ? 'Đang tạo…' : 'Tạo nhóm thảo luận'}
        </button>
      ) : (
        <EmptyLinkTag />
      )}
    </div>
  );
}

// Link thư mục OneDrive kèm nút "Tải lên" (chỉ hiện khi admin đã kết nối OneDrive).
function UploadableLink({ link, label, href, cardId, level }: { link: React.ReactNode; label: string; href: string; cardId: string; level: Level }) {
  const status = useOneDriveStatus();
  const [open, setOpen] = useState(false);
  if (!status?.connected || !cardId) return <>{link}</>;
  return (
    <div className={cn('flex items-stretch gap-2', level !== 2 && 'relative z-10')}>
      {link}
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={cn(
          'shrink-0 inline-flex items-center gap-1.5 px-3 border border-brand-200 bg-brand-50 text-brand-700 hover:bg-brand-100 hover:border-brand-400 transition-colors font-semibold text-[13px]',
          level === 2 ? 'rounded-2xl' : 'rounded-xl',
        )}
        title={`Tải tệp lên thư mục “${label}”`}
        aria-label={`Tải lên: ${label}`}
      >
        <CloudUpload size={16} />
        <span className="hidden sm:inline">Tải lên</span>
      </button>
      {open && <UploadDialog itemId={cardId} folderHref={href} label={label} maxBytes={status.maxBytes} onClose={() => setOpen(false)} />}
    </div>
  );
}

type GroupProps = { label: string; desc?: string; children: React.ReactNode };

// Nhóm mục con cấp 2 (có childItems).
const SubAccordion: React.FC<GroupProps> = ({ label, desc, children }) => {
  const [isExpanded, toggle] = useToggle();
  return (
    <div className={cn('border rounded-2xl overflow-hidden bg-paper-white transition-colors', isExpanded ? 'border-brand-300' : 'border-hairline hover:border-brand-200')}>
      <div
        onClick={toggle}
        onKeyDown={onToggleKey(toggle)}
        role="button"
        tabIndex={0}
        aria-expanded={isExpanded}
        className="flex items-center justify-between px-4 py-3.5 cursor-pointer hover:bg-fog-white transition-colors"
      >
        <div className="flex items-start gap-3 min-w-0">
          <ItemIcon size={26} />
          <span className="min-w-0">
            <span className="block text-[16px] text-ink-black leading-snug">{label}</span>
            {desc && <span className="block mt-0.5 text-[13px] text-smoke-gray leading-snug">{desc}</span>}
          </span>
        </div>
        <ChevronDown size={16} className={cn('transition-transform duration-300', isExpanded ? 'rotate-180 text-brand-600' : 'text-slate-gray')} />
      </div>
      <AnimatePresence initial={false}>
        {isExpanded && (
          <motion.div {...expandMotion(0.25)}>
            <div className="p-3 flex flex-col gap-2 bg-fog-white border-t border-hairline relative">
              {/* Đường dọc nối các mục con */}
              <div className="absolute left-[21px] top-4 bottom-6 w-[1px] bg-hairline" />
              {children}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

// Nhóm mục con cấp 3 (có grandChildItems).
const SubSubAccordion: React.FC<GroupProps> = ({ label, desc, children }) => {
  const [isOpen, toggle] = useToggle();
  return (
    <div className={cn('border rounded-2xl overflow-hidden bg-paper-white relative z-10 transition-colors', isOpen ? 'border-brand-300' : 'border-hairline hover:border-brand-200')}>
      <div
        onClick={toggle}
        onKeyDown={onToggleKey(toggle)}
        role="button"
        tabIndex={0}
        aria-expanded={isOpen}
        className="flex items-center justify-between px-3.5 py-3 hover:bg-fog-white cursor-pointer transition-colors"
      >
        <div className="flex items-start gap-2.5 min-w-0">
          <ItemIcon size={22} />
          <span className="min-w-0">
            <span className="block text-[14px] text-ink-black leading-snug">{label}</span>
            {desc && <span className="block mt-0.5 text-[13px] text-smoke-gray leading-snug">{desc}</span>}
          </span>
        </div>
        <ChevronDown size={14} className={cn('transition-transform duration-300', isOpen ? 'rotate-180 text-brand-600' : 'text-slate-gray')} />
      </div>
      <AnimatePresence initial={false}>
        {isOpen && (
          <motion.div {...expandMotion(0.2)}>
            <div className="p-2.5 flex flex-col gap-2 bg-fog-white border-t border-hairline relative">
              <div className="absolute left-[17px] top-3 bottom-5 w-[1px] bg-hairline" />
              {children}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
