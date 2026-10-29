// Màn hình đăng nhập (tên đăng nhập + mật khẩu, khoá tạm khi nhập sai nhiều lần).
import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { AlertCircle, ArrowRight, Check, Eye, EyeOff, Lock, User as UserIcon } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { cn } from '../../lib/utils';
import {
  LOCK_MINUTES, LOGIN_GUARD_FN, MAX_LOGIN_FAILS,
  clearLock, fmtRemain, readLock, usernameToEmail, writeLock,
} from '../../lib/auth';
import { HeroVideo } from '../HeroVideo';
import { ConsentDialog, ConsentDeclined } from './ConsentDialog';

// "Ghi nhớ đăng nhập" chỉ nhớ TÊN đăng nhập. Mật khẩu không bao giờ lưu vào
// localStorage (ai mở được máy là đọc được); việc tự điền mật khẩu để trình
// quản lý mật khẩu của trình duyệt đảm nhận (autoComplete bên dưới).
const REMEMBER_KEY = 'ialy.remember';
const REMEMBER_USER_KEY = 'ialy.user';
const LEGACY_PASSWORD_KEY = 'ialy.pass';

const storage = {
  get: (k: string) => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* bộ nhớ bị chặn */ } },
  remove: (k: string) => { try { localStorage.removeItem(k); } catch { /* bộ nhớ bị chặn */ } },
};

// Nếu Edge Function login-guard chưa deploy, lần gọi đầu mất vài giây rồi mới
// quay về cách cũ. Ghi nhớ trong phiên để những lần sau khỏi chờ lại.
let loginGuardUnavailable = false;

type GuardResult =
  | { kind: 'ok' }                                    // đã đăng nhập qua login-guard
  | { kind: 'locked'; until: number }
  | { kind: 'rejected'; message: string }
  | { kind: 'unavailable' };                          // dùng đăng nhập trực tiếp

// Đăng nhập qua Edge Function để số lần nhập sai được đếm PHÍA MÁY CHỦ (xoá bộ
// nhớ trình duyệt không lách được).
async function loginViaGuard(username: string, password: string): Promise<GuardResult> {
  if (loginGuardUnavailable) return { kind: 'unavailable' };
  try {
    const { data, error } = await supabase.functions.invoke(LOGIN_GUARD_FN, { body: { username, password } });
    if (error) {
      // Lỗi HTTP: đọc phần thân để lấy đúng câu thông báo và thời gian khoá.
      const ctx = (error as { context?: Response }).context;
      const payload = ctx && typeof ctx.json === 'function' ? await ctx.json().catch(() => null) : null;
      if (payload?.locked) {
        return { kind: 'locked', until: Date.now() + Number(payload.retryAfterMs || LOCK_MINUTES * 60 * 1000) };
      }
      if (payload?.error) {
        const left = typeof payload.remaining === 'number'
          ? ` Còn ${payload.remaining} lần thử trước khi bị khoá ${LOCK_MINUTES} phút.`
          : '';
        return { kind: 'rejected', message: payload.error + left };
      }
      throw error;   // không đọc được phần thân → coi như hàm chưa sẵn sàng
    }
    if (data?.ok && data.access_token && data.refresh_token) {
      const { error: sessErr } = await supabase.auth.setSession({ access_token: data.access_token, refresh_token: data.refresh_token });
      if (sessErr) throw sessErr;
      return { kind: 'ok' };
    }
    return { kind: 'unavailable' };
  } catch (err) {
    loginGuardUnavailable = true;
    console.warn('login-guard không dùng được, dùng đăng nhập trực tiếp:', err);
    return { kind: 'unavailable' };
  }
}

// Đổi lỗi đăng nhập trực tiếp thành câu dễ hiểu; đếm lần sai ở máy khi sai mật khẩu.
function describeLoginError(username: string, raw: string): { message: string; lockUntil?: number } {
  if (/invalid login credentials/i.test(raw)) {
    const fails = readLock(username).fails + 1;
    if (fails >= MAX_LOGIN_FAILS) {
      const until = Date.now() + LOCK_MINUTES * 60 * 1000;
      writeLock(username, { fails, until });
      return { message: `Bạn đã nhập sai mật khẩu ${MAX_LOGIN_FAILS} lần. Tài khoản tạm khoá ${LOCK_MINUTES} phút, vui lòng thử lại sau.`, lockUntil: until };
    }
    writeLock(username, { fails, until: 0 });
    return { message: `Tên đăng nhập hoặc mật khẩu không đúng. Còn ${MAX_LOGIN_FAILS - fails} lần thử trước khi bị khoá ${LOCK_MINUTES} phút.` };
  }
  if (/email not confirmed/i.test(raw)) return { message: 'Tài khoản chưa được kích hoạt. Liên hệ quản trị viên.' };
  if (/network|fetch/i.test(raw)) return { message: 'Không kết nối được máy chủ. Kiểm tra lại mạng.' };
  return { message: `Đăng nhập thất bại: ${raw || 'Không xác định'}` };
}

/** onLoginAttempt: gọi ngay trước khi gửi yêu cầu đăng nhập (để nhật ký ghi "Đăng nhập" thay vì "Truy cập"). */
export function LoginScreen({ onLoginAttempt }: { onLoginAttempt: () => void }) {
  const [rememberMe, setRememberMe] = useState(() => storage.get(REMEMBER_KEY) === '1');
  const [username, setUsername] = useState(() => (storage.get(REMEMBER_KEY) === '1' ? storage.get(REMEMBER_USER_KEY) || '' : ''));
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [loading, setLoading] = useState(false);
  // Lỗi phải hiện NGAY TRONG thẻ đăng nhập (toast chung chỉ có sau khi đã vào app).
  const [error, setError] = useState('');
  const [lockUntil, setLockUntil] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  // Thông báo và chấp thuận: mỗi lần mở màn hình đăng nhập phải chọn "Đồng ý và tiếp tục" mới hiện ô đăng nhập.
  const [consent, setConsent] = useState<'pending' | 'agreed' | 'declined'>('pending');

  // Dọn mật khẩu mà bản cũ từng lưu trong localStorage.
  useEffect(() => { storage.remove(LEGACY_PASSWORD_KEY); }, []);

  // Đồng hồ đếm ngược khi đang bị khoá: chạy mỗi giây, dừng khi hết khoá.
  useEffect(() => {
    if (!lockUntil || lockUntil <= Date.now()) return;
    const id = setInterval(() => {
      const t = Date.now();
      setNow(t);
      if (t >= lockUntil) { setLockUntil(0); setError(''); }
    }, 1000);
    return () => clearInterval(id);
  }, [lockUntil]);

  // Đổi sang tên đăng nhập khác thì soi lại trạng thái khoá của tên đó.
  useEffect(() => {
    const u = username.trim();
    if (!u) { setLockUntil(0); return; }
    const l = readLock(u);
    setLockUntil(l.until > Date.now() ? l.until : 0);
  }, [username]);

  const lockRemainMs = lockUntil - now;
  const locked = lockRemainMs > 0;

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    const user = username.trim();
    setError('');
    if (!user || !password) {
      setError('Vui lòng nhập đầy đủ tên đăng nhập và mật khẩu.');
      return;
    }
    // Đang trong thời gian bị khoá thì không gọi máy chủ nữa.
    const lock = readLock(user);
    if (lock.until > Date.now()) {
      setLockUntil(lock.until);
      setError(`Bạn đã nhập sai mật khẩu ${MAX_LOGIN_FAILS} lần. Vui lòng thử lại sau ${fmtRemain(lock.until - Date.now())}.`);
      return;
    }

    // Báo trước khi gọi máy chủ: sự kiện SIGNED_IN có thể tới trước khi lệnh đăng nhập trả về.
    onLoginAttempt();
    setLoading(true);
    try {
      const guard = await loginViaGuard(user, password);
      if (guard.kind === 'locked') {
        writeLock(user, { fails: MAX_LOGIN_FAILS, until: guard.until });
        setLockUntil(guard.until);
        return;
      }
      if (guard.kind === 'rejected') { setError(guard.message); return; }
      if (guard.kind === 'unavailable') {
        const { error: signInErr } = await supabase.auth.signInWithPassword({ email: usernameToEmail(user), password });
        if (signInErr) throw signInErr;
      }

      clearLock(user);
      setLockUntil(0);
      if (rememberMe) {
        storage.set(REMEMBER_KEY, '1');
        storage.set(REMEMBER_USER_KEY, user);
      } else {
        storage.remove(REMEMBER_KEY);
        storage.remove(REMEMBER_USER_KEY);
      }
      setPassword('');
    } catch (err) {
      console.error('Login failed:', err);
      const { message, lockUntil: until } = describeLoginError(user, err instanceof Error ? err.message : String(err ?? ''));
      if (until) setLockUntil(until);
      setError(message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className={cn('fixed inset-0 z-50 overflow-y-auto bg-black flex items-center justify-center p-4 sm:p-6', consent === 'agreed' && 'lg:justify-end lg:pr-[7vw]')}>
      {/* Nền video toàn màn hình */}
      <HeroVideo src="/videos/ialy-0041.mp4" poster="/videos/ialy-0041.jpg" className="fixed" />
      <div className="fixed inset-0 bg-gradient-to-r from-black/75 via-black/35 to-black/60 pointer-events-none" />
      <div className={cn('hidden fixed left-[7vw] bottom-[12vh] max-w-[560px] text-white pointer-events-none', consent === 'agreed' && 'lg:block')}>
        <p className="text-[13px] font-semibold tracking-[0.35em] text-white/70 mb-4">CÔNG TY THUỶ ĐIỆN IALY</p>
        <h2 className="font-display text-white text-[56px] xl:text-[68px] font-extrabold uppercase leading-[0.98] tracking-[-0.01em]">
          Vận hành<br />an toàn – tin cậy
        </h2>
      </div>
      {consent === 'pending' && <ConsentDialog onAgree={() => setConsent('agreed')} onDecline={() => setConsent('declined')} />}
      {consent === 'declined' && <ConsentDeclined onReview={() => setConsent('pending')} />}
      {consent === 'agreed' && <motion.div
        initial={{ y: 14, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.35 }}
        className="relative w-full max-w-[420px] my-auto bg-black/55 backdrop-blur-xl border border-white/15 text-white overflow-hidden"
      >
        {/* Đầu thẻ: logo EVN + tên ứng dụng */}
        <div className="px-7 sm:px-8 pt-7 pb-6 text-center">
          <div className="inline-flex items-center justify-center px-4 py-2.5 bg-white">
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

        <form onSubmit={handleLogin} className="px-7 sm:px-8 py-6 space-y-4">
          <div>
            <label htmlFor="login-user" className="block text-[11px] font-bold tracking-[0.2em] text-white/70 mb-2">TÊN ĐĂNG NHẬP</label>
            <div className="relative">
              <UserIcon size={17} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-white/50 pointer-events-none" />
              <input
                id="login-user"
                type="text"
                autoComplete="username"
                value={username}
                onChange={(e) => { setUsername(e.target.value); if (error) setError(''); }}
                placeholder="Tên đăng nhập"
                className="w-full pl-11 pr-4 py-3 bg-white/10 border border-white/20 text-[15px] text-white placeholder:text-white/40 focus:outline-none focus:bg-white/15 focus:border-white transition"
              />
            </div>
          </div>

          <div>
            <label htmlFor="login-pass" className="block text-[11px] font-bold tracking-[0.2em] text-white/70 mb-2">MẬT KHẨU</label>
            <div className="relative">
              <Lock size={17} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-white/50 pointer-events-none" />
              <input
                id="login-pass"
                type={showPw ? 'text' : 'password'}
                autoComplete="current-password"
                value={password}
                onChange={(e) => { setPassword(e.target.value); if (error) setError(''); }}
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
            <input type="checkbox" checked={rememberMe} onChange={(e) => setRememberMe(e.target.checked)} className="sr-only" />
            <span className={cn('w-[20px] h-[20px] border-2 flex items-center justify-center shrink-0 transition', rememberMe ? 'bg-white border-white' : 'bg-transparent border-white/50')}>
              {rememberMe && <Check size={14} className="text-black" strokeWidth={3.5} />}
            </span>
            <span className="text-[12px] font-bold tracking-[0.12em] text-white/80">GHI NHỚ TÊN ĐĂNG NHẬP</span>
          </label>

          {(locked || error) && (
            <div role="alert" className="flex items-start gap-2.5 px-3.5 py-3 bg-red-500/15 border border-red-400/50 text-[13.5px] leading-snug text-red-200">
              <AlertCircle size={16} className="shrink-0 mt-0.5" />
              <span>
                {locked ? `Đã nhập sai mật khẩu ${MAX_LOGIN_FAILS} lần. Vui lòng thử lại sau ${fmtRemain(lockRemainMs)}.` : error}
              </span>
            </div>
          )}

          <button
            type="submit"
            disabled={loading || locked}
            className="w-full flex items-center justify-center gap-2.5 py-3.5 border-2 border-white text-white text-[14px] font-bold tracking-[0.2em] hover:bg-white hover:text-black active:translate-y-px disabled:opacity-60 disabled:cursor-not-allowed transition-colors duration-300"
          >
            {loading ? 'ĐANG ĐĂNG NHẬP…' : <>ĐĂNG NHẬP HỆ THỐNG <ArrowRight size={18} /></>}
          </button>

          <p className="text-[12px] leading-relaxed text-center text-white/50 pt-3 border-t border-white/10">
            Tài khoản do quản trị viên cấp. Liên hệ admin nếu cần quyền truy cập.
          </p>
        </form>

        <div className="px-7 sm:px-8 py-4 bg-black/40 border-t border-white/10 text-center">
          <p className="text-[11px] leading-relaxed tracking-wide text-white/50">© 2026 CÔNG TY THUỶ ĐIỆN IALY – TẬP ĐOÀN ĐIỆN LỰC VIỆT NAM</p>
          <p className="text-[10.5px] text-white/35 mt-1">Phiên bản 2026.07.09</p>
        </div>
      </motion.div>}
    </div>
  );
}
