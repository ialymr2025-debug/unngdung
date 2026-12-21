// Đầu trang: thương hiệu, điều hướng chính, menu người dùng, breadcrumb và
// menu trượt trên điện thoại. Dùng chung một cấu hình NAV_ITEMS.
import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  BarChart3, CheckCircle2, ChevronDown, ChevronRight, Cloud, Home, LayoutDashboard, LayoutTemplate,
  LayoutList, LogOut, Menu, MessagesSquare, Settings, ShieldCheck, X,
} from 'lucide-react';
import { openChartOrderDialog } from '../../lib/chartOrder';
import { cn } from '../../lib/utils';
import { displayUsername, type AppUser } from '../../lib/auth';

export type MainView = 'portal' | 'dashboard' | 'repository' | 'admin';

type NavItem = {
  id: MainView;
  label: string;
  icon: React.ComponentType<{ size?: number | string; className?: string }>;
  adminOnly?: boolean;
  hasBadge?: boolean;
};

export const NAV_ITEMS: NavItem[] = [
  { id: 'portal', label: 'Cổng thông tin', icon: LayoutDashboard },
  { id: 'dashboard', label: 'Dashboard', icon: BarChart3 },
  { id: 'repository', label: 'Thông báo', icon: MessagesSquare, hasBadge: true },
  { id: 'admin', label: 'Quản trị', icon: ShieldCheck, adminOnly: true },
];

const VIEW_LABELS: Record<MainView, string> = Object.fromEntries(NAV_ITEMS.map((n) => [n.id, n.label])) as Record<MainView, string>;

// Mục điều hướng desktop: gạch chân trắng khi đang chọn.
const NAV_LINK =
  'relative flex items-center gap-2 h-full px-3 lg:px-4 text-[12.5px] font-semibold uppercase tracking-[0.12em] whitespace-nowrap transition-colors after:absolute after:left-3 after:right-3 after:-bottom-px after:h-[2px] after:rounded-full after:transition-transform after:origin-left';
const NAV_LINK_ACTIVE = 'text-white after:bg-white after:scale-x-100';
const NAV_LINK_IDLE = 'text-white/75 hover:text-white after:bg-white after:scale-x-0 hover:after:scale-x-100';

type Props = {
  user: AppUser;
  isAdmin: boolean;
  view: MainView;
  onNavigate: (v: MainView) => void;
  breadcrumbSub: string | null;
  badgeCount: number;
  oneDriveVerified: boolean;
  onOpenOneDrive: () => void;
  onOpenProfile: () => void;
  onOpenChangePassword: () => void;
  onSignOut: () => void;
  /** Chuyển sang giao diện mới (kiểu cổng EVN); lựa chọn được nhớ trên máy. */
  onSwitchLayout?: () => void;
};

function Brand({ dark }: { dark?: boolean }) {
  return (
    <>
      <div
        className={cn('w-9 h-9 rounded-md flex items-center justify-center font-display font-bold text-[15px]', dark ? 'bg-white text-brand-700' : 'text-white')}
        style={dark ? undefined : { background: 'var(--gradient-brand)' }}
      >
        IA
      </div>
      {dark ? (
        <div className="flex-col hidden sm:flex text-left leading-none">
          <span className="font-display font-extrabold text-[16px] tracking-[0.28em] text-white">VHIALY</span>
          <span className="text-[10px] tracking-[0.14em] uppercase text-white/50 mt-1">Ứng dụng dùng chung</span>
        </div>
      ) : (
        <div className="flex flex-col leading-none">
          <span className="font-display font-bold text-[15px] text-ink-800">VHIALY</span>
          <span className="text-[11px] text-ink-400 mt-1">Ứng dụng dùng chung</span>
        </div>
      )}
    </>
  );
}

function CountBadge({ count, className }: { count: number; className?: string }) {
  if (count <= 0) return null;
  return <span className={cn('rounded-full text-[11px] font-semibold flex items-center justify-center', className)}>{count}</span>;
}

export function AppHeader(props: Props) {
  const { user, isAdmin, view, onNavigate, breadcrumbSub, badgeCount, oneDriveVerified, onOpenOneDrive } = props;
  const [menuOpen, setMenuOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const items = NAV_ITEMS.filter((item) => !item.adminOnly || isAdmin);
  const name = user.fullName || displayUsername(user.email);

  // Các thao tác tài khoản: đóng menu đang mở rồi mới thực hiện.
  const accountActions = (close: () => void) => [
    { label: 'Cập nhật hồ sơ', icon: Settings, danger: false, run: () => { close(); props.onOpenProfile(); } },
    { label: 'Sắp xếp biểu đồ', icon: LayoutList, danger: false, run: () => { close(); openChartOrderDialog(); } },
    { label: 'Đổi mật khẩu', icon: ShieldCheck, danger: false, run: () => { close(); props.onOpenChangePassword(); } },
    { label: 'Đăng xuất', icon: LogOut, danger: true, run: () => { close(); props.onSignOut(); } },
  ];

  return (
    <>
      <header className="shrink-0 z-[200] bg-gradient-to-br from-[#062f63] to-[#1566b8] text-white border-b border-white/10">
        <div className="h-16 flex items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
          {/* Trái: hamburger (mobile) + thương hiệu */}
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <button
              onClick={() => setDrawerOpen(true)}
              className="lg:hidden w-10 h-10 -ml-1 flex items-center justify-center rounded-md text-white/80 hover:bg-white/10 transition-colors"
              aria-label="Mở menu điều hướng"
            >
              <Menu size={20} />
            </button>
            <button onClick={() => onNavigate('portal')} className="flex items-center gap-2.5 shrink-0">
              <Brand dark />
            </button>
          </div>

          {/* Giữa: điều hướng desktop */}
          <nav className="hidden lg:flex items-center gap-1 h-16">
            {items.map((item) => {
              const Icon = item.icon;
              return (
                <button key={item.id} onClick={() => onNavigate(item.id)} className={cn(NAV_LINK, view === item.id ? NAV_LINK_ACTIVE : NAV_LINK_IDLE)}>
                  <Icon size={16} />
                  {item.label}
                  {item.hasBadge && <CountBadge count={badgeCount} className="min-w-[18px] h-[18px] px-1 bg-accent-500 text-ink-900" />}
                </button>
              );
            })}
          </nav>

          {/* Phải: OneDrive + menu người dùng */}
          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            {props.onSwitchLayout && (
              <button
                onClick={props.onSwitchLayout}
                className="inline-flex items-center gap-2 text-[12px] font-semibold uppercase tracking-[0.1em] py-2 px-3 border border-white/30 text-white/80 hover:text-white hover:border-white transition-colors"
                title="Chuyển sang giao diện mới"
              >
                <LayoutTemplate size={15} />
                <span className="hidden md:inline">Giao diện mới</span>
              </button>
            )}
            <button
              onClick={onOpenOneDrive}
              className={cn(
                'inline-flex items-center gap-2 text-[12px] font-semibold uppercase tracking-[0.1em] py-2 px-3 border transition-colors',
                oneDriveVerified ? 'border-white/30 text-white/80 hover:text-white' : 'border-white text-white hover:bg-white hover:text-brand-800'
              )}
            >
              {oneDriveVerified ? <CheckCircle2 size={15} /> : <Cloud size={15} />}
              <span className="hidden md:inline">{oneDriveVerified ? 'Đã kết nối OneDrive' : 'Xác thực OneDrive'}</span>
            </button>

            <div className="relative">
              <button onClick={() => setMenuOpen((o) => !o)} className="flex items-center gap-2 pl-1 pr-1.5 py-1 rounded-full hover:bg-white/10 transition-colors" aria-label="Menu tài khoản">
                <div className="w-8 h-8 rounded-full bg-brand-100 text-brand-700 flex items-center justify-center text-[13px] font-semibold">
                  {(user.email || '?')[0].toUpperCase()}
                </div>
                <ChevronDown size={15} className={cn('text-white/60 transition-transform', menuOpen && 'rotate-180')} />
              </button>

              <AnimatePresence>
                {menuOpen && (
                  <>
                    <div className="fixed inset-0 z-[240]" onClick={() => setMenuOpen(false)} />
                    <motion.div
                      initial={{ opacity: 0, y: -6, scale: 0.98 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: -6, scale: 0.98 }}
                      transition={{ duration: 0.15 }}
                      className="absolute right-0 mt-2 w-64 bg-white border border-ink-200 rounded-lg shadow-lg z-[250] overflow-hidden"
                    >
                      <div className="p-4 border-b border-ink-100">
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 rounded-full bg-brand-100 text-brand-700 flex items-center justify-center text-[15px] font-semibold shrink-0">
                            {(user.fullName || user.email || '?')[0].toUpperCase()}
                          </div>
                          <div className="min-w-0">
                            <p className="text-body-sm font-medium text-ink-800 truncate">{name}</p>
                            <p className="text-caption text-ink-400 truncate">@{displayUsername(user.email)}</p>
                          </div>
                        </div>
                        {(user.title || user.team) && (
                          <div className="mt-3 space-y-1">
                            {user.title && <p className="text-caption text-ink-600"><span className="text-ink-400">Chức vụ:</span> {user.title}</p>}
                            {user.team && <p className="text-caption text-ink-600"><span className="text-ink-400">Kíp:</span> {user.team}</p>}
                          </div>
                        )}
                        <span className={cn('inline-flex items-center gap-1 mt-3 px-2 py-0.5 rounded-full text-[11px] font-semibold', isAdmin ? 'bg-accent-100 text-accent-800' : 'bg-brand-50 text-brand-700')}>
                          <ShieldCheck size={12} />
                          {isAdmin ? 'Quản trị viên' : 'Người dùng'}
                        </span>
                      </div>
                      {accountActions(() => setMenuOpen(false)).map(({ label, icon: Icon, danger, run }) => (
                        <button
                          key={label}
                          onClick={run}
                          className={cn('w-full flex items-center gap-2.5 px-4 py-3 text-body-sm text-ink-600 hover:bg-ink-50 transition-colors border-b border-ink-100 last:border-b-0', danger ? 'hover:text-danger' : 'hover:text-brand-600')}
                        >
                          <Icon size={16} />
                          {label}
                        </button>
                      ))}
                    </motion.div>
                  </>
                )}
              </AnimatePresence>
            </div>
          </div>
        </div>

        {/* Breadcrumb */}
        <div className="h-9 flex items-center gap-2 px-4 sm:px-6 lg:px-8 border-t border-white/10 bg-[#041f42]/60">
          <button onClick={() => onNavigate('portal')} className="flex items-center text-white/50 hover:text-white transition-colors" aria-label="Trang chủ">
            <Home size={13} />
          </button>
          <ChevronRight size={13} className="text-white/30" />
          <span className="text-[11.5px] font-semibold uppercase tracking-[0.12em] text-white/85">{VIEW_LABELS[view]}</span>
          {breadcrumbSub && (
            <>
              <ChevronRight size={13} className="text-white/30" />
              <span className="text-[11.5px] uppercase tracking-[0.1em] text-white/50 truncate max-w-[45vw] sm:max-w-[320px]">{breadcrumbSub}</span>
            </>
          )}
        </div>
      </header>

      {/* Menu trượt (mobile) */}
      <AnimatePresence>
        {drawerOpen && (
          <div className="lg:hidden fixed inset-0 z-[300]">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 bg-ink-900/40 backdrop-blur-sm"
              onClick={() => setDrawerOpen(false)}
            />
            <motion.aside
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ type: 'tween', duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
              className="absolute inset-y-0 left-0 w-[82%] max-w-[320px] bg-white shadow-xl flex flex-col"
            >
              <div className="h-16 flex items-center justify-between px-5 border-b border-ink-100">
                <div className="flex items-center gap-2.5"><Brand /></div>
                <button onClick={() => setDrawerOpen(false)} className="w-9 h-9 flex items-center justify-center rounded-md text-ink-500 hover:bg-ink-50 transition-colors" aria-label="Đóng menu">
                  <X size={18} />
                </button>
              </div>
              <nav className="flex-1 overflow-y-auto p-3">
                {items.map((item) => {
                  const Icon = item.icon;
                  const active = view === item.id;
                  return (
                    <button
                      key={item.id}
                      onClick={() => { onNavigate(item.id); setDrawerOpen(false); }}
                      className={cn('w-full flex items-center gap-3 px-4 py-3 rounded-md text-body-sm font-medium transition-colors', active ? 'bg-brand-700 text-white' : 'text-ink-600 hover:bg-ink-50')}
                    >
                      <Icon size={18} className={active ? 'text-white' : 'text-ink-400'} />
                      <span className="flex-1 text-left">{item.label}</span>
                      {item.hasBadge && <CountBadge count={badgeCount} className={cn('min-w-[20px] h-5 px-1.5', active ? 'bg-white/20 text-white' : 'bg-accent-500 text-ink-900')} />}
                    </button>
                  );
                })}
              </nav>
              <div className="p-3 border-t border-ink-100 space-y-1">
                <div className="px-4 py-2">
                  <p className="text-body-sm font-medium text-ink-800 truncate">{name}</p>
                  <p className="text-caption text-ink-400 truncate">
                    @{displayUsername(user.email)}
                    {user.title ? ` · ${user.title}` : ''}
                    {user.team ? ` · ${user.team}` : ''}
                  </p>
                </div>
                {accountActions(() => setDrawerOpen(false)).map(({ label, icon: Icon, danger, run }) => (
                  <button
                    key={label}
                    onClick={run}
                    className={cn('w-full flex items-center gap-2.5 px-4 py-3 rounded-md text-body-sm text-ink-600 hover:bg-ink-50 transition-colors', danger ? 'hover:text-danger' : 'hover:text-brand-600')}
                  >
                    <Icon size={16} />
                    {label}
                  </button>
                ))}
              </div>
            </motion.aside>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}
