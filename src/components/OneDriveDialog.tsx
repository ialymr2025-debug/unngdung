// Hướng dẫn đăng nhập OneDrive/SharePoint EVN một lần để mở thẳng tài liệu.
// Trạng thái "đã xác thực" chỉ là ghi nhớ trên máy (ẩn lời nhắc); liên kết
// đăng nhập dùng chung do admin cấu hình ở settings/onedrive.
import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { CheckCircle2, Cloud, CloudUpload, X } from 'lucide-react';
import { db, doc, onSnapshot, serverTimestamp, setDoc } from '../lib/fireshim';
import type { Notify } from './Toast';
import { connectOneDrive, disconnectOneDrive, refreshOneDriveStatus, useOneDriveStatus } from '../services/onedriveUpload';

const DEFAULT_LOGIN_URL = 'https://cmsihn-my.sharepoint.com/:f:/g/personal/phongdt_ialy_evn_com_vn/IgBQS4w4ZpMsTbSyh3Nw_vlrAQyh_cbsF2E0wunNzx3ahpc';
const VERIFIED_KEY = 'onedrive_verified';

const readVerified = () => { try { return localStorage.getItem(VERIFIED_KEY) === 'true'; } catch { return false; } };

/** Liên kết đăng nhập (đồng bộ từ settings) + cờ đã xác thực trên máy này. */
export function useOneDrive(enabled: boolean) {
  const [loginUrl, setLoginUrl] = useState(DEFAULT_LOGIN_URL);
  const [verified, setVerifiedState] = useState(readVerified);

  useEffect(() => {
    if (!enabled) return;
    return onSnapshot(
      doc(db, 'settings', 'onedrive'),
      (snap) => { const url = snap.exists() ? snap.data()?.url : null; if (url) setLoginUrl(url); },
      (err) => console.error('Error fetching OneDrive settings:', err)
    );
  }, [enabled]);

  const setVerified = (v: boolean) => {
    setVerifiedState(v);
    try { v ? localStorage.setItem(VERIFIED_KEY, 'true') : localStorage.removeItem(VERIFIED_KEY); } catch { /* bộ nhớ bị chặn */ }
  };

  return { loginUrl, verified, setVerified };
}

type Props = {
  open: boolean;
  onClose: () => void;
  isAdmin: boolean;
  notify: Notify;
  loginUrl: string;
  verified: boolean;
  setVerified: (v: boolean) => void;
};

const STEPS = [
  <>Bấm <b>“Mở liên kết OneDrive”</b> bên dưới (mở tab mới).</>,
  <>Đăng nhập bằng tài khoản EVN của bạn.</>,
  <span>⭐ <b>Quan trọng nhất:</b> khi Microsoft hỏi <b>“Duy trì đăng nhập?” / “Stay signed in?”</b> → chọn <b className="text-emerald-700">CÓ / YES</b>. Đây là bước giúp không phải đăng nhập lại nhiều lần.</span>,
  <>Mở được tài liệu là xong. Quay lại đây bấm <b>“Đã đăng nhập xong”</b> để ẩn nhắc nhở.</>,
];

export function OneDriveDialog({ open, onClose, isAdmin, notify, loginUrl, verified, setVerified }: Props) {
  const [editingUrl, setEditingUrl] = useState(loginUrl);
  useEffect(() => { if (open) setEditingUrl(loginUrl); }, [open, loginUrl]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const saveUrl = async () => {
    const url = editingUrl.trim();
    if (!/^https:\/\//i.test(url)) return notify('Liên kết phải bắt đầu bằng https://', 'error');
    try {
      await setDoc(doc(db, 'settings', 'onedrive'), { url, updatedAt: serverTimestamp() }, { merge: true });
      notify('Đã cập nhật liên kết đăng nhập OneDrive thành công!');
      onClose();
    } catch (err) {
      console.error('Error saving OneDrive URL:', err);
      notify('Lỗi khi lưu liên kết: ' + ((err instanceof Error && err.message) || 'Không xác định'), 'error');
    }
  };

  return (
    <AnimatePresence>
      {open && (
        // Hộp cao hơn màn hình thì cuộn bên trong; bấm ra ngoài hoặc Esc để đóng.
        <div className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-md" onClick={onClose}>
          <motion.div
            initial={{ scale: 0.95, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.95, opacity: 0 }}
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            className="w-full max-w-lg max-h-[calc(100dvh-2rem)] overflow-y-auto overscroll-contain bg-white rounded-[2.5rem] px-6 sm:px-8 pb-8 shadow-2xl border border-slate-100 flex flex-col gap-6"
          >
            <div className="sticky top-0 z-10 -mx-6 sm:-mx-8 px-6 sm:px-8 pt-6 sm:pt-8 bg-white flex items-center justify-between border-b border-slate-100 pb-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 bg-sky-50 text-sky-600 rounded-2xl flex items-center justify-center">
                  <Cloud size={24} className="text-sky-500 animate-pulse" />
                </div>
                <div>
                  <h3 className="text-sm font-black text-slate-900 tracking-tight">KẾT NỐI ONEDRIVE EVN</h3>
                  <p className="text-[13px] text-slate-400 font-bold tracking-wider">Xác thực hệ thống tài liệu ban đầu</p>
                </div>
              </div>
              <button onClick={onClose} className="p-2 hover:bg-slate-100 rounded-full transition-all cursor-pointer border-0 bg-transparent" aria-label="Đóng">
                <X size={18} className="text-slate-400" />
              </button>
            </div>

            <div className="space-y-4">
              <div className="flex items-center gap-2 px-3 py-2 bg-slate-50 border border-slate-100 rounded-xl justify-between">
                <span className="text-[13px] text-slate-500 font-extrabold tracking-wider">Trạng thái xác thực:</span>
                {verified ? (
                  <span className="text-[13px] bg-emerald-100 text-emerald-800 px-2.5 py-0.5 rounded-full font-black tracking-wider flex items-center gap-1">
                    <CheckCircle2 size={10} /> ĐÃ XÁC THỰC
                  </span>
                ) : (
                  <span className="text-[13px] bg-amber-100 text-amber-800 px-2.5 py-0.5 rounded-full font-black tracking-wider">CHƯA KẾT NỐI</span>
                )}
              </div>

              <p className="text-xs text-slate-500 font-medium leading-relaxed">
                Đăng nhập tài khoản EVN <b>một lần</b> theo các bước dưới đây. Nếu chọn “Duy trì đăng nhập”, trình duyệt sẽ nhớ bạn <b>hàng tuần</b> nên không phải đăng nhập lại mỗi lần mở tài liệu OneDrive/SharePoint.
              </p>

              <div className="bg-amber-50 border border-amber-100/60 p-4 rounded-2xl space-y-2.5">
                <ol className="space-y-2 text-[13px] text-amber-900 leading-relaxed">
                  {STEPS.map((step, i) => (
                    <li key={i} className="flex gap-2">
                      <span className={`shrink-0 w-5 h-5 rounded-full font-bold flex items-center justify-center text-[11px] ${i === 2 ? 'bg-amber-400 text-white' : 'bg-amber-200 text-amber-800'}`}>{i + 1}</span>
                      {step}
                    </li>
                  ))}
                </ol>
                <div className="flex gap-2 pt-1 border-t border-amber-200/60 text-[12px] text-amber-800 leading-relaxed">
                  <span>⚠️</span>
                  <span><b>Đừng</b> dùng chế độ ẩn danh (Incognito) và đừng đặt trình duyệt tự xoá cookie khi thoát — sẽ mất đăng nhập ngay khi đóng trình duyệt.</span>
                </div>
              </div>

              <div className="flex flex-col gap-2.5">
                <a
                  href={loginUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-center gap-2.5 w-full py-4 bg-sky-600 hover:bg-sky-700 text-white rounded-2xl text-[13px] font-black tracking-wider transition-all shadow-lg shadow-sky-200 hover:scale-[1.01] active:scale-95 text-center cursor-pointer"
                >
                  <Cloud size={16} />
                  MỞ LIÊN KẾT ONEDRIVE
                </a>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    onClick={() => { setVerified(true); notify('Đã lưu trạng thái: Đã đăng nhập OneDrive!'); onClose(); }}
                    className="flex items-center justify-center gap-1.5 py-3 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 rounded-xl text-[13px] font-black tracking-wider transition-all cursor-pointer border border-emerald-200"
                  >
                    <CheckCircle2 size={12} className="text-emerald-500" />
                    Đã đăng nhập xong
                  </button>
                  <button
                    onClick={() => { setVerified(false); notify('Đã xoá trạng thái đã đăng nhập!'); }}
                    className="flex items-center justify-center gap-1.5 py-3 bg-rose-50 text-rose-700 hover:bg-rose-100 rounded-xl text-[13px] font-black tracking-wider transition-all cursor-pointer border border-rose-200"
                  >
                    <X size={12} className="text-rose-500" />
                    Xoá trạng thái
                  </button>
                </div>
              </div>
            </div>

            {isAdmin && <UploadConnection notify={notify} />}

            {isAdmin && (
              <div className="border-t border-slate-100 pt-6 mt-2 space-y-3">
                <span className="text-[13px] font-black text-purple-600">CẤU HÌNH LIÊN KẾT ĐĂNG NHẬP (ADMIN ONLY)</span>
                <p className="text-[13px] text-slate-400 font-bold leading-normal">
                  Admin có thể dán đường dẫn đăng nhập Microsoft Azure AD / SharePoint hoặc SSO mới nhất tại đây để áp dụng cho toàn bộ phân xưởng.
                </p>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={editingUrl}
                    onChange={(e) => setEditingUrl(e.target.value)}
                    placeholder="https://login.microsoftonline.com/..."
                    className="flex-1 px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-700 outline-none focus:ring-2 focus:ring-purple-500/20"
                  />
                  <button onClick={saveUrl} className="px-4 py-3 bg-purple-600 hover:bg-purple-700 text-white rounded-xl text-xs font-black tracking-wider transition-all cursor-pointer whitespace-nowrap">
                    Lưu
                  </button>
                </div>
              </div>
            )}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

// Admin kết nối một tài khoản Microsoft để mọi người tải file lên OneDrive (nút "Tải lên"
// ở các mục là thư mục OneDrive) mà không phải tự đăng nhập Microsoft.
function UploadConnection({ notify }: { notify: Notify }) {
  const status = useOneDriveStatus();
  const [busy, setBusy] = useState(false);

  const connect = async () => {
    setBusy(true);
    try {
      const { url } = await connectOneDrive();
      window.location.href = url;
    } catch (e) {
      notify(e instanceof Error ? e.message : 'Không kết nối được', 'error');
      setBusy(false);
    }
  };

  const disconnect = async () => {
    if (!window.confirm('Ngắt kết nối? Mọi người sẽ không tải file lên OneDrive được nữa cho tới khi kết nối lại.')) return;
    setBusy(true);
    try {
      await disconnectOneDrive();
      await refreshOneDriveStatus();
      notify('Đã ngắt kết nối OneDrive tải lên');
    } catch (e) {
      notify(e instanceof Error ? e.message : 'Lỗi', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="border-t border-slate-100 pt-6 mt-2 space-y-3">
      <span className="flex items-center gap-2 text-[13px] font-black text-brand-700"><CloudUpload size={16} /> TẢI FILE LÊN ONEDRIVE (ADMIN)</span>
      {!status ? (
        <p className="text-[13px] text-slate-400">Đang kiểm tra…</p>
      ) : !status.configured ? (
        <p className="text-[13px] text-amber-700 bg-amber-50 border border-amber-100 rounded-xl p-3 leading-relaxed">
          Máy chủ chưa được cấu hình (thiếu MS_CLIENT_ID, MS_CLIENT_SECRET hoặc SUPABASE_SERVICE_ROLE_KEY trên Vercel).
        </p>
      ) : (
        <>
          <p className="text-[13px] text-slate-500 leading-relaxed">
            Kết nối <b>một</b> tài khoản Microsoft có quyền ghi vào các thư mục OneDrive. Sau đó các mục là thư mục OneDrive sẽ có nút
            <b> “Tải lên”</b>, người dùng tải file lên mà không cần đăng nhập Microsoft.
          </p>
          <div className="flex items-center justify-between gap-3 px-3 py-2 bg-slate-50 border border-slate-100 rounded-xl">
            {status.connected ? (
              <span className="text-[13px] text-slate-700 min-w-0 truncate">
                Đang dùng: <b>{status.account}</b>
              </span>
            ) : (
              <span className="text-[13px] text-amber-700 font-bold">Chưa kết nối</span>
            )}
            <div className="flex gap-2 shrink-0">
              <button onClick={connect} disabled={busy} className="px-3 py-2 bg-brand-600 hover:bg-brand-700 disabled:opacity-50 text-white rounded-lg text-[12px] font-bold">
                {status.connected ? 'Kết nối lại' : 'Kết nối'}
              </button>
              {status.connected && (
                <button onClick={disconnect} disabled={busy} className="px-3 py-2 bg-white border border-rose-200 text-rose-700 hover:bg-rose-50 disabled:opacity-50 rounded-lg text-[12px] font-bold">
                  Ngắt
                </button>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
