import React, { useState, useRef, useEffect, useMemo, useCallback, createContext, useContext, useSyncExternalStore } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  db,
  collection,
  addDoc,
  onSnapshot,
  query,
  orderBy,
  serverTimestamp,
  doc,
  updateDoc,
  setDoc,
  deleteDoc,
  where,
  getDocs,
  limit,
} from './lib/fireshim';
import { supabase } from './lib/supabase';

// Kiểu người dùng nội bộ (thay cho firebase User) — giữ đúng các trường code đang đọc
// Tệp đính kèm ở tab Thông báo chỉ giữ trong Storage 5 ngày, sau đó admin mở
// app sẽ tự dọn. Giao diện dùng chính hằng số này để biết khi nào coi là hết hạn.
export const FORUM_MEDIA_TTL_DAYS = 5;

type AppUser = {
  uid: string;
  email: string | null;
  displayName: string | null;
  photoURL: string | null;
  fullName: string | null;   // Họ tên
  title: string | null;      // Chức danh
  team: string | null;       // Kíp
};

function mapSupabaseUser(u: any): AppUser | null {
  if (!u) return null;
  const meta = u.user_metadata || {};
  const username = u.email ? u.email.split('@')[0] : null;
  return {
    uid: u.id,
    email: u.email ?? meta.email ?? null,
    displayName: meta.full_name || meta.name || username,
    photoURL: meta.avatar_url || meta.picture || null,
    fullName: meta.full_name || meta.name || null,
    title: meta.title || null,
    team: meta.team || null,
  };
}
import { 
  PieChart, 
  Pie, 
  Cell, 
  ResponsiveContainer, 
  Tooltip 
} from 'recharts';
import { 
  ExternalLink,
  Sparkles, 
  CheckCircle2,
  Settings,
  Activity as ActivityIcon,
  AlertTriangle,
  Info,
  LayoutDashboard,
  ChevronDown,
  Calendar,
  BarChart3,
  Droplets,
  Zap,
  ShieldCheck,
  TrendingUp,
  RefreshCw,
  Clock,
  AlertCircle,
  ChevronRight,
  Wrench,
  Cloud,
  X,
  Menu,
  LogOut,
  Home,
  Search,
  CornerDownRight,
  MessagesSquare,
  User as UserIcon,
  Lock,
  Eye,
  EyeOff,
  ArrowRight,
  Check
} from 'lucide-react';

export enum DefectStatus {
  PENDING = 'PENDING',
  PROCESSING = 'PROCESSING',
  COMPLETED = 'COMPLETED',
  URGENT = 'URGENT'
}

export interface ChartData {
  name: string;
  detected: number;
  processed: number;
  processing: number;
  pending: number;
}
import StatCard from './components/StatCard';
import { CountUp } from './components/CountUp';
import { ForumChat } from './components/ForumChat';
import { useForumNotifications } from './hooks/useForumNotifications';
import { DailyLoadChart, MonthlyProductionChart } from './components/ProductionChart';
import { DashboardCharts } from './components/DashboardCharts';
import { WastewaterChart } from './components/WastewaterChart';
import { ReportModal } from './components/ReportModal';
import { TargetModal } from './components/TargetModal';
import { BulkTargetModal } from './components/BulkTargetModal';
import { AuditCharts } from './components/AuditCharts';
import { AdminMonitor } from './components/AdminMonitor';
import { AdminManager } from './components/AdminManager';
import EquipmentDefectsDashboard from './components/EquipmentDefectsDashboard';
import { generateOperationReport } from './services/exportService';
import { INITIAL_TARGETS, INITIAL_REPORTS, REPORTERS } from './constants';
import { Target, Report, TargetStatus } from './types';
import { cn } from './lib/utils';
import ShiftSchedule from './components/ShiftSchedule';
import CnnvViewer from './components/CnnvViewer';
import OrgChart from './components/OrgChart';
import CompetitionBoard from './components/CompetitionBoard';
import * as htmlToImage from 'html-to-image';

// db được cung cấp bởi lớp shim Supabase (src/lib/fireshim.ts) và re-export
// để các component con vẫn `import { db } from '../App'` như trước.
export { db };

// Constants
const SHEET_ID = '1EVA37o8kSgi3Z86hwUQN5uyBtVwERDo3REO0xMtMqE0';
const CATEGORIES = ['QUẢN LÝ HÀNH CHÍNH', 'THIẾT BỊ CÔNG TRÌNH', 'AN TOÀN VỆ SINH LAO ĐỘNG', 'TPM, KAIZEN'];


// Type definitions
interface ActivityLog {
  id: string;
  userId: string;
  userEmail: string;
  userName: string;
  action: string;
  details: string;
  timestamp: any;
}

// Đăng nhập bằng TÊN ĐĂNG NHẬP (không dùng email thật). Nội bộ, username được
// ánh xạ thành <username>@ialy.local để dùng Supabase Auth — người dùng không
// bao giờ thấy hay cần nhập email.
const LOGIN_DOMAIN = 'ialy.local';
const usernameToEmail = (u: string) => `${u.trim().toLowerCase()}@${LOGIN_DOMAIN}`;

// ---------------------------------------------------------------------------
//  KHOÁ TẠM THỜI KHI NHẬP SAI MẬT KHẨU
//  Sai 5 lần liên tiếp thì khoá 10 phút, tính riêng cho từng tên đăng nhập.
//  Lưu ở localStorage của máy — mục đích là chặn dò mật khẩu thủ công trên
//  chính thiết bị đó, KHÔNG phải hàng rào bảo mật phía máy chủ.
// ---------------------------------------------------------------------------
// Tên hàm Edge Function đếm số lần sai phía máy chủ. LƯU Ý: Supabase có thể
// tự đặt slug khác với tên hiển thị — phải điền đúng slug trong URL.
const LOGIN_GUARD_FN = 'login-guard';
// Nếu hàm chưa deploy, lần gọi đầu mất vài giây thử lại rồi mới quay về cách
// cũ. Ghi nhớ để những lần sau khỏi chờ lại từ đầu.
let loginGuardUnavailable = false;
const MAX_LOGIN_FAILS = 5;
const LOCK_MINUTES = 10;
const lockKey = (u: string) => `ialy.lock.${u.trim().toLowerCase()}`;

type LockState = { fails: number; until: number };

const readLock = (u: string): LockState => {
  try {
    const raw = localStorage.getItem(lockKey(u));
    if (!raw) return { fails: 0, until: 0 };
    const v = JSON.parse(raw);
    return { fails: Number(v.fails) || 0, until: Number(v.until) || 0 };
  } catch { return { fails: 0, until: 0 }; }
};

const writeLock = (u: string, v: LockState) => {
  try { localStorage.setItem(lockKey(u), JSON.stringify(v)); } catch { /* bỏ qua */ }
};

const clearLock = (u: string) => {
  try { localStorage.removeItem(lockKey(u)); } catch { /* bỏ qua */ }
};

// "9 phút 5 giây" — để hiện đồng hồ đếm ngược cho dễ hiểu.
const fmtRemain = (ms: number) => {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(total / 60);
  const sec = total % 60;
  return m > 0 ? `${m} phút ${sec} giây` : `${sec} giây`;
};
const displayUsername = (email: string | null | undefined) =>
  (email || '').replace(new RegExp(`@${LOGIN_DOMAIN}$`), '');

// Danh sách admin (theo email nội bộ). Phải khớp bảng `admins` trên Supabase.
const ADMIN_EMAILS = ['admin@ialy.local'];

// Cấu hình điều hướng chính — dùng chung cho nav desktop, offcanvas mobile & breadcrumb
type MainViewId = 'portal' | 'dashboard' | 'repository' | 'admin' | 'equipment-defects';
const NAV_ITEMS: {
  id: 'portal' | 'dashboard' | 'repository' | 'admin';
  label: string;
  short: string;
  icon: React.ComponentType<{ size?: number | string; className?: string }>;
  adminOnly?: boolean;
  hasBadge?: boolean;
}[] = [
  { id: 'portal', label: 'Cổng thông tin', short: 'Cổng', icon: LayoutDashboard },
  { id: 'dashboard', label: 'Dashboard', short: 'Dash', icon: BarChart3 },
  { id: 'repository', label: 'Thông báo', short: 'Thông báo', icon: MessagesSquare, hasBadge: true },
  { id: 'admin', label: 'Quản trị', short: 'Admin', icon: ShieldCheck, adminOnly: true },
];
// Năm nhóm của Cổng thông tin. Thứ tự khai báo ở đây chính là thứ tự tab.
// Mã 'kt'/'qt'/'at' giữ nguyên như cũ để dữ liệu đang có không phải chuyển đổi;
// 'vh' và 'tc' là hai nhóm mới.
type PortalCat = 'qt' | 'vh' | 'at' | 'kt' | 'tc';
const PORTAL_TABS: { id: PortalCat; tab: string; heading: string; badge: string }[] = [
  { id: 'qt', tab: 'Quản Trị Nội Bộ', heading: 'Quản Trị Nội Bộ', badge: 'bg-ink-100 text-ink-600' },
  { id: 'vh', tab: 'Quản Lý Vận Hành', heading: 'Quản Lý Vận Hành', badge: 'bg-accent-100 text-accent-800' },
  { id: 'at', tab: 'An Toàn & Môi Trường', heading: 'An Toàn - Môi Trường & PCTT – TKCN', badge: 'bg-accent-100 text-accent-800' },
  { id: 'kt', tab: 'Quản Lý Kỹ Thuật', heading: 'Quản Lý Kỹ Thuật & KHCN-ĐMST-CĐS & Đào Tạo', badge: 'bg-brand-50 text-brand-700' },
  { id: 'tc', tab: 'Tiện Ích & Tra Cứu Nhanh', heading: 'Tiện Ích & Tra Cứu Nhanh', badge: 'bg-ink-100 text-ink-600' },
];
// Nhãn danh mục Cổng thông tin (dùng cho kết quả tìm kiếm)
const PORTAL_CAT_LABELS: Record<string, string> = Object.fromEntries(
  PORTAL_TABS.map((t) => [t.id, t.tab])
);
const PORTAL_CAT_BADGE: Record<string, string> = Object.fromEntries(
  PORTAL_TABS.map((t) => [t.id, t.badge])
);

// Chuẩn hoá chuỗi để tìm kiếm không dấu (gõ "ky thuat" khớp "Kỹ Thuật")
const normalizeVi = (str: string) =>
  (str || '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .trim();

// Duyệt cây Cổng thông tin -> danh sách phẳng các đầu mục có liên kết (để tìm nhanh)
type PortalLink = { label: string; href: string; path: string[]; category: string; icon?: string };
function flattenPortalLinks(items: any[]): PortalLink[] {
  const out: PortalLink[] = [];
  for (const item of items || []) {
    const cat = item.category;
    const catLabel = PORTAL_CAT_LABELS[cat] || '';
    if (item.href) out.push({ label: item.title, href: item.href, path: [catLabel], category: cat });
    for (const sub of item.subItems || []) {
      const subPath = [catLabel, item.title];
      if (sub.href) out.push({ label: sub.label, href: sub.href, path: subPath, category: cat, icon: sub.icon });
      for (const child of sub.childItems || []) {
        const childPath = [...subPath, sub.label];
        if (child.href) out.push({ label: child.label, href: child.href, path: childPath, category: cat, icon: child.icon });
        for (const grand of child.grandChildItems || []) {
          if (grand.href) out.push({ label: grand.label, href: grand.href, path: [...childPath, child.label], category: cat, icon: grand.icon });
        }
      }
    }
  }
  return out;
}

const VIEW_LABELS: Record<MainViewId, string> = {
  portal: 'Cổng thông tin',
  dashboard: 'Dashboard',
  repository: 'Thông báo',
  admin: 'Quản trị',
  'equipment-defects': 'Tồn tại thiết bị',
};

// Nav item desktop — tab corporate: gạch chân teal khi active
const NAV_LINK =
  'relative flex items-center gap-2 h-full px-3 lg:px-4 text-[12.5px] font-semibold uppercase tracking-[0.12em] whitespace-nowrap transition-colors after:absolute after:left-3 after:right-3 after:-bottom-px after:h-[2px] after:rounded-full after:transition-transform after:origin-left';
const NAV_LINK_ACTIVE = 'text-white after:bg-white after:scale-x-100';
const NAV_LINK_IDLE = 'text-white/65 hover:text-white after:bg-white after:scale-x-0 hover:after:scale-x-100';

enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
  }
}

// Theo dõi user hiện tại ở cấp module để helper ghi log lỗi dùng được (đồng bộ)
let currentAuthUser: AppUser | null = null;

function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null) {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: currentAuthUser?.uid,
      email: currentAuthUser?.email,
      emailVerified: currentAuthUser ? true : null,
      isAnonymous: false,
    },
    operationType,
    path
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export default function App() {
  const [user, setUser] = useState<AppUser | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [loginEmail, setLoginEmail] = useState(() => {
    try { return localStorage.getItem('ialy.remember') === '1' ? (localStorage.getItem('ialy.user') || '') : ''; } catch { return ''; }
  });
  const [loginPassword, setLoginPassword] = useState(() => {
    try { return localStorage.getItem('ialy.remember') === '1' ? (localStorage.getItem('ialy.pass') || '') : ''; } catch { return ''; }
  });
  const [loginLoading, setLoginLoading] = useState(false);
  const [showPw, setShowPw] = useState(false);   // hiện/ẩn mật khẩu ở ô đăng nhập
  // Lỗi đăng nhập phải hiện NGAY TRONG thẻ đăng nhập: toast dùng chung được vẽ
  // trong phần giao diện sau khi đã đăng nhập, nên ở màn hình này không thấy gì.
  const [loginError, setLoginError] = useState('');
  // Thời điểm hết khoá (mốc thời gian) và bộ đếm để câu thông báo tự cập nhật.
  const [lockUntil, setLockUntil] = useState(0);
  const [nowTick, setNowTick] = useState(() => Date.now());
  // Ghi nhớ đăng nhập: lưu tên đăng nhập + mật khẩu vào localStorage để tự
  // điền ở lần sau. Đọc ngay khi khởi tạo để không nhấp nháy ô trống.
  const [rememberMe, setRememberMe] = useState(() => {
    try { return localStorage.getItem('ialy.remember') === '1'; } catch { return false; }
  });
  const [changePwOpen, setChangePwOpen] = useState(false);
  const [newPw, setNewPw] = useState('');
  const [newPw2, setNewPw2] = useState('');
  // Cho xem mật khẩu đang gõ để đối chiếu, đỡ gõ nhầm rồi không hiểu vì sao báo lỗi.
  const [showNewPw, setShowNewPw] = useState(false);
  const [pwLoading, setPwLoading] = useState(false);
  // Cập nhật hồ sơ: tên, chức vụ, kíp
  const [profileOpen, setProfileOpen] = useState(false);
  const [pfName, setPfName] = useState('');
  const [pfTitle, setPfTitle] = useState('');
  const [pfTeam, setPfTeam] = useState('');
  const [pfLoading, setPfLoading] = useState(false);
  const [mainView, setMainView] = useState<'portal' | 'dashboard' | 'repository' | 'admin' | 'equipment-defects'>('portal');
  const [activeTab, setActiveTab] = useState<'chutri' | 'phoihoap'>('phoihoap');
  const [hasLoggedAccess, setHasLoggedAccess] = useState(false);

  const logActivity = useCallback(async (action: string, details: string) => {
    if (!user) return;
    const path = 'activity_logs';
    // Lấy userId trực tiếp từ phiên Supabase hiện tại để đảm bảo luôn khớp
    // auth.uid() (điều kiện RLS logs_insert). Nếu phiên chưa sẵn sàng thì bỏ qua.
    const { data: sess } = await supabase.auth.getSession();
    const uid = sess?.session?.user?.id;
    if (!uid) return;
    const payload = {
      userId: uid,
      userEmail: user.email,
      userName: user.displayName || user.email?.split('@')[0],
      action,
      details,
      // Cột timestamp có default now() ở DB nên không cần gửi kèm.
    };
    // Ghi TRỰC TIẾP, KHÔNG .select() đọc-lại row. Vì policy đọc activity_logs
    // chỉ dành cho admin, nếu đọc-lại (như addDoc) thì INSERT của người dùng
    // thường sẽ bị RLS chặn ở bước đọc và rollback → log không lưu được. Bỏ
    // đọc-lại giúp mọi tài khoản ghi log được mà vẫn giữ "chỉ admin xem log".
    try {
      const { error } = await supabase.from(path).insert(payload);
      if (error) throw error;
    } catch {
      // Thử lại một lần: bao trường hợp token vừa được cấp ngay sau đăng nhập.
      try {
        await new Promise((r) => setTimeout(r, 800));
        const { error } = await supabase.from(path).insert(payload);
        if (error) throw error;
      } catch (error) {
        // Ghi nhật ký chỉ là phụ trợ — không làm gián đoạn ứng dụng.
        console.warn('Bỏ qua ghi nhật ký hoạt động:', error instanceof Error ? error.message : error);
      }
    }
  }, [user]);

  // Đánh dấu phiên vừa đăng nhập chủ động (khác với khôi phục phiên tự động) để
  // ghi đúng loại nhật ký: "Đăng nhập" vs "Truy cập".
  const freshLoginRef = useRef(false);

  // Tự động ghi nhận hoạt động khi có phiên đăng nhập. Nếu vừa đăng nhập chủ
  // động thì ghi "Đăng nhập", còn khôi phục phiên (lưu trạng thái) thì "Truy cập".
  useEffect(() => {
    // Đăng xuất: reset cờ để lần đăng nhập tài khoản KẾ TIẾP (kể cả khi không
    // tải lại trang) vẫn được ghi nhật ký. Nếu thiếu bước này thì chỉ tài khoản
    // đăng nhập đầu tiên trên trang được ghi log.
    if (!user) {
      if (hasLoggedAccess) setHasLoggedAccess(false);
      return;
    }
    if (!hasLoggedAccess) {
      setHasLoggedAccess(true);
      if (freshLoginRef.current) {
        freshLoginRef.current = false;
        logActivity('Đăng nhập', `Đăng nhập vào cổng (${user.email || 'không rõ'})`);
      } else {
        logActivity('Truy cập', 'Truy cập ứng dụng (Khôi phục phiên đăng nhập)');
      }
    }
  }, [user, hasLoggedAccess, logActivity]);

  // Ghi nhật ký khi người dùng mở tài liệu/liên kết (mọi liên kết mở tab mới).
  // Bắt ở cấp document (capture) để bao trọn mọi thẻ <a target="_blank"> trong
  // ứng dụng mà không phải luồn logActivity qua từng component con.
  const lastOpenRef = useRef<{ href: string; at: number }>({ href: '', at: 0 });
  useEffect(() => {
    if (!user) return;
    const onDocClick = async (e: MouseEvent) => {
      const a = (e.target as HTMLElement | null)?.closest?.('a[target="_blank"]') as HTMLAnchorElement | null;
      if (!a) return;
      const rawHref = a.getAttribute('href') || '';

      // SSO sang app Soát lỗi phiếu công tác: gửi kèm access token của phiên
      // hiện tại sau dấu # (không bị gửi lên máy chủ nào). App đích xác thực
      // lại với Supabase rồi cấp phiên riêng, nên hiện đúng tên người dùng.
      // Nhận diện theo địa chỉ đích (VITE_SOATLOI_URL) vì mục portal lưu ở DB.
      const soatLoiUrl = (import.meta.env.VITE_SOATLOI_URL || '').trim();
      let hostSoatLoi = '';
      try { hostSoatLoi = soatLoiUrl ? new URL(soatLoiUrl).hostname : ''; } catch { /* cấu hình sai */ }
      let hostLink = '';
      try { hostLink = new URL(a.href).hostname; } catch { /* href khong hop le */ }
      if (hostSoatLoi && hostLink.toLowerCase() === hostSoatLoi.toLowerCase()) {
        e.preventDefault();
        e.stopPropagation();
        const { data: sess } = await supabase.auth.getSession();
        const token = sess?.session?.access_token;
        const dich = new URL(a.href);
        if (token) dich.hash = `sso=${encodeURIComponent(token)}`;
        window.open(dich.toString(), '_blank', 'noopener,noreferrer');
        logActivity('Xem file', 'Mở ứng dụng Soát lỗi phiếu công tác');
        return;
      }

      // SSO sang ung dung lich truc ca. Nhan dien theo DIA CHI DICH chu khong
      // theo mot chuoi danh dau: cac muc portal duoc luu trong bang portal_items
      // tren Supabase, nen sua mang mac dinh trong ma nguon khong doi duoc muc
      // dang chay. Bat ca ten mien cu lan moi de nguoi quan tri khong phai sua
      // lai duong dan da luu.
      const dichSSO = /(^|\.)ltc\.pxvhialy\.vn$|(^|\.)truccavanhanhialy\.vercel\.app$/i;
      let hostDich = '';
      try { hostDich = new URL(a.href).hostname; } catch { /* href khong hop le */ }
      if (rawHref === 'sso:ltc' || dichSSO.test(hostDich)) {
        e.preventDefault();
        e.stopPropagation();
        const duPhong = 'https://ltc.pxvhialy.vn';
        try {
          const r = await fetch('/api/sso/ltc');
          const data = await r.json();
          if (data.ok && data.url) {
            window.open(data.url, '_blank', 'noopener,noreferrer');
          } else {
            // Van mo duoc trang, nhung phai dang nhap tay. In ly do ra console
            // — neu nuot lang le thi khong ai biet SSO dang hong o dau.
            console.error('SSO ltc that bai:', data.error || `HTTP ${r.status}`);
            window.open(duPhong, '_blank', 'noopener,noreferrer');
          }
        } catch (err) {
          console.error('SSO ltc khong goi duoc:', err);
          window.open(duPhong, '_blank', 'noopener,noreferrer');
        }
        return;
      }

      const href = a.href || '';
      if (!href || href.startsWith('javascript:')) return;
      // Bỏ qua trùng lặp trong 1.5s (một số thao tác phát sinh nhiều sự kiện).
      const now = Date.now();
      if (lastOpenRef.current.href === href && now - lastOpenRef.current.at < 1500) return;
      lastOpenRef.current = { href, at: now };
      const label = (a.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 90) || href;
      logActivity('Xem file', `Mở tài liệu/liên kết: ${label}`);
    };
    document.addEventListener('click', onDocClick, true);
    return () => document.removeEventListener('click', onDocClick, true);
  }, [user, logActivity]);

  const [adminEmails, setAdminEmails] = useState<Set<string>>(new Set());
  useEffect(() => {
    if (!user) { setAdminEmails(new Set()); return; }
    let active = true;
    supabase.from('admins').select('email').then(({ data }) => {
      if (active && data) setAdminEmails(new Set(data.map((r: any) => (r.email || '').toLowerCase())));
    });
    return () => { active = false; };
  }, [user]);
  // isAdmin: ưu tiên bảng `admins` trên DB; giữ ADMIN_EMAILS làm phao bootstrap.
  const isAdmin = useMemo(() => {
    if (!user) return false;
    const email = (user.email || '').toLowerCase();
    return adminEmails.has(email) || ADMIN_EMAILS.includes(email);
  }, [user, adminEmails]);
  const [portalTab, setPortalTab] = useState<PortalCat>(PORTAL_TABS[0].id);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [portalSearch, setPortalSearch] = useState('');
  const forumNotif = useForumNotifications(user, !!isAdmin);
  const forumAttention = forumNotif.total;
  const [openAcc, setOpenAcc] = useState<number | null>(null);
  const [openSub, setOpenSub] = useState<string | null>(null);
  const [dynamicPortalItems, setDynamicPortalItems] = useState<any[]>([]);

  // Chỉ mục & kết quả tìm kiếm đầu mục Cổng thông tin
  const portalSearchIndex = useMemo(() => flattenPortalLinks(dynamicPortalItems), [dynamicPortalItems]);
  const portalSearchResults = useMemo(() => {
    const q = normalizeVi(portalSearch);
    if (!q) return [];
    return portalSearchIndex
      .filter(r => normalizeVi(r.label).includes(q) || r.path.some(p => normalizeVi(p).includes(q)))
      .slice(0, 12);
  }, [portalSearch, portalSearchIndex]);

  const [oneDriveLoginUrl, setOneDriveLoginUrl] = useState<string>('https://cmsihn-my.sharepoint.com/:f:/g/personal/phongdt_ialy_evn_com_vn/IgBQS4w4ZpMsTbSyh3Nw_vlrAQyh_cbsF2E0wunNzx3ahpc');
  const [isOneDriveVerified, setIsOneDriveVerified] = useState<boolean>(() => localStorage.getItem('onedrive_verified') === 'true');
  const [isOneDriveModalOpen, setIsOneDriveModalOpen] = useState(false);
  const [editingOneDriveUrl, setEditingOneDriveUrl] = useState('');
  const [notification, setNotification] = useState<{message: string, type: 'success' | 'error'} | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [stats, setStats] = useState({ total: 0, completed: 0, pending: 0, notStarted: 0 });
  
  // Dashboard Metrics State
  const [chartData, setChartData] = useState<ChartData[]>(
    CATEGORIES.map(cat => ({ name: cat, detected: 0, processed: 0, processing: 0, pending: 0 }))
  );
  const [recentActivities, setRecentActivities] = useState<any[]>([]);

  const fetchDashboardData = useCallback(async () => {
    setIsLoading(true);
    try {
      const response = await fetch('/api/dashboard-summary');
      if (!response.ok) throw new Error('Failed to fetch dashboard summary');
      
      const results = await response.json();
      
      let combinedActivities: any[] = [];
      let totalCount = 0;
      let completedCount = 0;
      let processingCount = 0;
      let notStartedCount = 0;

      results.forEach((res: any) => {
        if (res.error) return;
        
        totalCount += res.detected || 0;
        completedCount += res.processed || 0;
        processingCount += res.processing || 0;
        notStartedCount += res.pending || 0;
        
        if (res.activities) {
          combinedActivities = [...combinedActivities, ...res.activities];
        }
      });

      setChartData(results.map((r: any) => ({
        name: r.name,
        detected: r.detected || 0,
        processed: r.processed || 0,
        processing: r.processing || 0,
        pending: r.pending || 0
      })));

      const parseDateObj = (val: any) => {
        if (!val) return null;
        const str = String(val);
        if (str.startsWith('Date(')) {
          const p = str.match(/\d+/g);
          if (p) return new Date(Number(p[0]), Number(p[1]), Number(p[2]));
        }
        const ts = Date.parse(str);
        return isNaN(ts) ? null : new Date(ts);
      };

      setRecentActivities(combinedActivities.sort((a, b) => {
        const dateA = parseDateObj(a.rawTime)?.getTime() || 0;
        const dateB = parseDateObj(b.rawTime)?.getTime() || 0;
        return dateB - dateA;
      }).slice(0, 6));

      setStats({ 
        total: totalCount, 
        completed: completedCount, 
        pending: processingCount, 
        notStarted: notStartedCount 
      });
    } catch (error) {
      console.error('Failed to fetch dashboard data:', error);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchDashboardData();
  }, [fetchDashboardData]);

  const onStatClick = (name: string, type: string) => {
    console.log(`Stat clicked: ${name} - ${type}`);
  };

  const onActivityClick = (category: string, row: number) => {
    console.log(`Activity clicked: ${category} - Row ${row}`);
  };


  // Dashboard Module State
  const [manualTargets, setManualTargets] = useState<Target[]>(INITIAL_TARGETS);
  const [reports, setReports] = useState<Report[]>(INITIAL_REPORTS);
  const [googleTargets, setGoogleTargets] = useState<Target[]>([]);
  const [isLoadingTargets, setIsLoadingTargets] = useState(false);
  const [dashboardSubTab, setDashboardSubTab] = useState('dashboard');
  const [isReportModalOpen, setIsReportModalOpen] = useState(false);
  const [isTargetModalOpen, setIsTargetModalOpen] = useState(false);
  const [isBulkTargetModalOpen, setIsBulkTargetModalOpen] = useState(false);
  const [editingTarget, setEditingTarget] = useState<Target | null>(null);
  const [isExporting, setIsExporting] = useState(false);
  const [isPasswordModalOpen, setIsPasswordModalOpen] = useState(false);
  const [passwordValue, setPasswordValue] = useState('');
  const [pendingAction, setPendingAction] = useState<{ type: 'save' | 'delete', data: any } | null>(null);

  useEffect(() => {
    const fetchGoogleTargets = async () => {
      setIsLoadingTargets(true);
      try {
        const resp = await fetch('/api/google-targets');
        if (resp.ok) {
          const data = await resp.json();
          setGoogleTargets(data);
        }
      } catch (err) {
        console.error('Failed to fetch google targets:', err);
      } finally {
        setIsLoadingTargets(false);
      }
    };
    fetchGoogleTargets();
  }, []);

  const allTargets = useMemo(() => {
    const googleIds = new Set(googleTargets.map(t => t.id));
    const filteredInitial = manualTargets.filter(t => !googleIds.has(t.id));
    return [...filteredInitial, ...googleTargets];
  }, [manualTargets, googleTargets]);

  const handleDownloadReport = async () => {
    setIsExporting(true);
    try {
      let chartImages: { pie: string; bar: string } | undefined;
      const pieEl = document.getElementById(`chart-pie-yearly`);
      const barEl = document.getElementById(`chart-bar-plants`);
      if (pieEl && barEl) {
        const pieImg = await htmlToImage.toPng(pieEl, { quality: 1, backgroundColor: '#ffffff' });
        const barImg = await htmlToImage.toPng(barEl, { quality: 1, backgroundColor: '#ffffff' });
        chartImages = { pie: pieImg, bar: barImg };
      }
      await generateOperationReport(allTargets, reports, chartImages);
    } catch (error) {
      console.error('Export failed:', error);
    } finally {
      setIsExporting(false);
    }
  };

  const handleSaveReport = (newReportData: Omit<Report, 'id' | 'date'>) => {
    const today = new Date();
    const date = `${String(today.getDate()).padStart(2, '0')}/${String(today.getMonth() + 1).padStart(2, '0')}/${today.getFullYear()}`;
    const newReport: Report = { ...newReportData, id: `r-${Date.now()}`, date };
    setReports([newReport, ...reports]);
  };

  const handleConfirmAction = () => {
    if (passwordValue === '123456') {
      if (pendingAction?.type === 'save') {
        const targetData = pendingAction.data;
        if (editingTarget) {
          setManualTargets(manualTargets.map(t => t.id === editingTarget.id ? { ...targetData, id: t.id } : t));
        } else {
          setManualTargets([{ ...targetData, id: `t-${Date.now()}` }, ...manualTargets]);
        }
        setIsTargetModalOpen(false);
        setEditingTarget(null);
      } else if (pendingAction?.type === 'delete') {
        setManualTargets(manualTargets.filter(t => t.id !== pendingAction.data));
      }
      setIsPasswordModalOpen(false);
      setPasswordValue('');
      setPendingAction(null);
    } else { alert('Sai mật khẩu!'); }
  };

  const renderDashboardModule = () => {
    const isDefects = dashboardSubTab === 'equipment-defects';
    return (
      <div className={cn("flex-1 flex flex-col min-h-0", !isDefects ? "space-y-12" : "overflow-hidden")}>
        <div className={cn(
          "flex bg-ink-100 p-1 rounded-lg w-fit shrink-0 border border-ink-200",
          isDefects ? "mb-4 mx-6 mt-4 md:mx-10 md:mt-6" : ""
        )}>
           {[
             { id: 'dashboard', label: 'Biểu đồ vận hành' },
             { id: 'equipment-defects', label: 'Tồn tại thiết bị' }
           ].map(tab => (
             <button 
               key={tab.id}
               onClick={() => setDashboardSubTab(tab.id)}
               className={cn(
                 "px-6 py-2.5 rounded-md text-body-sm font-semibold transition-all",
                 dashboardSubTab === tab.id ? "bg-white text-brand-700 shadow-sm" : "text-ink-500 hover:text-ink-800"
               )}
             >
               {tab.label}
             </button>
           ))}
        </div>

        <AnimatePresence mode="wait">
          {dashboardSubTab === 'dashboard' && (
            <motion.div key="db-charts" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-12">
               <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
                <div>
                  <p data-reveal className="overline mb-3">Trung tâm dữ liệu vận hành</p>
                  <h2 data-reveal className="ui-display text-h1">
                    Biểu đồ <span className="text-brand-700">dữ liệu vận hành</span>
                  </h2>
                  <span data-reveal className="section-rule mt-5" />
                  <p data-reveal className="text-body text-ink-500 mt-4 flex items-center gap-2">
                    <RefreshCw size={15} className="text-brand-500" />
                    Cập nhật thời thực: {new Date().toLocaleTimeString('vi-VN')} · {new Date().toLocaleDateString('vi-VN')}
                  </p>
                </div>
              </div>
              <DashboardCharts />

              <div>
                <p data-reveal className="overline mb-3">Giám sát chất lượng</p>
                <h3 data-reveal className="ui-heading text-h3">Tồn tại, điểm không phù hợp</h3>
                <span data-reveal className="section-rule mt-4" />
              </div>

              <div className="grid grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
                {[
                  { label: 'Tổng phát hiện', value: stats.total, tone: 'text-ink-800' },
                  { label: 'Đã hoàn thành', value: stats.completed, tone: 'text-success' },
                  { label: 'Đang xử lý', value: stats.pending, tone: 'text-accent-600' },
                  { label: 'Chưa xử lý', value: stats.notStarted, tone: 'text-ink-400' },
                ].map(card => (
                  <div key={card.label} data-reveal className="ui-card hover-card overflow-hidden p-5">
                    <p className="overline mb-3">{card.label}</p>
                    <p className={cn('font-display font-bold text-[34px] leading-none', card.tone)}>
                      <CountUp value={card.value} />
                    </p>
                  </div>
                ))}
              </div>

              <div data-reveal className="ui-card p-8 mb-6">
                <div className="flex items-center justify-between mb-8">
                  <div>
                    <p className="overline mb-2">Phân tích theo hạng mục</p>
                    <h2 className="ui-heading text-h3">Biểu đồ hoạt động</h2>
                  </div>
                  <button onClick={fetchDashboardData} className="p-2 text-smoke-gray hover:text-ink-black transition-colors">
                    <RefreshCw size={16} className={isLoading ? 'animate-spin' : ''} />
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8">
                  {isLoading ? (
                    Array(4).fill(0).map((_, i) => (
                      <div key={i} className="h-48 bg-ink-100 rounded-lg animate-pulse" />
                    ))
                  ) : (
                    chartData.map((entry, idx) => {
                      const completed = entry.processed;
                      const totalStarted = entry.processing;
                      const pending = entry.pending;
                      const inProgressOnly = Math.max(0, entry.detected - completed - pending);
                      
                      const data = [
                        { name: 'Hoàn thành', value: completed, color: '#16897a', grad: `gradGreen-${idx}` },
                        { name: 'Đang xử lý', value: inProgressOnly, color: '#f59102', grad: `gradAmber-${idx}` },
                        { name: 'Chưa xử lý', value: pending, color: '#c2382c', grad: `gradRed-${idx}` }
                      ].filter(d => d.value > 0);

                      return (
                        <div key={idx} data-reveal className="flex flex-col ui-card hover-card overflow-hidden group">
                          <div className="h-48 w-full relative bg-ink-50" id={`activity-chart-${idx}`}>
                            <ResponsiveContainer width="100%" height="100%" minWidth={100} minHeight={100}>
                              <PieChart>
                                <defs>
                                  <linearGradient id={`gradGreen-${idx}`} x1="0" y1="0" x2="0" y2="1">
                                    <stop offset="0%" stopColor="#3fbfa9" />
                                    <stop offset="100%" stopColor="#0e564f" />
                                  </linearGradient>
                                  <linearGradient id={`gradAmber-${idx}`} x1="0" y1="0" x2="0" y2="1">
                                    <stop offset="0%" stopColor="#f59102" />
                                    <stop offset="100%" stopColor="#d97400" />
                                  </linearGradient>
                                  <linearGradient id={`gradRed-${idx}`} x1="0" y1="0" x2="0" y2="1">
                                    <stop offset="0%" stopColor="#c2382c" />
                                    <stop offset="100%" stopColor="#a32a20" />
                                  </linearGradient>
                                  <filter id="vividShadow" height="150%">
                                    <feGaussianBlur in="SourceAlpha" stdDeviation="3" />
                                    <feOffset dx="0" dy="10" result="offsetblur" />
                                    <feComponentTransfer>
                                      <feFuncA type="linear" slope="0.5" />
                                    </feComponentTransfer>
                                    <feMerge>
                                      <feMergeNode />
                                      <feMergeNode in="SourceGraphic" />
                                    </feMerge>
                                  </filter>
                                </defs>
                                <Pie
                                  data={data}
                                  cx="50%"
                                  cy="50%"
                                  startAngle={90}
                                  endAngle={-270}
                                  innerRadius={35}
                                  outerRadius={75}
                                  paddingAngle={4}
                                  dataKey="value"
                                  stroke="none"
                                  filter="url(#vividShadow)"
                                  animationDuration={1800}
                                  labelLine={false}
                                  label={({ cx, cy, midAngle, innerRadius, outerRadius, percent }) => {
                                    const radius = innerRadius + (outerRadius - innerRadius) * 0.5;
                                    const x = cx + radius * Math.cos(-midAngle * (Math.PI / 180));
                                    const y = cy + radius * Math.sin(-midAngle * (Math.PI / 180));
                                    if (percent < 0.1) return null;
                                    return (
                                      <text 
                                        x={x} 
                                        y={y} 
                                        fill="white" 
                                        textAnchor="middle" 
                                        dominantBaseline="central" 
                                        className="text-[13px] font-black drop-shadow-lg"
                                      >
                                        {(percent * 100).toFixed(0)}%
                                      </text>
                                    );
                                  }}
                                >
                                  {data.map((entry, index) => (
                                    <Cell 
                                      key={`cell-${index}`} 
                                      fill={`url(#${entry.grad})`}
                                      className="transition-all duration-500 hover:opacity-80 cursor-pointer"
                                    />
                                  ))}
                                </Pie>
                                <Tooltip 
                                  content={({ active, payload }) => {
                                    if (active && payload && payload.length) {
                                      const d = payload[0].payload;
                                      return (
                                        <div className="bg-white p-3.5 rounded-lg border border-ink-200 shadow-md">
                                          <p className="overline mb-1.5">{d.name}</p>
                                          <p className="text-[20px] text-ink-black leading-none" style={{ fontWeight: 500 }}>{d.value}</p>
                                        </div>
                                      );
                                    }
                                    return null;
                                  }}
                                />
                              </PieChart>
                            </ResponsiveContainer>
                            <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 text-center pointer-events-none">
                              <p className="overline text-[11px] leading-none mb-1.5">Tổng</p>
                              <p className="font-display font-bold text-[22px] text-ink-800 leading-none"><CountUp value={entry.detected} /></p>
                            </div>
                          </div>

                          <p className="px-4 py-3 text-center text-body-sm font-semibold text-ink-800 border-t border-ink-100 leading-snug">
                            {entry.name}
                          </p>

                          {/* Chỉ số chi tiết — bấm để lọc */}
                          <div className="grid grid-cols-3 border-t border-ink-100 divide-x divide-ink-100 mt-auto">
                            <button
                              onClick={() => onStatClick(entry.name, 'processed')}
                              className="flex flex-col items-center py-3 px-1 hover:bg-brand-50 transition-colors"
                              title="Xem mục đã hoàn thành"
                            >
                              <span className="text-[11px] text-ink-400 mb-1 leading-none">Hoàn thành</span>
                              <span className="font-display font-bold text-[17px] text-success leading-none"><CountUp value={completed} /></span>
                            </button>
                            <button
                              onClick={() => onStatClick(entry.name, 'nvvh')}
                              className="flex flex-col items-center py-3 px-1 hover:bg-accent-50 transition-colors"
                              title="Xem mục đang xử lý"
                            >
                              <span className="text-[11px] text-ink-400 mb-1 leading-none">Đang xử lý</span>
                              <span className="font-display font-bold text-[17px] text-accent-600 leading-none"><CountUp value={totalStarted} /></span>
                            </button>
                            <button
                              onClick={() => onStatClick(entry.name, 'pending')}
                              className="flex flex-col items-center py-3 px-1 hover:bg-ink-50 transition-colors"
                              title="Xem mục chưa xử lý"
                            >
                              <span className="text-[11px] text-ink-400 mb-1 leading-none">Chưa xử lý</span>
                              <span className="font-display font-bold text-[17px] text-danger leading-none"><CountUp value={pending} /></span>
                            </button>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>

              <div data-reveal className="ui-card p-6 mb-6">
                <div className="mb-6">
                  <p className="overline mb-2">Nhật ký gần đây</p>
                  <h2 className="ui-heading text-h3">Hoạt động mới nhất</h2>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {isLoading ? (
                    Array(4).fill(0).map((_, i) => (
                      <div key={i} className="h-20 bg-ink-100 rounded-lg animate-pulse" />
                    ))
                  ) : recentActivities.length > 0 ? (
                    recentActivities.map((act, idx) => (
                      <div 
                        key={idx} 
                        onClick={() => onActivityClick(act.category, act.row)}
                        data-reveal
                        className="flex items-center gap-4 p-5 ui-card hover-card overflow-hidden group cursor-pointer"
                      >
                        <div className={`shrink-0 w-12 h-12 rounded-2xl flex items-center justify-center ${act.isDone ? 'bg-paper-white text-ink-black' : 'bg-blush-peach text-sienna-brown'}`}>
                          {act.isDone ? <CheckCircle2 size={20} /> : <AlertCircle size={20} />}
                        </div>
                        <div className="flex-1 min-w-0">
                          <h3 className="text-[16px] text-ink-black truncate leading-tight mb-1">
                            {act.title}
                          </h3>
                          <p className="text-[15px] text-slate-gray truncate mb-1.5">
                            📍 {act.location}
                          </p>
                    <div className="flex items-center gap-2">
                      <span className="steep-tag">
                        {act.category.split(',')[0]}
                      </span>
                      <span className="text-[13px] text-ash-gray flex items-center gap-1.5">
                        <Clock size={12} /> {act.time}
                      </span>
                    </div>
                        </div>
                        <ChevronRight size={16} className="text-smoke-gray group-hover:translate-x-1 transition-transform" />
                      </div>
                    ))
                  ) : (
                    <div className="col-span-full py-12 text-center opacity-30 flex flex-col items-center">
                      <ActivityIcon size={40} strokeWidth={1} />
                      <p className="text-[15px] mt-3">Hiện chưa có hoạt động</p>
                    </div>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                <div data-reveal="left"><AuditCharts /></div>
                <div data-reveal="right"><WastewaterChart /></div>
              </div>
            </motion.div>
          )}
          {dashboardSubTab === 'equipment-defects' && (
            <motion.div 
              key="db-defects" 
              initial={{ opacity: 0 }} 
              animate={{ opacity: 1 }} 
              className="flex-1 flex flex-col overflow-hidden w-full h-full min-h-0"
            >
              <EquipmentDefectsDashboard />
            </motion.div>
          )}
        </AnimatePresence>

        <ReportModal 
          isOpen={isReportModalOpen} 
          onClose={() => setIsReportModalOpen(false)} 
          targets={allTargets}
          onSave={handleSaveReport}
        />
        <TargetModal
          isOpen={isTargetModalOpen}
          onClose={() => { setIsTargetModalOpen(false); setEditingTarget(null); }}
          onSave={(data) => { setPendingAction({ type: 'save', data }); setIsPasswordModalOpen(true); }}
          editingTarget={editingTarget}
        />
        <BulkTargetModal
          isOpen={isBulkTargetModalOpen}
          onClose={() => setIsBulkTargetModalOpen(false)}
          onSave={(data) => {
            const newTargets = data.map(t => ({ ...t, id: `t-${Date.now()}-${Math.random().toString(36).substr(2, 9)}` }));
            setManualTargets([...newTargets, ...manualTargets]);
            setIsBulkTargetModalOpen(false);
          }}
        />
        {isPasswordModalOpen && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
            <div className="w-full max-w-sm bg-white rounded-3xl p-8 text-center shadow-2xl">
              <h3 className="text-lg font-black  mb-6">Xác thực quyền hạn</h3>
              <input 
                type="password" autoFocus placeholder="Mật khẩu (123456)" 
                value={passwordValue} onChange={(e) => setPasswordValue(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleConfirmAction()}
                className="w-full h-12 px-4 rounded-xl border border-slate-200 bg-slate-50 text-center text-sm font-black mb-6"
              />
              <div className="grid grid-cols-2 gap-4">
                <button onClick={() => setIsPasswordModalOpen(false)} className="py-3 bg-slate-100 rounded-xl text-xs font-black  text-slate-500">Hủy</button>
                <button onClick={handleConfirmAction} className="py-3 bg-blue-600 rounded-xl text-xs font-black  text-white">Xác nhận</button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  };

  // Auth Listener (Supabase)
  useEffect(() => {
    let mounted = true;
    supabase.auth.getSession().then(({ data }) => {
      if (!mounted) return;
      const mapped = mapSupabaseUser(data.session?.user ?? null);
      currentAuthUser = mapped;
      setUser(mapped);
      setAuthReady(true);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      const mapped = mapSupabaseUser(session?.user ?? null);
      currentAuthUser = mapped;
      setUser(mapped);
      setAuthReady(true);
    });
    return () => {
      mounted = false;
      sub.subscription.unsubscribe();
    };
  }, []);
  
  useEffect(() => {
    if (!user) return;
    const q = query(collection(db, 'portal_items'), orderBy('order', 'asc'));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      setDynamicPortalItems(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })));
    }, (error) => {
      console.error("Error fetching portal items:", error);
    });
    return () => unsubscribe();
  }, [user]);

  useEffect(() => {
    if (!user) return;
    const unsubscribe = onSnapshot(doc(db, 'settings', 'onedrive'), (snapshot) => {
      if (snapshot.exists()) {
        const data = snapshot.data();
        if (data && data.url) {
          setOneDriveLoginUrl(data.url);
        }
      }
    }, (error) => {
      console.error("Error fetching OneDrive settings:", error);
    });
    return () => unsubscribe();
  }, [user]);


  // Đồng hồ đếm ngược khi đang bị khoá: chạy mỗi giây, dừng khi hết khoá.
  useEffect(() => {
    if (!lockUntil || lockUntil <= Date.now()) return;
    const id = setInterval(() => {
      const now = Date.now();
      setNowTick(now);
      // Hết giờ khoá: dừng đếm và xoá thông báo cũ để nhập lại được ngay.
      if (now >= lockUntil) { setLockUntil(0); setLoginError(''); }
    }, 1000);
    return () => clearInterval(id);
  }, [lockUntil]);

  // Đổi sang tên đăng nhập khác thì soi lại trạng thái khoá của tên đó.
  useEffect(() => {
    const u = loginEmail.trim();
    if (!u) { setLockUntil(0); return; }
    const l = readLock(u);
    setLockUntil(l.until > Date.now() ? l.until : 0);
  }, [loginEmail]);

  const handleLogin = async (e?: React.FormEvent) => {
    // Đăng nhập bằng Email + Mật khẩu (tài khoản do admin tạo sẵn trong
    // Supabase). onAuthStateChange sẽ nhận phiên; ghi nhật ký truy cập ở effect
    // "Khôi phục phiên" khi `user` sẵn sàng.
    if (e) e.preventDefault();
    const username = loginEmail.trim();
    setLoginError('');
    if (!username || !loginPassword) {
      setLoginError('Vui lòng nhập đầy đủ tên đăng nhập và mật khẩu.');
      return;
    }
    // Đang trong thời gian bị khoá thì không gọi máy chủ nữa.
    const lock = readLock(username);
    if (lock.until > Date.now()) {
      setLockUntil(lock.until);
      setLoginError(
        `Bạn đã nhập sai mật khẩu ${MAX_LOGIN_FAILS} lần. Vui lòng thử lại sau ${fmtRemain(lock.until - Date.now())}.`
      );
      return;
    }
    setLoginLoading(true);
    try {
      // Đăng nhập qua Edge Function để số lần nhập sai được đếm PHÍA MÁY CHỦ
      // (xoá bộ nhớ trình duyệt không lách được). Nếu hàm chưa deploy thì
      // quay về cách gọi trực tiếp, lúc đó chỉ còn bộ đếm ở máy.
      let guarded = false;
      try {
        if (loginGuardUnavailable) throw new Error('login-guard chưa sẵn sàng');
        const { data, error: fnErr } = await supabase.functions.invoke(LOGIN_GUARD_FN, {
          body: { username, password: loginPassword },
        });

        // Lỗi HTTP: đọc phần thân để lấy đúng câu thông báo và thời gian khoá.
        if (fnErr) {
          const ctx: any = (fnErr as any).context;
          const payload = ctx && typeof ctx.json === 'function' ? await ctx.json().catch(() => null) : null;
          if (payload?.locked) {
            const until = Date.now() + Number(payload.retryAfterMs || LOCK_MINUTES * 60 * 1000);
            writeLock(username, { fails: MAX_LOGIN_FAILS, until });
            setLockUntil(until);
            setLoginLoading(false);
            return;
          }
          if (payload?.error) {
            // Hàm có chạy và đã từ chối → tin theo kết quả của máy chủ.
            const left = typeof payload.remaining === 'number'
              ? ` Còn ${payload.remaining} lần thử trước khi bị khoá ${LOCK_MINUTES} phút.`
              : '';
            setLoginError(payload.error + left);
            setLoginLoading(false);
            return;
          }
          throw fnErr;   // không đọc được phần thân → coi như hàm chưa sẵn sàng
        }

        if (data?.ok && data.access_token && data.refresh_token) {
          const { error: sessErr } = await supabase.auth.setSession({
            access_token: data.access_token,
            refresh_token: data.refresh_token,
          });
          if (sessErr) throw sessErr;
          guarded = true;
        }
      } catch (fnFail) {
        // Hàm chưa deploy hoặc không gọi được: không chặn người dùng đăng nhập.
        loginGuardUnavailable = true;
        console.warn('login-guard không dùng được, dùng đăng nhập trực tiếp:', fnFail);
      }

      if (!guarded) {
        const { error } = await supabase.auth.signInWithPassword({
          email: usernameToEmail(username),
          password: loginPassword,
        });
        if (error) throw error;
      }
      clearLock(username);        // đăng nhập được thì xoá bộ đếm sai
      setLockUntil(0);
      // Đánh dấu đây là lần đăng nhập chủ động để effect ghi nhật ký "Đăng nhập".
      freshLoginRef.current = true;
      // Ghi nhớ hoặc xoá thông tin đăng nhập theo lựa chọn của người dùng.
      try {
        if (rememberMe) {
          localStorage.setItem('ialy.remember', '1');
          localStorage.setItem('ialy.user', username);
          localStorage.setItem('ialy.pass', loginPassword);
        } else {
          localStorage.removeItem('ialy.remember');
          localStorage.removeItem('ialy.user');
          localStorage.removeItem('ialy.pass');
        }
      } catch { /* localStorage không khả dụng */ }
      if (!rememberMe) setLoginPassword('');
    } catch (error: any) {
      console.error("Login failed:", error);
      const raw = error?.message || '';
      // Chỉ tính là "nhập sai" khi máy chủ báo sai thông tin đăng nhập —
      // lỗi mạng hay tài khoản chưa kích hoạt thì không nên bị khoá.
      let lockMsg = '';
      if (/invalid login credentials/i.test(raw)) {
        const prev = readLock(username);
        const fails = prev.fails + 1;
        if (fails >= MAX_LOGIN_FAILS) {
          const until = Date.now() + LOCK_MINUTES * 60 * 1000;
          writeLock(username, { fails, until });
          setLockUntil(until);
          lockMsg = `Bạn đã nhập sai mật khẩu ${MAX_LOGIN_FAILS} lần. Tài khoản tạm khoá ${LOCK_MINUTES} phút, vui lòng thử lại sau.`;
        } else {
          writeLock(username, { fails, until: 0 });
          lockMsg = `Tên đăng nhập hoặc mật khẩu không đúng. Còn ${MAX_LOGIN_FAILS - fails} lần thử trước khi bị khoá ${LOCK_MINUTES} phút.`;
        }
      }
      const msg = lockMsg
        ? lockMsg
        : /invalid login credentials/i.test(raw)
        ? 'Tên đăng nhập hoặc mật khẩu không đúng.'
        : /email not confirmed/i.test(raw)
        ? 'Tài khoản chưa được kích hoạt. Liên hệ quản trị viên.'
        : /network|fetch/i.test(raw)
        ? 'Không kết nối được máy chủ. Kiểm tra lại mạng.'
        : `Đăng nhập thất bại: ${raw || 'Không xác định'}`;
      setLoginError(msg);
    } finally {
      setLoginLoading(false);
    }
  };

  const handleChangePassword = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (newPw.length < 6) {
      setNotification({ message: 'Mật khẩu mới phải từ 6 ký tự trở lên.', type: 'error' });
      setTimeout(() => setNotification(null), 4000);
      return;
    }
    if (newPw !== newPw2) {
      setNotification({ message: 'Xác nhận mật khẩu không khớp.', type: 'error' });
      setTimeout(() => setNotification(null), 4000);
      return;
    }
    setPwLoading(true);
    try {
      const { error } = await supabase.auth.updateUser({ password: newPw });
      if (error) throw error;
      setNewPw('');
      setNewPw2('');
      setChangePwOpen(false);
      setNotification({ message: 'Đổi mật khẩu thành công!', type: 'success' });
      setTimeout(() => setNotification(null), 4000);
      logActivity('Đổi mật khẩu', 'Người dùng tự đổi mật khẩu');
    } catch (error: any) {
      console.error('Change password failed:', error);
      setNotification({ message: 'Đổi mật khẩu thất bại: ' + (error?.message || 'Không xác định'), type: 'error' });
      setTimeout(() => setNotification(null), 5000);
    } finally {
      setPwLoading(false);
    }
  };

  // Chức vụ và Kíp là danh sách cố định (dropdown).
  const CHUC_VU_OPTIONS = ['Quản đốc', 'Phó Quản Đốc'];
  const KIP_OPTIONS = ['1', '2', '3', '4', '5', 'HC'];

  const openProfile = () => {
    setPfName(user?.fullName || '');
    setPfTitle(user?.title || '');
    setPfTeam(user?.team || '');
    setProfileOpen(true);
  };

  const handleSaveProfile = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const name = pfName.trim();
    if (!name) {
      setNotification({ message: 'Vui lòng nhập tên.', type: 'error' });
      setTimeout(() => setNotification(null), 4000);
      return;
    }
    setPfLoading(true);
    try {
      // Lưu vào user_metadata của Supabase. mapSupabaseUser đọc full_name/title/team.
      const { data, error } = await supabase.auth.updateUser({
        data: { full_name: name, title: pfTitle || null, team: pfTeam || null },
      });
      if (error) throw error;
      // Cập nhật ngay state user để giao diện phản ánh tức thì.
      if (data?.user) setUser(mapSupabaseUser(data.user));
      setProfileOpen(false);
      setNotification({ message: 'Cập nhật hồ sơ thành công!', type: 'success' });
      setTimeout(() => setNotification(null), 4000);
      logActivity('Cập nhật hồ sơ', `Tên: ${name}${pfTitle ? ` · ${pfTitle}` : ''}${pfTeam ? ` · Kíp ${pfTeam}` : ''}`);
    } catch (error: any) {
      console.error('Update profile failed:', error);
      setNotification({ message: 'Cập nhật hồ sơ thất bại: ' + (error?.message || 'Không xác định'), type: 'error' });
      setTimeout(() => setNotification(null), 5000);
    } finally {
      setPfLoading(false);
    }
  };


  // Tự động dọn dẹp lịch sử đăng nhập cũ hơn 1 tháng (xoá để ghi đè bằng dữ
  // liệu mới). Chỉ admin mới có quyền xoá (RLS logs_delete), nên bỏ qua nếu
  // không phải admin để tránh lỗi 403 vô hại.
  const cleanupOldData = useCallback(async () => {
    if (!user || !isAdmin) return;
    try {
      const oneMonthAgo = new Date();
      oneMonthAgo.setMonth(oneMonthAgo.getMonth() - 1);

      // Xoá theo lô 50 bản ghi mỗi lần cho tới khi hết bản ghi quá 1 tháng.
      let totalRemoved = 0;
      for (let i = 0; i < 40; i++) {
        const oldLogsQuery = query(
          collection(db, 'activity_logs'),
          where('timestamp', '<', oneMonthAgo),
          limit(50)
        );
        const logSnap = await getDocs(oldLogsQuery);
        if (logSnap.empty) break;
        await Promise.all(logSnap.docs.map(d => deleteDoc(d.ref)));
        totalRemoved += logSnap.size;
        if (logSnap.size < 50) break;
      }
      if (totalRemoved > 0) {
        console.log(`🧹 Đã xoá ${totalRemoved} lịch sử đăng nhập cũ hơn 1 tháng.`);
      }

      // --- Xoá tệp đính kèm ở tab Thông báo quá 5 ngày ---
      // Chỉ xoá TỆP trong Storage, giữ nguyên tin nhắn. Giao diện tự tính tuổi
      // tin nhắn để hiện "tệp đã hết hạn", nên không cần sửa bản ghi (tin nhắn
      // vẫn bất biến, không cần policy update).
      const fiveDaysAgo = new Date();
      fiveDaysAgo.setDate(fiveDaysAgo.getDate() - FORUM_MEDIA_TTL_DAYS);
      const { data: oldMsgs, error: qErr } = await supabase
        .from('forum_messages')
        .select('id, mediaPath, createdAt')
        .not('mediaPath', 'is', null)
        .lt('createdAt', fiveDaysAgo.toISOString())
        .limit(500);
      if (!qErr && oldMsgs && oldMsgs.length > 0) {
        const paths = oldMsgs.map((m: any) => m.mediaPath).filter(Boolean);
        // Xoá theo lô 100 tệp. Xoá lại tệp đã xoá là vô hại nên chạy lại được.
        for (let i = 0; i < paths.length; i += 100) {
          await supabase.storage.from('forum-media').remove(paths.slice(i, i + 100));
        }
        console.log(`🧹 Đã xoá ${paths.length} tệp đính kèm quá ${FORUM_MEDIA_TTL_DAYS} ngày.`);
      }
    } catch (error) {
      console.error("Lỗi khi dọn dẹp dữ liệu cũ:", error);
    }
  }, [user, isAdmin]);

  useEffect(() => {
    if (user) {
      // Đợi một chút sau khi load xong rồi mới dọn dẹp để không ảnh hưởng hiệu năng ban đầu
      const timer = setTimeout(() => {
        cleanupOldData();
      }, 5000);
      return () => clearTimeout(timer);
    }
  }, [user, cleanupOldData]);


  const handleSaveOneDriveUrl = async () => {
    try {
      await setDoc(doc(db, 'settings', 'onedrive'), {
        url: editingOneDriveUrl,
        updatedAt: serverTimestamp()
      }, { merge: true });
      setNotification({ message: 'Đã cập nhật liên kết đăng nhập OneDrive thành công!', type: 'success' });
      setIsOneDriveModalOpen(false);
    } catch (error: any) {
      console.error("Error saving OneDrive URL:", error);
      setNotification({ message: 'Lỗi khi lưu liên kết: ' + (error.message || 'Không xác định'), type: 'error' });
    }
  };

  if (!authReady) {
    return (
      <div className="fixed inset-0 bg-paper-white flex items-center justify-center">
        <div className="w-8 h-8 border-2 border-hairline border-t-ink-black rounded-full animate-spin" />
      </div>
    );
  }

  const lockRemainMs = lockUntil - nowTick;
  const locked = lockRemainMs > 0;

  if (!user) {
    // Màn hình đăng nhập theo nhận diện EVN: thẻ trắng bo tròn, logo ngôi sao
    // bốn cánh, tiêu đề in hoa xanh đậm, ô nhập nền xám nhạt có icon.
    return (
      <div className="fixed inset-0 z-50 overflow-y-auto bg-black flex items-center justify-center lg:justify-end p-4 sm:p-6 lg:pr-[7vw]">
        {/* Nền video toàn màn hình kiểu spacex.com */}
        <HeroVideo src="/videos/ialy-0041.mp4" poster="/videos/ialy-0041.jpg" className="fixed" />
        <div className="fixed inset-0 bg-gradient-to-r from-black/75 via-black/35 to-black/60 pointer-events-none" />
        <div className="hidden lg:block fixed left-[7vw] bottom-[12vh] max-w-[560px] text-white pointer-events-none">
          <p className="text-[13px] font-semibold tracking-[0.35em] text-white/70 mb-4">CÔNG TY THUỶ ĐIỆN IALY</p>
          <h2 className="font-display text-white text-[56px] xl:text-[68px] font-extrabold uppercase leading-[0.98] tracking-[-0.01em]">
            Vận hành<br />an toàn – tin cậy
          </h2>
        </div>
        <motion.div
          initial={{ y: 14, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ duration: 0.35 }}
          className="relative w-full max-w-[420px] my-auto bg-black/55 backdrop-blur-xl border border-white/15 text-white overflow-hidden"
        >
          {/* ---- Đầu thẻ: logo EVN + tên ứng dụng ---- */}
          <div className="px-7 sm:px-8 pt-7 pb-6 text-center">
            <div className="inline-flex items-center justify-center px-4 py-2.5 bg-white">
              {/* Logo EVN (đã gồm chữ EVN + tên tập đoàn) — đặt trong public/ */}
              <img
                src="/evn-logo.png"
                alt="Logo Tập đoàn Điện lực Việt Nam"
                width={132}
                height={132}
                className="w-[110px] h-auto select-none"
                draggable={false}
              />
            </div>

            <h1 className="mt-5 text-[22px] sm:text-[25px] font-extrabold uppercase leading-[1.16] tracking-[0.02em] text-white">
              Cổng thông tin & Tiện ích
              <br />
              Vận hành Ialy
            </h1>
          </div>

          <div className="h-px bg-white/15" />

          {/* ---- Biểu mẫu đăng nhập ---- */}
          <form onSubmit={handleLogin} className="px-7 sm:px-8 py-6 space-y-4">
            <div>
              <label htmlFor="login-user" className="block text-[11px] font-bold tracking-[0.2em] text-white/70 mb-2">
                TÊN ĐĂNG NHẬP
              </label>
              <div className="relative">
                <UserIcon size={17} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-white/50 pointer-events-none" />
                <input
                  id="login-user"
                  type="text"
                  autoComplete="username"
                  value={loginEmail}
                  onChange={(e) => { setLoginEmail(e.target.value); if (loginError) setLoginError(''); }}
                  placeholder="Tên đăng nhập"
                  className="w-full pl-11 pr-4 py-3 bg-white/10 border border-white/20 text-[15px] text-white placeholder:text-white/40 focus:outline-none focus:bg-white/15 focus:border-white transition"
                />
              </div>
            </div>

            <div>
              <label htmlFor="login-pass" className="block text-[11px] font-bold tracking-[0.2em] text-white/70 mb-2">
                MẬT KHẨU
              </label>
              <div className="relative">
                <Lock size={17} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-white/50 pointer-events-none" />
                <input
                  id="login-pass"
                  type={showPw ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={loginPassword}
                  onChange={(e) => { setLoginPassword(e.target.value); if (loginError) setLoginError(''); }}
                  placeholder="••••••••"
                  className="w-full pl-11 pr-12 py-3 bg-white/10 border border-white/20 text-[15px] text-white placeholder:text-white/40 focus:outline-none focus:bg-white/15 focus:border-white transition"
                />
                <button
                  type="button"
                  onClick={() => setShowPw((v) => !v)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-white/60 hover:text-white hover:bg-white/10 transition"
                  aria-label={showPw ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                >
                  {showPw ? <EyeOff size={17} /> : <Eye size={17} />}
                </button>
              </div>
            </div>

            <label className="flex items-center gap-2.5 cursor-pointer select-none w-fit">
              <input
                type="checkbox"
                checked={rememberMe}
                onChange={(e) => setRememberMe(e.target.checked)}
                className="sr-only"
              />
              <span
                className={cn(
                  'w-[20px] h-[20px] border-2 flex items-center justify-center shrink-0 transition',
                  rememberMe ? 'bg-white border-white' : 'bg-transparent border-white/50'
                )}
              >
                {rememberMe && <Check size={14} className="text-black" strokeWidth={3.5} />}
              </span>
              <span className="text-[12px] font-bold tracking-[0.12em] text-white/80">GHI NHỚ ĐĂNG NHẬP</span>
            </label>

            {(locked || loginError) && (
              <div
                role="alert"
                className="flex items-start gap-2.5 px-3.5 py-3 bg-red-500/15 border border-red-400/50 text-[13.5px] leading-snug text-red-200"
              >
                <AlertCircle size={16} className="shrink-0 mt-0.5" />
                <span>
                  {locked
                    ? `Đã nhập sai mật khẩu ${MAX_LOGIN_FAILS} lần. Vui lòng thử lại sau ${fmtRemain(lockRemainMs)}.`
                    : loginError}
                </span>
              </div>
            )}

            <button
              type="submit"
              disabled={loginLoading || locked}
              className="w-full flex items-center justify-center gap-2.5 py-3.5 border-2 border-white text-white text-[14px] font-bold tracking-[0.2em] hover:bg-white hover:text-black active:translate-y-px disabled:opacity-60 disabled:cursor-not-allowed transition-colors duration-300"
            >
              {loginLoading ? (
                'ĐANG ĐĂNG NHẬP…'
              ) : (
                <>
                  ĐĂNG NHẬP HỆ THỐNG <ArrowRight size={18} />
                </>
              )}
            </button>

            <p className="text-[12px] leading-relaxed text-center text-white/50 pt-3 border-t border-white/10">
              Tài khoản do quản trị viên cấp. Liên hệ admin nếu cần quyền truy cập.
            </p>
          </form>

          {/* ---- Chân thẻ ---- */}
          <div className="px-7 sm:px-8 py-4 bg-black/40 border-t border-white/10 text-center">
            <p className="text-[11px] leading-relaxed tracking-wide text-white/50">
              © 2026 CÔNG TY THUỶ ĐIỆN IALY – TẬP ĐOÀN ĐIỆN LỰC VIỆT NAM
            </p>
            <p className="text-[10.5px] text-white/35 mt-1">Phiên bản 2026.07.09</p>
          </div>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-screen overflow-hidden bg-paper-white font-sans">
      {/* ===================== APP SHELL — HEADER ===================== */}
      <header className="shrink-0 z-[200] bg-black text-white border-b border-white/10">
        {/* Hàng chính */}
        <div className="h-16 flex items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
          {/* Trái: hamburger (mobile) + thương hiệu */}
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <button
              onClick={() => setMobileNavOpen(true)}
              className="lg:hidden w-10 h-10 -ml-1 flex items-center justify-center rounded-md text-white/80 hover:bg-white/10 transition-colors"
              aria-label="Mở menu điều hướng"
            >
              <Menu size={20} />
            </button>
            <button onClick={() => setMainView('portal')} className="flex items-center gap-2.5 shrink-0">
              <div className="w-9 h-9 rounded-md flex items-center justify-center text-white font-display font-bold text-[15px]" style={{ background: 'var(--gradient-brand)' }}>IA</div>
              <div className="flex-col hidden sm:flex text-left leading-none">
                <span className="font-display font-extrabold text-[16px] tracking-[0.28em] text-white">VHIALY</span>
                <span className="text-[10px] tracking-[0.14em] uppercase text-white/50 mt-1">Ứng dụng dùng chung</span>
              </div>
            </button>
          </div>

          {/* Giữa: nav desktop */}
          <nav className="hidden lg:flex items-center gap-1 h-16">
            {NAV_ITEMS.filter(item => !item.adminOnly || isAdmin).map(item => {
              const Icon = item.icon;
              const active = mainView === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => setMainView(item.id)}
                  className={cn(NAV_LINK, active ? NAV_LINK_ACTIVE : NAV_LINK_IDLE)}
                >
                  <Icon size={16} />
                  {item.label}
                  {item.hasBadge && forumAttention > 0 && (
                    <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-accent-500 text-ink-900 text-[11px] font-semibold flex items-center justify-center">
                      {forumAttention}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          {/* Phải: OneDrive + menu người dùng */}
          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <button
              onClick={() => {
                setEditingOneDriveUrl(oneDriveLoginUrl);
                setIsOneDriveModalOpen(true);
              }}
              className={cn('inline-flex items-center gap-2 text-[12px] font-semibold uppercase tracking-[0.1em] py-2 px-3 border transition-colors', isOneDriveVerified ? 'border-white/20 text-white/70 hover:text-white' : 'border-white text-white hover:bg-white hover:text-black')}
            >
              {isOneDriveVerified ? <CheckCircle2 size={15} /> : <Cloud size={15} />}
              <span className="hidden md:inline">{isOneDriveVerified ? 'Đã kết nối OneDrive' : 'Xác thực OneDrive'}</span>
            </button>

            {/* Menu người dùng */}
            <div className="relative">
              <button
                onClick={() => setUserMenuOpen(o => !o)}
                className="flex items-center gap-2 pl-1 pr-1.5 py-1 rounded-full hover:bg-white/10 transition-colors"
              >
                <div className="w-8 h-8 rounded-full bg-brand-100 text-brand-700 flex items-center justify-center text-[13px] font-semibold">
                  {user.email?.[0].toUpperCase()}
                </div>
                <ChevronDown size={15} className={cn('text-white/60 transition-transform', userMenuOpen && 'rotate-180')} />
              </button>

              <AnimatePresence>
                {userMenuOpen && (
                  <>
                    <div className="fixed inset-0 z-[240]" onClick={() => setUserMenuOpen(false)} />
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
                            <p className="text-body-sm font-medium text-ink-800 truncate">{user.fullName || displayUsername(user.email)}</p>
                            <p className="text-caption text-ink-400 truncate">@{displayUsername(user.email)}</p>
                          </div>
                        </div>
                        {(user.title || user.team) && (
                          <div className="mt-3 space-y-1">
                            {user.title && (
                              <p className="text-caption text-ink-600"><span className="text-ink-400">Chức vụ:</span> {user.title}</p>
                            )}
                            {user.team && (
                              <p className="text-caption text-ink-600"><span className="text-ink-400">Kíp:</span> {user.team}</p>
                            )}
                          </div>
                        )}
                        <span className={cn(
                          'inline-flex items-center gap-1 mt-3 px-2 py-0.5 rounded-full text-[11px] font-semibold',
                          isAdmin ? 'bg-accent-100 text-accent-800' : 'bg-brand-50 text-brand-700'
                        )}>
                          <ShieldCheck size={12} />
                          {isAdmin ? 'Quản trị viên' : 'Người dùng'}
                        </span>
                      </div>
                      <button
                        onClick={() => { setUserMenuOpen(false); openProfile(); }}
                        className="w-full flex items-center gap-2.5 px-4 py-3 text-body-sm text-ink-600 hover:bg-ink-50 hover:text-brand-600 transition-colors border-b border-ink-100"
                      >
                        <Settings size={16} />
                        Cập nhật hồ sơ
                      </button>
                      <button
                        onClick={() => { setUserMenuOpen(false); setShowNewPw(false); setChangePwOpen(true); }}
                        className="w-full flex items-center gap-2.5 px-4 py-3 text-body-sm text-ink-600 hover:bg-ink-50 hover:text-brand-600 transition-colors border-b border-ink-100"
                      >
                        <ShieldCheck size={16} />
                        Đổi mật khẩu
                      </button>
                      <button
                        onClick={() => { setUserMenuOpen(false); supabase.auth.signOut(); }}
                        className="w-full flex items-center gap-2.5 px-4 py-3 text-body-sm text-ink-600 hover:bg-ink-50 hover:text-danger transition-colors"
                      >
                        <LogOut size={16} />
                        Đăng xuất
                      </button>
                    </motion.div>
                  </>
                )}
              </AnimatePresence>
            </div>
          </div>
        </div>

        {/* Breadcrumb */}
        <div className="h-9 flex items-center gap-2 px-4 sm:px-6 lg:px-8 border-t border-white/10 bg-[#0b0b0b]">
          <button onClick={() => setMainView('portal')} className="flex items-center text-white/50 hover:text-white transition-colors">
            <Home size={13} />
          </button>
          <ChevronRight size={13} className="text-white/30" />
          <span className="text-[11.5px] font-semibold uppercase tracking-[0.12em] text-white/85">{VIEW_LABELS[mainView]}</span>
          {(() => {
            const sub =
              mainView === 'portal'
                ? PORTAL_CAT_LABELS[portalTab]
                : mainView === 'dashboard'
                ? (dashboardSubTab === 'equipment-defects' ? 'Tồn tại thiết bị' : 'Biểu đồ vận hành')
                : mainView === 'repository'
                ? 'Thông báo & Góp ý'
                : null;
            return sub ? (
              <>
                <ChevronRight size={13} className="text-white/30" />
                <span className="text-[11.5px] uppercase tracking-[0.1em] text-white/50 truncate max-w-[45vw] sm:max-w-[320px]">{sub}</span>
              </>
            ) : null;
          })()}
        </div>
      </header>

      {/* ===================== OFFCANVAS NAV (MOBILE) ===================== */}
      <AnimatePresence>
        {mobileNavOpen && (
          <div className="lg:hidden fixed inset-0 z-[300]">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 bg-ink-900/40 backdrop-blur-sm"
              onClick={() => setMobileNavOpen(false)}
            />
            <motion.aside
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ type: 'tween', duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
              className="absolute inset-y-0 left-0 w-[82%] max-w-[320px] bg-white shadow-xl flex flex-col"
            >
              <div className="h-16 flex items-center justify-between px-5 border-b border-ink-100">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-md flex items-center justify-center text-white font-display font-bold text-[15px]" style={{ background: 'var(--gradient-brand)' }}>IA</div>
                  <div className="flex flex-col leading-none">
                    <span className="font-display font-bold text-[15px] text-ink-800">VHIALY</span>
                    <span className="text-[11px] text-ink-400 mt-1">Ứng dụng dùng chung</span>
                  </div>
                </div>
                <button onClick={() => setMobileNavOpen(false)} className="w-9 h-9 flex items-center justify-center rounded-md text-ink-500 hover:bg-ink-50 transition-colors" aria-label="Đóng menu">
                  <X size={18} />
                </button>
              </div>
              <nav className="flex-1 overflow-y-auto p-3">
                {NAV_ITEMS.filter(item => !item.adminOnly || isAdmin).map(item => {
                  const Icon = item.icon;
                  const active = mainView === item.id;
                  return (
                    <button
                      key={item.id}
                      onClick={() => { setMainView(item.id); setMobileNavOpen(false); }}
                      className={cn(
                        'w-full flex items-center gap-3 px-4 py-3 rounded-md text-body-sm font-medium transition-colors',
                        active ? 'bg-brand-700 text-white' : 'text-ink-600 hover:bg-ink-50'
                      )}
                    >
                      <Icon size={18} className={active ? 'text-white' : 'text-ink-400'} />
                      <span className="flex-1 text-left">{item.label}</span>
                      {item.hasBadge && forumAttention > 0 && (
                        <span className={cn(
                          'min-w-[20px] h-5 px-1.5 rounded-full text-[11px] font-semibold flex items-center justify-center',
                          active ? 'bg-white/20 text-white' : 'bg-accent-500 text-ink-900'
                        )}>
                          {forumAttention}
                        </span>
                      )}
                    </button>
                  );
                })}
              </nav>
              <div className="p-3 border-t border-ink-100 space-y-1">
                {user && (
                  <div className="px-4 py-2">
                    <p className="text-body-sm font-medium text-ink-800 truncate">{user.fullName || displayUsername(user.email)}</p>
                    <p className="text-caption text-ink-400 truncate">
                      @{displayUsername(user.email)}
                      {user.title ? ` · ${user.title}` : ''}
                      {user.team ? ` · ${user.team}` : ''}
                    </p>
                  </div>
                )}
                <button
                  onClick={() => { setMobileNavOpen(false); openProfile(); }}
                  className="w-full flex items-center gap-2.5 px-4 py-3 rounded-md text-body-sm text-ink-600 hover:bg-ink-50 hover:text-brand-600 transition-colors"
                >
                  <Settings size={16} />
                  Cập nhật hồ sơ
                </button>
                <button
                  onClick={() => { setMobileNavOpen(false); setShowNewPw(false); setChangePwOpen(true); }}
                  className="w-full flex items-center gap-2.5 px-4 py-3 rounded-md text-body-sm text-ink-600 hover:bg-ink-50 hover:text-brand-600 transition-colors"
                >
                  <ShieldCheck size={16} />
                  Đổi mật khẩu
                </button>
                <button
                  onClick={() => { setMobileNavOpen(false); supabase.auth.signOut(); }}
                  className="w-full flex items-center gap-2.5 px-4 py-3 rounded-md text-body-sm text-ink-600 hover:bg-ink-50 hover:text-danger transition-colors"
                >
                  <LogOut size={16} />
                  Đăng xuất
                </button>
              </div>
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      <AnimatePresence mode="wait">
        {mainView === 'repository' ? (
              <motion.div
                key="repository"
                initial={{ opacity: 0, scale: 0.98 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 1.02 }}
                className="flex-1 flex flex-col overflow-hidden bg-fog-white"
              >
                <ForumChat
                  user={user}
                  isAdmin={!!isAdmin}
                  logActivity={logActivity}
                  notif={forumNotif}
                />
              </motion.div>
        ) : mainView === 'dashboard' ? (
          <motion.div 
            key="dashboard"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className={cn(
              "flex-1 flex flex-col overflow-hidden bg-fog-white",
              dashboardSubTab !== 'equipment-defects' && "overflow-y-auto p-8 custom-scrollbar"
            )}
          >
            <div className={cn(
              "flex-1 flex flex-col min-h-0",
              dashboardSubTab !== 'equipment-defects' && "max-w-7xl mx-auto space-y-12 pb-16 w-full"
            )}>
              {renderDashboardModule()}
            </div>
          </motion.div>
        ) : mainView === 'admin' ? (
          <motion.div 
            key="admin"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className="flex-1 overflow-y-auto bg-fog-white p-4 sm:p-8 custom-scrollbar"
          >
            <div className="max-w-7xl mx-auto pb-16">
              {isAdmin && <AdminManager currentEmail={user?.email ?? null} />}
              <AdminMonitor currentEmail={user.email} logActivity={logActivity} />
            </div>
          </motion.div>
        ) : (
        <motion.div 
          key="portal"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -10 }}
          className="flex-1 flex flex-col overflow-y-auto custom-scrollbar bg-fog-white"
        >
                {/* Hero kiểu spacex.com — hai màn video toàn khung */}
                <section className="relative shrink-0 h-[calc(100vh-100px)] min-h-[520px] bg-black text-white overflow-hidden">
                  <HeroVideo src="/videos/ialy-0041.mp4" poster="/videos/ialy-0041.jpg" />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/20 to-black/30" />
                  <div className="relative z-10 h-full max-w-[1400px] mx-auto px-6 sm:px-10 lg:px-16 flex flex-col justify-end pb-[10vh]">
                    
                    <h2 className="font-display text-white text-[40px] sm:text-[60px] lg:text-[76px] font-extrabold uppercase leading-[0.95] tracking-[-0.01em] max-w-[900px]">
                    Cổng thông tin & Tiện ích<br />vận hành Ialy
                    </h2>
                    <div className="mt-8 grid grid-cols-2 sm:flex gap-3 max-w-[420px] sm:max-w-none">
                      <button onClick={() => document.getElementById('portal-content')?.scrollIntoView({ behavior: 'smooth' })} className="spx-btn">Khám phá</button>
                      <button onClick={() => setMainView('repository')} className="spx-btn spx-btn-dim">Thông báo</button>
                    </div>
                  </div>
                  <button
                    onClick={() => document.getElementById('portal-content')?.scrollIntoView({ behavior: 'smooth' })}
                    className="absolute bottom-6 left-1/2 -translate-x-1/2 z-10 text-white/60 hover:text-white animate-bounce"
                    aria-label="Cuộn xuống"
                  >
                    <ChevronDown size={28} />
                  </button>
                </section>

                {/* Thanh chọn nhóm — dính trên cùng khi cuộn */}
                <div id="portal-content" className="shrink-0 bg-black border-t border-white/10 sticky top-0 z-40">
                  <div className="pointer-events-none absolute right-0 top-0 bottom-0 w-10 bg-gradient-to-l from-black to-transparent sm:hidden" />
                  <div className="max-w-7xl mx-auto px-6 flex gap-1 overflow-x-auto no-scrollbar">
                    {PORTAL_TABS.map((tab) => (
                      <button
                        key={tab.id}
                        onClick={() => setPortalTab(tab.id)}
                        className={cn(
                          'relative shrink-0 px-4 py-4 text-[12px] font-semibold uppercase tracking-[0.14em] transition-colors',
                          portalTab === tab.id ? 'text-white after:absolute after:inset-x-4 after:bottom-0 after:h-[2px] after:bg-white' : 'text-white/55 hover:text-white'
                        )}
                      >
                        {tab.tab}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Content section */}
                <div className="p-6 max-w-7xl mx-auto w-full space-y-6">
                  {/* Tìm kiếm nhanh đầu mục */}
                  <div data-reveal className="relative z-30">
                    <div className="relative">
                      <Search size={19} className="absolute left-4 top-1/2 -translate-y-1/2 text-ink-400 pointer-events-none" />
                      <input
                        type="text"
                        value={portalSearch}
                        onChange={(e) => setPortalSearch(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Escape') setPortalSearch('');
                          if (e.key === 'Enter' && portalSearchResults[0]) {
                            window.open(portalSearchResults[0].href, '_blank', 'noopener,noreferrer');
                          }
                        }}
                        placeholder="Tìm nhanh tài liệu, quy trình…"
                        title="Tìm nhanh đầu mục, tài liệu, quy trình (vd: kpi, nhật ký)"
                        className="w-full h-14 pl-12 pr-11 rounded-lg bg-white border border-ink-200 text-body text-ink-800 shadow-sm outline-none transition-colors focus:border-brand-500 focus:ring-2 focus:ring-brand-500/15 placeholder:text-ink-400"
                      />
                      {portalSearch && (
                        <button
                          onClick={() => setPortalSearch('')}
                          className="absolute right-3 top-1/2 -translate-y-1/2 w-8 h-8 flex items-center justify-center rounded-md text-ink-400 hover:text-ink-800 hover:bg-ink-50 transition-colors"
                          aria-label="Xoá tìm kiếm"
                        >
                          <X size={17} />
                        </button>
                      )}
                    </div>

                    {portalSearch.trim() && (
                      <div className="absolute left-0 right-0 mt-2 bg-white border border-ink-200 rounded-lg shadow-lg overflow-hidden max-h-[420px] overflow-y-auto custom-scrollbar">
                        {portalSearchResults.length > 0 ? (
                          <>
                            <div className="px-4 py-2.5 text-caption text-ink-400 border-b border-ink-100 bg-ink-50/60">
                              {portalSearchResults.length} kết quả — bấm để mở trong tab mới
                            </div>
                            {portalSearchResults.map((r, i) => (
                              <a
                                key={i}
                                href={r.href}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="group flex items-center gap-3 px-4 py-3 border-b border-ink-100 last:border-none hover:bg-brand-50 transition-colors"
                              >
                                <span className="w-8 h-8 shrink-0 rounded-md bg-brand-50 group-hover:bg-white flex items-center justify-center text-[15px] transition-colors">
                                  {r.icon || '📄'}
                                </span>
                                <div className="min-w-0 flex-1">
                                  <div className="text-body-sm font-medium text-ink-800 truncate group-hover:text-brand-700 transition-colors">
                                    {r.label}
                                  </div>
                                  <div className="flex items-center gap-1 text-caption text-ink-400 truncate">
                                    <CornerDownRight size={12} className="shrink-0" />
                                    <span className="truncate">{r.path.join(' › ')}</span>
                                  </div>
                                </div>
                                <span className={cn(
                                  'shrink-0 px-2 py-0.5 rounded-full text-[11px] font-semibold',
                                  PORTAL_CAT_BADGE[r.category] || 'bg-ink-100 text-ink-600'
                                )}>
                                  {PORTAL_CAT_LABELS[r.category]}
                                </span>
                                <ExternalLink size={14} className="shrink-0 text-ink-300 opacity-0 group-hover:opacity-100 transition-opacity" />
                              </a>
                            ))}
                          </>
                        ) : (
                          <div className="px-4 py-8 text-center">
                            <Search size={26} className="mx-auto text-ink-300 mb-2" strokeWidth={1.5} />
                            <p className="text-body-sm text-ink-500">Không tìm thấy đầu mục nào khớp “{portalSearch.trim()}”.</p>
                            <p className="text-caption text-ink-400 mt-1">Thử từ khoá ngắn hơn hoặc không dấu.</p>
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* OneDrive Authentication Quick Action Banner */}
                  {!isOneDriveVerified && (
                    <div data-reveal className="steep-accent p-8 md:p-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
                      <div className="max-w-[640px]">
                        <h4 className="steep-heading text-[26px] text-sienna-brown mb-2.5">
                          Chưa mở được tài liệu OneDrive/SharePoint?
                        </h4>
                        <p className="text-[17px] leading-[1.35] text-sienna-brown/80">
                          Xác thực tài khoản EVN một lần duy nhất để mở thẳng tất cả bản vẽ, quy trình và nhật ký vận hành.
                        </p>
                      </div>
                      <button
                        onClick={() => {
                          setEditingOneDriveUrl(oneDriveLoginUrl);
                          setIsOneDriveModalOpen(true);
                        }}
                        className="steep-pill shrink-0 bg-sienna-brown text-blush-peach border border-sienna-brown hover:brightness-125"
                      >
                        <Cloud size={16} />
                        Kết nối ngay
                      </button>
                    </div>
                  )}
                  <AnimatePresence mode="wait">
                    {PORTAL_TABS.filter((t) => t.id === portalTab).map((tab) => (
                      <motion.div key={tab.id} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="space-y-4">
                        <div data-reveal className="flex items-center gap-3 mb-4">
                          <div className="flex flex-col">
                            <h3 className="steep-heading text-[26px] text-ink-black">{tab.heading}</h3>
                          </div>
                        </div>

                        {dynamicPortalItems.filter((i) => i.category === tab.id).length === 0 && (
                          <p className="text-body-sm text-ink-400 py-10 text-center">
                            Nhóm này chưa có đầu mục nào. Quản trị viên thêm trong tab Quản trị → Cổng thông tin.
                          </p>
                        )}

                        {dynamicPortalItems.filter((i) => i.category === tab.id).map((item) => (
                          <AccordionCard
                            key={item.id}
                            id={item.id}
                            subItems={item.subItems}
                            num={item.num}
                            title={item.title}
                            badge={item.badge}
                            color={item.color}
                            href={item.href}
                            desc={item.description}
                            empty={!item.href && !(item.subItems && item.subItems.length)}
                          >
                            {item.subItems?.map((sub: any, sIdx: number) => {
                              if (sub.childItems && sub.childItems.length > 0) {
                                return (
                                  <SubAccordion
                                    key={sIdx}
                                    icon={sub.icon}
                                    label={sub.label}
                                    desc={sub.desc}
                                    color={item.color}
                                  >
                                    {sub.childItems.map((child: any, cIdx: number) => {
                                      if (child.grandChildItems && child.grandChildItems.length > 0) {
                                        return (
                                          <SubSubAccordion
                                            key={cIdx}
                                            icon={child.icon}
                                            label={child.label}
                                            desc={child.desc}
                                          >
                                            {child.grandChildItems.map((grand: any, gIdx: number) => (
                                              <LinkRow key={gIdx} icon={grand.icon} label={grand.label} desc={grand.desc} href={grand.href} color={item.color} level={4} />
                                            ))}
                                          </SubSubAccordion>
                                        );
                                      }
                                      return (
                                        <LinkRow key={cIdx} icon={child.icon} label={child.label} desc={child.desc} href={child.href} color={item.color} level={3} />
                                      );
                                    })}
                                  </SubAccordion>
                                );
                              }
                              return (
                                <LinkRow key={sIdx} icon={sub.icon} label={sub.label} desc={sub.desc} href={sub.href} color={item.color} level={2} />
                              );
                            })}
                          </AccordionCard>
                        ))}

                        {tab.id === 'qt' && <CompetitionBoard />}
                      </motion.div>
                    ))}
                  </AnimatePresence>
                </div>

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
                        {[
                          { v: '1.080', l: 'MW công suất' },
                          { v: '3,68', l: 'Tỷ kWh/năm' },
                          { v: '24/7', l: 'Vận hành' },
                        ].map((st, i) => (
                          <div key={st.l} className={cn('pt-5 pr-4', i > 0 && 'pl-4 sm:pl-6 border-l border-white/25')}>
                            <div className="font-display text-[34px] sm:text-[48px] font-extrabold leading-none">{st.v}</div>
                            <div className="mt-2 text-[10.5px] sm:text-[12px] font-semibold tracking-[0.18em] uppercase text-white/65">{st.l}</div>
                          </div>
                        ))}
                      </div>
                    </div>
                    <div className="flex flex-col gap-1">
                      <p className="text-[12px] font-semibold tracking-[0.3em] text-white/60 mb-2">5 NHÓM NGHIỆP VỤ</p>
                      {PORTAL_TABS.map((tab) => (
                        <button
                          key={tab.id}
                          onClick={() => { setPortalTab(tab.id); document.getElementById('portal-content')?.scrollIntoView({ behavior: 'smooth' }); }}
                          className="group w-full flex items-center justify-between gap-4 border-b border-white/25 py-3 text-left text-[13px] sm:text-[14px] font-semibold uppercase tracking-[0.14em] text-white/85 hover:text-white hover:border-white transition-colors"
                        >
                          {tab.tab}
                          <ArrowRight size={16} className="shrink-0 transition-transform group-hover:translate-x-1" />
                        </button>
                      ))}
                    </div>
                  </div>
                </section>

                <footer className="mt-auto border-t border-hairline py-8 px-8 bg-paper-white flex items-center justify-between shrink-0">
                  <span className="steep-tag leading-none">Phân xưởng Vận hành Ialy</span>
                </footer>
              </motion.div>
            )}
          </AnimatePresence>

          <AnimatePresence>
            {notification && (
              <motion.div 
                initial={{ y: -50, opacity: 0 }} 
                animate={{ y: 20, opacity: 1 }} 
                exit={{ y: -50, opacity: 0 }}
                className={`fixed top-4 left-1/2 -translate-x-1/2 z-[200] px-6 py-3 rounded shadow-2xl flex items-center gap-3 border bg-white ${notification.type === 'success' ? 'border-green-100' : 'border-red-100'}`}
              >
                <div className={`w-8 h-8 rounded-full flex items-center justify-center ${notification.type === 'success' ? 'bg-green-50 text-green-600' : 'bg-red-50 text-red-600'}`}>
                  {notification.type === 'success' ? <CheckCircle2 size={18} /> : <AlertTriangle size={18} />}
                </div>
                <span className={`text-[11px] font-black   ${notification.type === 'success' ? 'text-green-700' : 'text-red-700'}`}>
                  {notification.message}
                </span>
              </motion.div>
            )}
          </AnimatePresence>


          <AnimatePresence>
            {changePwOpen && (
              <div className="fixed inset-0 z-[260] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-md" onClick={() => setChangePwOpen(false)}>
                <motion.form
                  onSubmit={handleChangePassword}
                  onClick={(e) => e.stopPropagation()}
                  initial={{ scale: 0.95, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  exit={{ scale: 0.95, opacity: 0 }}
                  className="w-full max-w-sm bg-white rounded-2xl p-6 shadow-2xl border border-ink-100 flex flex-col gap-4"
                >
                  <div className="flex items-center justify-between">
                    <h3 className="text-body font-semibold text-ink-800">Đổi mật khẩu</h3>
                    <button type="button" onClick={() => setChangePwOpen(false)} className="p-1.5 hover:bg-ink-50 rounded-full">
                      <X size={16} className="text-ink-400" />
                    </button>
                  </div>
                  <div>
                    <label className="block text-[13px] font-medium text-ink-black mb-1.5">Mật khẩu mới</label>
                    <div className="relative">
                      <input
                        type={showNewPw ? 'text' : 'password'}
                        autoComplete="new-password"
                        value={newPw}
                        onChange={(e) => setNewPw(e.target.value)}
                        placeholder="Tối thiểu 6 ký tự"
                        className="w-full pl-4 pr-12 py-2.5 rounded-xl border border-hairline bg-white text-ink-black focus:outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 transition"
                      />
                      <button
                        type="button"
                        onClick={() => setShowNewPw((v) => !v)}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-md text-ink-400 hover:text-brand-600 hover:bg-ink-50 transition"
                        aria-label={showNewPw ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                        title={showNewPw ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                      >
                        {showNewPw ? <EyeOff size={17} /> : <Eye size={17} />}
                      </button>
                    </div>
                  </div>
                  <div>
                    <label className="block text-[13px] font-medium text-ink-black mb-1.5">Xác nhận mật khẩu mới</label>
                    <div className="relative">
                      <input
                        type={showNewPw ? 'text' : 'password'}
                        autoComplete="new-password"
                        value={newPw2}
                        onChange={(e) => setNewPw2(e.target.value)}
                        placeholder="Nhập lại mật khẩu mới"
                        className="w-full pl-4 pr-12 py-2.5 rounded-xl border border-hairline bg-white text-ink-black focus:outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 transition"
                      />
                      <button
                        type="button"
                        onClick={() => setShowNewPw((v) => !v)}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-md text-ink-400 hover:text-brand-600 hover:bg-ink-50 transition"
                        aria-label={showNewPw ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                        title={showNewPw ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                      >
                        {showNewPw ? <EyeOff size={17} /> : <Eye size={17} />}
                      </button>
                    </div>
                  </div>
                  <div className="flex gap-2 pt-1">
                    <button type="button" onClick={() => setChangePwOpen(false)} className="flex-1 px-4 py-2.5 rounded-xl border border-hairline text-ink-600 hover:bg-ink-50 transition text-body-sm">
                      Huỷ
                    </button>
                    <button type="submit" disabled={pwLoading} className="flex-1 steep-pill steep-pill-filled px-4 py-2.5 justify-center disabled:opacity-60 text-body-sm">
                      {pwLoading ? 'Đang lưu…' : 'Lưu mật khẩu'}
                    </button>
                  </div>
                </motion.form>
              </div>
            )}
          </AnimatePresence>

          <AnimatePresence>
            {profileOpen && (
              <div className="fixed inset-0 z-[260] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-md" onClick={() => setProfileOpen(false)}>
                <motion.form
                  onSubmit={handleSaveProfile}
                  onClick={(e) => e.stopPropagation()}
                  initial={{ scale: 0.95, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  exit={{ scale: 0.95, opacity: 0 }}
                  className="w-full max-w-sm bg-white rounded-2xl p-6 shadow-2xl border border-ink-100 flex flex-col gap-4"
                >
                  <div className="flex items-center justify-between">
                    <h3 className="text-body font-semibold text-ink-800">Cập nhật hồ sơ</h3>
                    <button type="button" onClick={() => setProfileOpen(false)} className="p-1.5 hover:bg-ink-50 rounded-full">
                      <X size={16} className="text-ink-400" />
                    </button>
                  </div>
                  <div>
                    <label className="block text-[13px] font-medium text-ink-black mb-1.5">Tên</label>
                    <input
                      type="text"
                      value={pfName}
                      onChange={(e) => setPfName(e.target.value)}
                      placeholder="Họ và tên"
                      className="w-full px-4 py-2.5 rounded-xl border border-hairline bg-white text-ink-black focus:outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 transition"
                    />
                  </div>
                  <div>
                    <label className="block text-[13px] font-medium text-ink-black mb-1.5">Chức vụ</label>
                    <select
                      value={pfTitle}
                      onChange={(e) => setPfTitle(e.target.value)}
                      className="w-full px-4 py-2.5 rounded-xl border border-hairline bg-white text-ink-black focus:outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 transition"
                    >
                      <option value="">— Không (nhân viên) —</option>
                      {CHUC_VU_OPTIONS.map((o) => <option key={o} value={o}>{o}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[13px] font-medium text-ink-black mb-1.5">Kíp</label>
                    <select
                      value={pfTeam}
                      onChange={(e) => setPfTeam(e.target.value)}
                      className="w-full px-4 py-2.5 rounded-xl border border-hairline bg-white text-ink-black focus:outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 transition"
                    >
                      <option value="">— Chưa chọn —</option>
                      {KIP_OPTIONS.map((o) => <option key={o} value={o}>{o === 'HC' ? 'Hành chính (HC)' : `Kíp ${o}`}</option>)}
                    </select>
                  </div>
                  <div className="flex gap-2 pt-1">
                    <button type="button" onClick={() => setProfileOpen(false)} className="flex-1 px-4 py-2.5 rounded-xl border border-hairline text-ink-600 hover:bg-ink-50 transition text-body-sm">
                      Huỷ
                    </button>
                    <button type="submit" disabled={pfLoading} className="flex-1 steep-pill steep-pill-filled px-4 py-2.5 justify-center disabled:opacity-60 text-body-sm">
                      {pfLoading ? 'Đang lưu…' : 'Lưu hồ sơ'}
                    </button>
                  </div>
                </motion.form>
              </div>
            )}
          </AnimatePresence>

          <AnimatePresence>
            {isOneDriveModalOpen && (
              <div className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-md">
                <motion.div
                  initial={{ scale: 0.95, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  exit={{ scale: 0.95, opacity: 0 }}
                  className="w-full max-w-lg bg-white rounded-[2.5rem] p-8 shadow-2xl border border-slate-100 flex flex-col gap-6"
                >
                  <div className="flex items-center justify-between border-b border-slate-100 pb-4">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 bg-sky-50 text-sky-600 rounded-2xl flex items-center justify-center">
                        <Cloud size={24} className="text-sky-500 animate-pulse" />
                      </div>
                      <div>
                        <h3 className="text-sm font-black text-slate-900  tracking-tight">KẾT NỐI ONEDRIVE EVN</h3>
                        <p className="text-[13px] text-slate-400 font-bold  tracking-wider">Xác thực hệ thống tài liệu ban đầu</p>
                      </div>
                    </div>
                    <button 
                      onClick={() => setIsOneDriveModalOpen(false)}
                      className="p-2 hover:bg-slate-100 rounded-full transition-all cursor-pointer border-0 bg-transparent"
                    >
                      <X size={18} className="text-slate-400" />
                    </button>
                  </div>

                  <div className="space-y-4">
                    <div className="flex items-center gap-2 px-3 py-2 bg-slate-50 border border-slate-100 rounded-xl justify-between">
                      <span className="text-[13px] text-slate-500 font-extrabold  tracking-wider">Trạng thái xác thực:</span>
                      {isOneDriveVerified ? (
                        <span className="text-[13px] bg-emerald-100 text-emerald-800 px-2.5 py-0.5 rounded-full font-black  tracking-wider flex items-center gap-1">
                          <CheckCircle2 size={10} /> ĐÃ XÁC THỰC
                        </span>
                      ) : (
                        <span className="text-[13px] bg-amber-100 text-amber-800 px-2.5 py-0.5 rounded-full font-black  tracking-wider">
                          CHƯA KẾT NỐI
                        </span>
                      )}
                    </div>

                    <p className="text-xs text-slate-500 font-medium leading-relaxed">
                      Đăng nhập tài khoản EVN <b>một lần</b> theo các bước dưới đây. Nếu chọn “Duy trì đăng nhập”, trình duyệt sẽ nhớ bạn <b>hàng tuần</b> nên không phải đăng nhập lại mỗi lần mở tài liệu OneDrive/SharePoint.
                    </p>

                    {/* Hướng dẫn từng bước */}
                    <div className="bg-amber-50 border border-amber-100/60 p-4 rounded-2xl space-y-2.5">
                      <ol className="space-y-2 text-[13px] text-amber-900 leading-relaxed">
                        <li className="flex gap-2">
                          <span className="shrink-0 w-5 h-5 rounded-full bg-amber-200 text-amber-800 font-bold flex items-center justify-center text-[11px]">1</span>
                          Bấm <b>“Mở liên kết OneDrive”</b> bên dưới (mở tab mới).
                        </li>
                        <li className="flex gap-2">
                          <span className="shrink-0 w-5 h-5 rounded-full bg-amber-200 text-amber-800 font-bold flex items-center justify-center text-[11px]">2</span>
                          Đăng nhập bằng tài khoản EVN của bạn.
                        </li>
                        <li className="flex gap-2">
                          <span className="shrink-0 w-5 h-5 rounded-full bg-amber-400 text-white font-bold flex items-center justify-center text-[11px]">3</span>
                          <span>
                            ⭐ <b>Quan trọng nhất:</b> khi Microsoft hỏi <b>“Duy trì đăng nhập?” / “Stay signed in?”</b> → chọn <b className="text-emerald-700">CÓ / YES</b>. Đây là bước giúp không phải đăng nhập lại nhiều lần.
                          </span>
                        </li>
                        <li className="flex gap-2">
                          <span className="shrink-0 w-5 h-5 rounded-full bg-amber-200 text-amber-800 font-bold flex items-center justify-center text-[11px]">4</span>
                          Mở được tài liệu là xong. Quay lại đây bấm <b>“Đã đăng nhập xong”</b> để ẩn nhắc nhở.
                        </li>
                      </ol>
                      <div className="flex gap-2 pt-1 border-t border-amber-200/60 text-[12px] text-amber-800 leading-relaxed">
                        <span>⚠️</span>
                        <span><b>Đừng</b> dùng chế độ ẩn danh (Incognito) và đừng đặt trình duyệt tự xoá cookie khi thoát — sẽ mất đăng nhập ngay khi đóng trình duyệt.</span>
                      </div>
                    </div>

                    <div className="flex flex-col gap-2.5">
                      <a
                        href={oneDriveLoginUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center justify-center gap-2.5 w-full py-4 bg-sky-600 hover:bg-sky-700 text-white rounded-2xl text-[13px] font-black  tracking-wider transition-all shadow-lg shadow-sky-200 hover:scale-[1.01] active:scale-95 text-center cursor-pointer"
                      >
                        <Cloud size={16} />
                        MỞ LIÊN KẾT ONEDRIVE
                      </a>

                      <div className="grid grid-cols-2 gap-2">
                        <button
                          onClick={() => {
                            setIsOneDriveVerified(true);
                            localStorage.setItem('onedrive_verified', 'true');
                            setNotification({ message: 'Đã lưu trạng thái: Đã đăng nhập OneDrive!', type: 'success' });
                            setIsOneDriveModalOpen(false);
                          }}
                          className="flex items-center justify-center gap-1.5 py-3 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 rounded-xl text-[13px] font-black  tracking-wider transition-all cursor-pointer border border-emerald-200"
                        >
                          <CheckCircle2 size={12} className="text-emerald-500" />
                          Đã đăng nhập xong
                        </button>
                        <button
                          onClick={() => {
                            setIsOneDriveVerified(false);
                            localStorage.removeItem('onedrive_verified');
                            setNotification({ message: 'Đã xoá trạng thái đã đăng nhập!', type: 'success' });
                          }}
                          className="flex items-center justify-center gap-1.5 py-3 bg-rose-50 text-rose-700 hover:bg-rose-100 rounded-xl text-[13px] font-black  tracking-wider transition-all cursor-pointer border border-rose-200"
                        >
                          <X size={12} className="text-rose-500" />
                          Xoá trạng thái
                        </button>
                      </div>
                    </div>
                  </div>

                  {isAdmin && (
                    <div className="border-t border-slate-100 pt-6 mt-2 space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-[13px] font-black  text-purple-600 ">CẤU HÌNH LIÊN KẾT ĐĂNG NHẬP (ADMIN ONLY)</span>
                      </div>
                      <p className="text-[13px] text-slate-400 font-bold leading-normal">
                        Admin có thể dán đường dẫn đăng nhập Microsoft Azure AD / SharePoint hoặc SSO mới nhất tại đây để áp dụng cho toàn bộ phân xưởng.
                      </p>
                      <div className="flex gap-2">
                        <input 
                          type="text"
                          value={editingOneDriveUrl}
                          onChange={(e) => setEditingOneDriveUrl(e.target.value)}
                          placeholder="https://login.microsoftonline.com/..."
                          className="flex-1 px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-700 outline-none focus:ring-2 focus:ring-purple-500/20"
                        />
                        <button 
                          onClick={handleSaveOneDriveUrl}
                          className="px-4 py-3 bg-purple-600 hover:bg-purple-700 text-white rounded-xl text-xs font-black  tracking-wider transition-all cursor-pointer whitespace-nowrap"
                        >
                          Lưu
                        </button>
                      </div>
                    </div>
                  )}
                </motion.div>
              </div>
            )}
          </AnimatePresence>
    </div>
  );
}

// ═══════════════════════════════════════
// UI COMPONENTS FOR THE PORTAL
// ═══════════════════════════════════════

/**
 * Mở/đóng mục bằng CÁCH BẤM.
 * Trước đây chỉ rê chuột qua là tự xổ ra, lướt ngang danh sách thì các mục
 * bật lên lung tung. Nay phải bấm mới hiện mục con — giống nhau trên máy
 * tính lẫn điện thoại. Giữ nguyên tên hàm và `hoverProps` (nay rỗng) để
 * không phải sửa những nơi đang dùng.
 */
// Video nền toàn khung (spacex.com): tự chạy, không tiếng, lặp; chỉ phát khi
// đang nằm trong khung nhìn để đỡ tốn CPU/băng thông.
function HeroVideo({ src, poster, className }: { src: string; poster: string; className?: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const v = ref.current;
    if (!v) return;
    if (typeof IntersectionObserver === 'undefined') { v.play().catch(() => {}); return; }
    const io = new IntersectionObserver(([e]) => {
      if (e.isIntersecting) v.play().catch(() => {});
      else v.pause();
    }, { threshold: 0.15 });
    io.observe(v);
    return () => io.disconnect();
  }, []);
  return (
    <video
      ref={ref}
      src={src}
      poster={poster}
      muted
      loop
      playsInline
      preload="metadata"
      aria-hidden="true"
      className={cn(className || 'absolute', 'inset-0 w-full h-full object-cover pointer-events-none')}
    />
  );
}

function useHoverExpand() {
  const [pinned, setPinned] = useState(false);

  const toggle = useCallback(() => setPinned((v) => !v), []);

  return { expanded: pinned, pinned, toggle, hoverProps: {} as Record<string, never> };
}

// ---- "Đề xuất": mục con được mở gần đây nhất ở mỗi đầu mục (chung mọi người) ----
// Lưu ở bảng portal_recent (supabase-portal-suggest.sql). Chưa có bảng thì dùng
// tạm bộ nhớ trình duyệt. Chỉ hiện liên kết đang thật sự nằm trong đầu mục đó,
// nên dữ liệu ghi sai/ác ý vào bảng cũng không chèn được link lạ lên cổng.
type RecentLink = { label: string; href: string; at: number };
type RecentMap = Record<string, RecentLink[]>;
const RECENT_KEY = 'ialy.portalRecent';
const recentListeners = new Set<() => void>();
let recentMap: RecentMap = (() => { try { return JSON.parse(localStorage.getItem(RECENT_KEY) || '{}') || {}; } catch { return {}; } })();
let recentServerOk = true;
let recentTimer: ReturnType<typeof setInterval> | null = null;

const emitRecent = () => recentListeners.forEach((f) => f());
function mergeRecent(cardId: string, item: RecentLink) {
  const list = (recentMap[cardId] || []).filter((r) => r.href !== item.href);
  recentMap = { ...recentMap, [cardId]: [item, ...list].sort((x, y) => y.at - x.at).slice(0, 12) };
}
async function loadRecent() {
  if (!recentServerOk) return;
  const { data, error } = await supabase.from('portal_recent').select('card_id,href,label,clicked_at').order('clicked_at', { ascending: false }).limit(300);
  if (error) { recentServerOk = false; return; }
  const next: RecentMap = {};
  for (const r of data || []) {
    (next[r.card_id] ||= []).push({ label: String(r.label || ''), href: String(r.href), at: new Date(r.clicked_at).getTime() });
  }
  recentMap = next;
  emitRecent();
}
function pushRecent(cardId: string, label: string, href: string) {
  if (!cardId || !href || !/^https?:/i.test(href)) return;
  const item = { label: String(label).slice(0, 120), href, at: Date.now() };
  mergeRecent(cardId, item);
  try { localStorage.setItem(RECENT_KEY, JSON.stringify(recentMap)); } catch { /* bộ nhớ bị chặn */ }
  emitRecent();
  if (recentServerOk) {
    supabase.from('portal_recent')
      .upsert({ card_id: cardId.slice(0, 64), href: href.slice(0, 1000), label: item.label, clicked_at: new Date().toISOString() }, { onConflict: 'card_id,href' })
      .then(({ error }) => { if (error) recentServerOk = false; });
  }
}
const subscribeRecent = (f: () => void) => {
  recentListeners.add(f);
  if (!recentTimer) { loadRecent(); recentTimer = setInterval(loadRecent, 60_000); }
  return () => {
    recentListeners.delete(f);
    if (!recentListeners.size && recentTimer) { clearInterval(recentTimer); recentTimer = null; }
  };
};
const getRecent = () => recentMap;
const CardIdCtx = createContext<string>('');

// Gom mọi liên kết thật (http/https) trong cây mục con của một đầu mục.
function collectLinks(nodes: any[] | undefined, out: Map<string, string> = new Map()): Map<string, string> {
  for (const n of nodes || []) {
    if (n?.href && /^https?:/i.test(n.href)) out.set(n.href, n.label || '');
    collectLinks(n?.childItems, out);
    collectLinks(n?.grandChildItems, out);
  }
  return out;
}

function RecentChips({ cardId, links }: { cardId: string; links?: Map<string, string> }) {
  const all = useSyncExternalStore(subscribeRecent, getRecent, getRecent);
  if (!links?.size) return null;
  const items = (all[cardId] || []).filter((r) => links.has(r.href)).slice(0, 2);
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

function AccordionCard({ id, num, title, badge, color, children, href, desc, empty, subItems }: any) {
  const links = useMemo(() => collectLinks(subItems), [subItems]);
  const { expanded: isExpanded, pinned, toggle, hoverProps } = useHoverExpand();
  const tool = builtinToolFor(title);
  const [toolOpen, setToolOpen] = useState(false);

  // Mục cấp 1 gắn công cụ tích hợp (VD 1.1 → tra cứu chức năng nhiệm vụ)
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
            <div className="min-w-0">
              <div className="text-[18px] sm:text-[20px] text-ink-black leading-snug" style={{ fontWeight: 480 }}>{title}</div>
            </div>
            <ToolTag tool={tool} />
          </div>
        </button>
        {toolOpen && <BuiltinTool tool={tool} onClose={() => setToolOpen(false)} />}
      </>
    );
  }

  // Mục chưa có link, chưa có mục con: chỉ hiện tên + mô tả, không bấm được
  // (trước đây bấm vào mở ra một khung rỗng).
  if (empty) {
    return (
      <div data-reveal className="steep-card px-5 sm:px-6 py-4 sm:py-5">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="text-[18px] sm:text-[20px] text-ink-black leading-snug" style={{ fontWeight: 480 }}>{title}</div>
          </div>
          <EmptyLinkTag />
        </div>
      </div>
    );
  }

  const content = (
    <div
      onClick={() => !href && toggle()}
      onKeyDown={(e) => {
        if (href) return;
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(); }
      }}
      role={!href ? 'button' : undefined}
      tabIndex={!href ? 0 : undefined}
      aria-expanded={!href ? isExpanded : undefined}
      className={`flex items-center justify-between gap-4 px-5 sm:px-6 py-4 sm:py-5 transition-colors ${!href ? 'cursor-pointer' : ''}`}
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
        {!href && <RecentChips cardId={String(id)} links={links} />}
      </div>
      {!href ? (
        <ChevronDown
          size={18}
          className={cn(
            'shrink-0 transition-transform duration-300',
            isExpanded ? 'rotate-180 text-brand-600' : 'text-slate-gray',
            pinned && 'text-brand-700'
          )}
        />
      ) : (
        <ExternalLink size={16} className="shrink-0 text-slate-gray" />
      )}
    </div>
  );

  return (
    <div
      data-reveal
      {...(!href ? hoverProps : {})}
      className={cn(
        'steep-card overflow-hidden group transition-colors',
        isExpanded ? 'border-brand-300' : 'hover:border-brand-200'
      )}
    >
      {href ? (
        <a href={href} target="_blank" rel="noopener noreferrer" className="block hover:bg-hairline transition-colors">
          {content}
        </a>
      ) : (
        <>
          {content}
          <AnimatePresence initial={false}>
            {isExpanded && (
              <motion.div
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: "auto", opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                transition={{ duration: 0.25, ease: "easeInOut" }}
                className="overflow-hidden"
              >
                <div className="px-5 pb-5 pt-1 flex flex-col gap-2.5">
                  <CardIdCtx.Provider value={String(id)}>{children}</CardIdCtx.Provider>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </>
      )}
    </div>
  );
}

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

const LINK_ROW_STYLE: Record<number, { box: string; icon: string; text: string; ext: number }> = {
  4: { box: 'relative z-10 ml-5 gap-2.5 p-2.5 px-3 rounded-xl', icon: 'text-xs', text: 'text-[14px]', ext: 12 },
  3: { box: 'relative z-10 gap-2.5 p-3 px-3.5 rounded-xl', icon: 'text-sm', text: 'text-[15px]', ext: 13 },
  2: { box: 'gap-3 p-4 rounded-2xl', icon: 'text-base', text: 'text-[16px]', ext: 14 },
};

// Mục trong cổng mở công cụ tích hợp sẵn (thay cho link ngoài), khớp theo tên mục.
type BuiltinToolId = 'shift' | 'cnnv' | 'org';
const BUILTIN_TOOLS: Record<string, BuiltinToolId> = {
  'bảng phân ca trực': 'shift',
};

// Khớp theo tên mục (bỏ số thứ tự đầu như "1.1.") để đổi tên nhẹ vẫn chạy.
function builtinToolFor(label: unknown): BuiltinToolId | undefined {
  const t = String(label || '').trim().toLowerCase().replace(/^[\d.\s]+/, '');
  if (BUILTIN_TOOLS[t]) return BUILTIN_TOOLS[t];
  if (t.includes('chức năng nhiệm vụ') || t.includes('chức năng, nhiệm vụ')) return 'cnnv';
  if (t.includes('cơ cấu tổ chức')) return 'org';
  return undefined;
}

function BuiltinTool({ tool, onClose }: { tool: BuiltinToolId; onClose: () => void }) {
  if (tool === 'shift') return <ShiftSchedule onClose={onClose} />;
  if (tool === 'org') return <OrgChart onClose={onClose} />;
  return <CnnvViewer onClose={onClose} />;
}

function ToolTag({ tool }: { tool: BuiltinToolId }) {
  return (
    <span className="shrink-0 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-sky-100 text-sky-800 whitespace-nowrap">
      {tool === 'shift' ? 'Xem lịch' : tool === 'org' ? 'Sơ đồ' : 'Tra cứu'}
    </span>
  );
}

function LinkRow({ icon, label, href, desc, level = 2 }: any) {
  const st = LINK_ROW_STYLE[level] || LINK_ROW_STYLE[2];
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

  if (!href) {
    return (
      <div className={cn('flex items-center bg-paper-white border border-dashed border-hairline', st.box)}>
        {body}
        <EmptyLinkTag />
      </div>
    );
  }

  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      onClick={() => pushRecent(cardId, label, href)}
      className={cn('group flex items-center bg-paper-white border border-hairline hover:border-ink-black transition-colors', st.box)}
    >
      {body}
      <ExternalLink size={st.ext} className="shrink-0 text-smoke-gray opacity-0 group-hover:opacity-100 transition-opacity" />
    </a>
  );
}

function SubSubAccordion({ icon, label, desc, children }: any) {
  const { expanded: isOpen, toggle, hoverProps } = useHoverExpand();
  return (
    <div
      {...hoverProps}
      className={cn(
        'border rounded-2xl overflow-hidden bg-paper-white relative z-10 transition-colors',
        isOpen ? 'border-brand-300' : 'border-hairline hover:border-brand-200'
      )}
    >
      <div
        onClick={toggle}
        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(); } }}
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
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2, ease: "easeInOut" }}
            className="overflow-hidden"
          >
            <div className="p-2.5 flex flex-col gap-2 bg-fog-white border-t border-hairline relative">
              {/* Tree vertical timeline branch guide */}
              <div className="absolute left-[17px] top-3 bottom-5 w-[1px] bg-hairline" />
              {children}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function SubAccordion({ icon, label, desc, children, color }: any) {
  const { expanded: isExpanded, toggle, hoverProps } = useHoverExpand();

  return (
    <div
      {...hoverProps}
      className={cn(
        'border rounded-2xl overflow-hidden bg-paper-white transition-colors',
        isExpanded ? 'border-brand-300' : 'border-hairline hover:border-brand-200'
      )}
    >
      <div
        onClick={toggle}
        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(); } }}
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
        <ChevronDown
          size={16}
          className={cn('transition-transform duration-300', isExpanded ? 'rotate-180 text-brand-600' : 'text-slate-gray')}
        />
      </div>
      <AnimatePresence initial={false}>
        {isExpanded && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.25, ease: "easeInOut" }}
            className="overflow-hidden"
          >
            <div className="p-3 flex flex-col gap-2 bg-fog-white border-t border-hairline relative">
              {/* Tree vertical timeline branch guide */}
              <div className="absolute left-[21px] top-4 bottom-6 w-[1px] bg-hairline" />
              {children}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function SubLink({ label, href, color }: any) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="flex items-center gap-3 px-5 py-3.5 border-b border-hairline last:border-none hover:bg-fog-white transition-colors group"
    >
      <div className="w-1.5 h-1.5 rounded-full bg-smoke-gray group-hover:bg-ink-black transition-colors" />
      <span className="flex-1 text-[15px] text-slate-gray group-hover:text-ink-black transition-colors">{label}</span>
      <ExternalLink size={12} className="text-smoke-gray opacity-0 group-hover:opacity-100 transition-opacity" />
    </a>
  );
}

function DirectCard({ icon, title, sub, href, color }: any) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      data-reveal
      className="flex items-center gap-4 steep-card p-6 hover:bg-hairline transition-colors group"
    >
      <div className="w-12 h-12 rounded-2xl bg-paper-white flex items-center justify-center text-2xl shrink-0">
        {icon}
      </div>
      <div className="flex flex-col flex-1">
        <span className="text-[20px] text-ink-black leading-tight mb-1" style={{ fontWeight: 480 }}>{title}</span>
        <span className="steep-tag">{sub}</span>
      </div>
      <ExternalLink size={16} className="text-smoke-gray opacity-0 group-hover:opacity-100 transition-opacity" />
    </a>
  );
}
