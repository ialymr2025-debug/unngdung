// Hộp thoại tài khoản: đổi mật khẩu và cập nhật hồ sơ (tên, chức vụ, kíp).
import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Eye, EyeOff, X } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { mapSupabaseUser, type AppUser } from '../../lib/auth';
import type { Notify } from '../Toast';

const MIN_PASSWORD_LENGTH = 6;
// Chức vụ và Kíp là danh sách cố định (dropdown).
const TITLE_OPTIONS = ['Quản đốc', 'Phó Quản Đốc'];
const TEAM_OPTIONS = ['1', '2', '3', '4', '5', 'HC'];

const INPUT = 'w-full px-4 py-2.5 rounded-xl border border-hairline bg-white text-ink-black focus:outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 transition';
const errMsg = (e: unknown) => (e instanceof Error ? e.message : '') || 'Không xác định';

type LogActivity = (action: string, details: string) => void;

// Khung chung của hai hộp thoại: nền mờ, bấm ra ngoài để đóng.
function Dialog({ open, title, onClose, onSubmit, children }: {
  open: boolean;
  title: string;
  onClose: () => void;
  onSubmit: (e: React.FormEvent) => void;
  children: React.ReactNode;
}) {
  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[260] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-md" onClick={onClose}>
          <motion.form
            onSubmit={onSubmit}
            onClick={(e) => e.stopPropagation()}
            initial={{ scale: 0.95, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.95, opacity: 0 }}
            className="w-full max-w-sm bg-white rounded-2xl p-6 shadow-2xl border border-ink-100 flex flex-col gap-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-body font-semibold text-ink-800">{title}</h3>
              <button type="button" onClick={onClose} className="p-1.5 hover:bg-ink-50 rounded-full" aria-label="Đóng">
                <X size={16} className="text-ink-400" />
              </button>
            </div>
            {children}
          </motion.form>
        </div>
      )}
    </AnimatePresence>
  );
}

function DialogActions({ busy, onCancel, submitLabel }: { busy: boolean; onCancel: () => void; submitLabel: string }) {
  return (
    <div className="flex gap-2 pt-1">
      <button type="button" onClick={onCancel} className="flex-1 px-4 py-2.5 rounded-xl border border-hairline text-ink-600 hover:bg-ink-50 transition text-body-sm">
        Huỷ
      </button>
      <button type="submit" disabled={busy} className="flex-1 steep-pill steep-pill-filled px-4 py-2.5 justify-center disabled:opacity-60 text-body-sm">
        {busy ? 'Đang lưu…' : submitLabel}
      </button>
    </div>
  );
}

function PasswordField({ label, value, onChange, placeholder, show, onToggleShow }: {
  label: string; value: string; onChange: (v: string) => void; placeholder: string; show: boolean; onToggleShow: () => void;
}) {
  return (
    <div>
      <label className="block text-[13px] font-medium text-ink-black mb-1.5">{label}</label>
      <div className="relative">
        <input
          type={show ? 'text' : 'password'}
          autoComplete="new-password"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          className={`${INPUT} pr-12`}
        />
        <button
          type="button"
          onClick={onToggleShow}
          className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-md text-ink-400 hover:text-brand-600 hover:bg-ink-50 transition"
          aria-label={show ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
          title={show ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
        >
          {show ? <EyeOff size={17} /> : <Eye size={17} />}
        </button>
      </div>
    </div>
  );
}

export function ChangePasswordDialog({ open, onClose, notify, logActivity }: {
  open: boolean; onClose: () => void; notify: Notify; logActivity: LogActivity;
}) {
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  // Cho xem mật khẩu đang gõ để đối chiếu, đỡ gõ nhầm.
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);

  const close = () => { setPw(''); setPw2(''); setShow(false); onClose(); };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pw.length < MIN_PASSWORD_LENGTH) return notify(`Mật khẩu mới phải từ ${MIN_PASSWORD_LENGTH} ký tự trở lên.`, 'error');
    if (pw !== pw2) return notify('Xác nhận mật khẩu không khớp.', 'error');
    setBusy(true);
    try {
      const { error } = await supabase.auth.updateUser({ password: pw });
      if (error) throw error;
      close();
      notify('Đổi mật khẩu thành công!');
      logActivity('Đổi mật khẩu', 'Người dùng tự đổi mật khẩu');
    } catch (err) {
      console.error('Change password failed:', err);
      notify('Đổi mật khẩu thất bại: ' + errMsg(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} title="Đổi mật khẩu" onClose={close} onSubmit={submit}>
      <PasswordField label="Mật khẩu mới" value={pw} onChange={setPw} placeholder={`Tối thiểu ${MIN_PASSWORD_LENGTH} ký tự`} show={show} onToggleShow={() => setShow((v) => !v)} />
      <PasswordField label="Xác nhận mật khẩu mới" value={pw2} onChange={setPw2} placeholder="Nhập lại mật khẩu mới" show={show} onToggleShow={() => setShow((v) => !v)} />
      <DialogActions busy={busy} onCancel={close} submitLabel="Lưu mật khẩu" />
    </Dialog>
  );
}

export function ProfileDialog({ open, user, onClose, onSaved, notify, logActivity }: {
  open: boolean; user: AppUser; onClose: () => void; onSaved: (u: AppUser) => void; notify: Notify; logActivity: LogActivity;
}) {
  const [name, setName] = useState('');
  const [title, setTitle] = useState('');
  const [team, setTeam] = useState('');
  const [busy, setBusy] = useState(false);

  // Mỗi lần mở thì nạp lại từ hồ sơ hiện tại.
  useEffect(() => {
    if (!open) return;
    setName(user.fullName || '');
    setTitle(user.title || '');
    setTeam(user.team || '');
  }, [open, user]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const fullName = name.trim();
    if (!fullName) return notify('Vui lòng nhập tên.', 'error');
    setBusy(true);
    try {
      // Lưu vào user_metadata của Supabase; mapSupabaseUser đọc full_name/title/team.
      const { data, error } = await supabase.auth.updateUser({ data: { full_name: fullName, title: title || null, team: team || null } });
      if (error) throw error;
      const mapped = mapSupabaseUser(data?.user);
      if (mapped) onSaved(mapped);
      onClose();
      notify('Cập nhật hồ sơ thành công!');
      logActivity('Cập nhật hồ sơ', `Tên: ${fullName}${title ? ` · ${title}` : ''}${team ? ` · Kíp ${team}` : ''}`);
    } catch (err) {
      console.error('Update profile failed:', err);
      notify('Cập nhật hồ sơ thất bại: ' + errMsg(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} title="Cập nhật hồ sơ" onClose={onClose} onSubmit={submit}>
      <div>
        <label className="block text-[13px] font-medium text-ink-black mb-1.5">Tên</label>
        <input type="text" value={name} onChange={(e) => setName(e.target.value)} placeholder="Họ và tên" className={INPUT} />
      </div>
      <div>
        <label className="block text-[13px] font-medium text-ink-black mb-1.5">Chức vụ</label>
        <select value={title} onChange={(e) => setTitle(e.target.value)} className={INPUT}>
          <option value="">— Không (nhân viên) —</option>
          {TITLE_OPTIONS.map((o) => <option key={o} value={o}>{o}</option>)}
        </select>
      </div>
      <div>
        <label className="block text-[13px] font-medium text-ink-black mb-1.5">Kíp</label>
        <select value={team} onChange={(e) => setTeam(e.target.value)} className={INPUT}>
          <option value="">— Chưa chọn —</option>
          {TEAM_OPTIONS.map((o) => <option key={o} value={o}>{o === 'HC' ? 'Hành chính (HC)' : `Kíp ${o}`}</option>)}
        </select>
      </div>
      <DialogActions busy={busy} onCancel={onClose} submitLabel="Lưu hồ sơ" />
    </Dialog>
  );
}
