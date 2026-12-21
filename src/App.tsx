// Khung ứng dụng: xác thực → đầu trang → một trong bốn màn hình chính.
// Từng phần nằm ở module riêng; tệp này chỉ ghép chúng lại và giữ trạng thái chung.
import { Suspense, lazy, useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { db, collection, onSnapshot, orderBy, query } from './lib/fireshim';
import { supabase } from './lib/supabase';
import { cn } from './lib/utils';
import { useAuthUser, useIsAdmin } from './hooks/useAuth';
import { useActivityLog } from './hooks/useActivityLog';
import { useAdminCleanup } from './hooks/useAdminCleanup';
import { useForumNotifications } from './hooks/useForumNotifications';
import { LoginScreen } from './components/auth/LoginScreen';
import { AppHeader, type MainView } from './components/layout/AppHeader';
import { PortalView } from './components/portal/PortalView';
import { PORTAL_CAT_LABELS, PORTAL_TABS, type PortalCat, type PortalItem } from './components/portal/config';
import { DASHBOARD_SUB_TABS, type DashboardSubTab } from './components/dashboard/tabs';
import { OneDriveDialog, useOneDrive } from './components/OneDriveDialog';
import { ChangePasswordDialog, ProfileDialog } from './components/account/AccountDialogs';
import { Toast, useToast } from './components/Toast';
import { ClassicLayout, useUiLayout } from './components/layout/ClassicLayout';
import { DiscussionInbox } from './components/portal/DiscussionInbox';
import { ChartOrderDialog } from './components/ChartOrderDialog';
import { displayUsername } from './lib/auth';

// Các màn ít dùng hơn Cổng thông tin chỉ tải khi mở lần đầu (bundle ban đầu nhẹ hơn).
const DashboardView = lazy(() => import('./components/dashboard/DashboardView').then((m) => ({ default: m.DashboardView })));
const ForumChat = lazy(() => import('./components/ForumChat').then((m) => ({ default: m.ForumChat })));
const AdminManager = lazy(() => import('./components/AdminManager').then((m) => ({ default: m.AdminManager })));
const TargetsManager = lazy(() => import('./components/TargetsManager').then((m) => ({ default: m.TargetsManager })));
const AdminMonitor = lazy(() => import('./components/AdminMonitor').then((m) => ({ default: m.AdminMonitor })));

const Spinner = () => (
  <div className="flex-1 flex items-center justify-center py-24">
    <div className="w-8 h-8 border-2 border-hairline border-t-ink-black rounded-full animate-spin" />
  </div>
);

const VIEW_MOTION = {
  initial: { opacity: 0, y: 10 },
  animate: { opacity: 1, y: 0 },
  exit: { opacity: 0, y: -10 },
};

// Danh sách đầu mục Cổng thông tin (realtime), chỉ tải khi đã đăng nhập.
function usePortalItems(enabled: boolean) {
  const [items, setItems] = useState<PortalItem[]>([]);
  useEffect(() => {
    if (!enabled) return;
    return onSnapshot(
      query(collection(db, 'portal_items'), orderBy('order', 'asc')),
      (snap) => setItems(snap.docs.map((d) => ({ id: d.id, ...d.data() }) as PortalItem)),
      (err) => console.error('Error fetching portal items:', err)
    );
  }, [enabled]);
  return items;
}

export default function App() {
  const { user, setUser, ready } = useAuthUser();
  const isAdmin = useIsAdmin(user);
  const { logActivity, markFreshLogin } = useActivityLog(user);
  const forumNotif = useForumNotifications(user, isAdmin);
  const portalItems = usePortalItems(!!user);
  const oneDrive = useOneDrive(!!user);
  const { toast, notify } = useToast();
  useAdminCleanup(!!user && isAdmin);

  const [view, setView] = useState<MainView>('portal');
  const [portalTab, setPortalTab] = useState<PortalCat>(PORTAL_TABS[0].id);
  const [dashboardTab, setDashboardTab] = useState<DashboardSubTab>('dashboard');
  const [dialog, setDialog] = useState<'onedrive' | 'profile' | 'password' | null>(null);
  const [layout, setLayout] = useUiLayout();
  const [classicCat, setClassicCat] = useState<PortalCat | null>(null);
  const closeDialog = () => setDialog(null);

  // Quay về từ trang đăng nhập Microsoft sau khi admin kết nối OneDrive tải lên.
  useEffect(() => {
    if (!user) return;
    const params = new URLSearchParams(window.location.search);
    const result = params.get('onedrive');
    if (!result) return;
    if (result === 'connected') notify('Đã kết nối OneDrive — mọi người có thể tải file lên.');
    else notify('Kết nối OneDrive thất bại: ' + (params.get('msg') || 'không rõ'), 'error');
    setDialog('onedrive');
    window.history.replaceState(null, '', window.location.pathname);
  }, [user, notify]);

  if (!ready) {
    return (
      <div className="fixed inset-0 bg-paper-white flex">
        <Spinner />
      </div>
    );
  }

  if (!user) return <LoginScreen onLoginAttempt={markFreshLogin} />;

  const breadcrumbSub =
    view === 'portal' ? PORTAL_CAT_LABELS[portalTab]
      : view === 'dashboard' ? DASHBOARD_SUB_TABS.find((t) => t.id === dashboardTab)?.label ?? null
      : view === 'repository' ? 'Thông báo & Góp ý'
      : null;
  const dashboardScrolls = dashboardTab !== 'equipment-defects';

  const dialogsEl = (
    <>
        <Toast toast={toast} />
        {/* Báo tin nhắn nhóm thảo luận mới (chỉ hiện với thành viên của ít nhất một nhóm) */}
        <DiscussionInbox />
        <ChartOrderDialog />
        <ChangePasswordDialog open={dialog === 'password'} onClose={closeDialog} notify={notify} logActivity={logActivity} />
        <ProfileDialog open={dialog === 'profile'} user={user} onClose={closeDialog} onSaved={setUser} notify={notify} logActivity={logActivity} />
        <OneDriveDialog
          open={dialog === 'onedrive'}
          onClose={closeDialog}
          isAdmin={isAdmin}
          notify={notify}
          loginUrl={oneDrive.loginUrl}
          verified={oneDrive.verified}
          setVerified={oneDrive.setVerified}
        />
    </>
  );

  // Giao diện mới (kiểu cổng EVN): ở giữa là Dashboard / Tồn tại thiết bị / Thông báo / Quản trị.
  if (layout === 'classic') {
    const go = (v: MainView) => { if (v !== 'portal') setClassicCat(null); setView(v); };
    return (
      <div className="flex flex-col h-screen overflow-hidden font-sans">
        <ClassicLayout
          isAdmin={isAdmin}
          view={view}
          onNavigate={go}
          badgeCount={forumNotif.total}
          items={portalItems}
          userName={user.fullName || displayUsername(user.email)}
          account={displayUsername(user.email)}
          onOpenProfile={() => setDialog('profile')}
          onOpenChangePassword={() => setDialog('password')}
          onOpenOneDrive={() => setDialog('onedrive')}
          onSignOut={() => supabase.auth.signOut()}
          onSwitchLayout={() => setLayout('modern')}
          cat={classicCat}
          onCat={setClassicCat}
        >
          <Suspense fallback={<Spinner />}>
            {view === 'repository' ? (
              <div className="h-[calc(100vh-50px)] min-h-[560px] flex flex-col bg-fog-white">
                <ForumChat user={user} isAdmin={isAdmin} logActivity={logActivity} notif={forumNotif} />
              </div>
            ) : view === 'admin' && isAdmin ? (
              <>
                <AdminManager currentEmail={user.email} />
                <TargetsManager />
                <AdminMonitor currentEmail={user.email} logActivity={logActivity} />
              </>
            ) : dashboardTab === 'equipment-defects' ? (
              <div className="h-[80vh] min-h-[560px] flex flex-col">
                <DashboardView subTab={dashboardTab} onSubTabChange={setDashboardTab} />
              </div>
            ) : (
              <div className="space-y-10">
                <DashboardView subTab={dashboardTab} onSubTabChange={setDashboardTab} />
              </div>
            )}
          </Suspense>
        </ClassicLayout>
        {dialogsEl}
      </div>
    );
  }

  return (
    <div className="flex flex-col h-screen overflow-hidden bg-paper-white font-sans">
      <AppHeader
        user={user}
        isAdmin={isAdmin}
        view={view}
        onNavigate={setView}
        breadcrumbSub={breadcrumbSub}
        badgeCount={forumNotif.total}
        oneDriveVerified={oneDrive.verified}
        onOpenOneDrive={() => setDialog('onedrive')}
        onOpenProfile={() => setDialog('profile')}
        onOpenChangePassword={() => setDialog('password')}
        onSignOut={() => supabase.auth.signOut()}
        onSwitchLayout={() => setLayout('classic')}
      />

      <AnimatePresence mode="wait">
        {view === 'repository' ? (
          <motion.div
            key="repository"
            initial={{ opacity: 0, scale: 0.98 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 1.02 }}
            className="flex-1 flex flex-col overflow-hidden bg-fog-white"
          >
            <Suspense fallback={<Spinner />}>
              <ForumChat user={user} isAdmin={isAdmin} logActivity={logActivity} notif={forumNotif} />
            </Suspense>
          </motion.div>
        ) : view === 'dashboard' ? (
          <motion.div
            key="dashboard"
            {...VIEW_MOTION}
            className={cn('flex-1 flex flex-col overflow-hidden bg-fog-white', dashboardScrolls && 'overflow-y-auto p-8 custom-scrollbar')}
          >
            <div className={cn('flex-1 flex flex-col min-h-0', dashboardScrolls && 'max-w-7xl mx-auto space-y-12 pb-16 w-full')}>
              <Suspense fallback={<Spinner />}>
                <DashboardView subTab={dashboardTab} onSubTabChange={setDashboardTab} />
              </Suspense>
            </div>
          </motion.div>
        ) : view === 'admin' && isAdmin ? (
          // Ẩn hẳn trang Quản trị với người không phải admin (quyền thật do RLS kiểm soát).
          <motion.div key="admin" {...VIEW_MOTION} className="flex-1 overflow-y-auto bg-fog-white p-4 sm:p-8 custom-scrollbar">
            <div className="max-w-7xl mx-auto pb-16">
              <Suspense fallback={<Spinner />}>
                <AdminManager currentEmail={user.email} />
                <TargetsManager />
                <AdminMonitor currentEmail={user.email} logActivity={logActivity} />
              </Suspense>
            </div>
          </motion.div>
        ) : (
          <motion.div key="portal" {...VIEW_MOTION} className="flex-1 flex flex-col overflow-y-auto custom-scrollbar bg-fog-white">
            <PortalView
              items={portalItems}
              tab={portalTab}
              onTabChange={setPortalTab}
              oneDriveVerified={oneDrive.verified}
              onOpenOneDrive={() => setDialog('onedrive')}
              onOpenNotifications={() => setView('repository')}
            />
          </motion.div>
        )}
      </AnimatePresence>

      {dialogsEl}
    </div>
  );
}
