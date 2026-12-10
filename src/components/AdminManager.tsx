import React, { useEffect, useState, useCallback } from 'react';
import { supabase } from '../lib/supabase';
import { ShieldCheck, UserPlus, Trash2, Loader2, ChevronDown } from 'lucide-react';
import { cn } from '../lib/utils';

const LOGIN_DOMAIN = 'ialy.local';
const toEmail = (u: string) => `${u.trim().toLowerCase()}@${LOGIN_DOMAIN}`;
const toUsername = (email: string) => (email || '').replace(new RegExp(`@${LOGIN_DOMAIN}$`), '');
// Lỗi bị RLS chặn (bảng admins chưa mở quyền ghi cho admin) -> báo rõ cách xử lý.
const RLS_HINT = 'Cơ sở dữ liệu chưa cho phép ghi bảng admins — cần chạy supabase/sql/admins-write-by-admin.sql trong Supabase SQL Editor.';
const errText = (e: { code?: string; message: string }) => (e.code === '42501' || /row-level security/i.test(e.message) ? RLS_HINT : e.message);

interface AdminManagerProps {
  currentEmail: string | null;
}

export function AdminManager({ currentEmail }: AdminManagerProps) {
  const [open, setOpen] = useState(false);
  const [admins, setAdmins] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ text: string; type: 'ok' | 'err' } | null>(null);

  const flash = (text: string, type: 'ok' | 'err') => {
    setMsg({ text, type });
    setTimeout(() => setMsg(null), 3500);
  };

  const load = useCallback(async () => {
    setLoading(true);
    const { data, error } = await supabase.from('admins').select('email').order('email');
    if (error) flash('Không tải được danh sách admin: ' + error.message, 'err');
    setAdmins((data || []).map((r: any) => r.email));
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  const addAdmin = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const uname = input.trim().toLowerCase();
    if (!uname) return;
    const email = toEmail(uname);
    if (admins.includes(email)) { flash('Tài khoản này đã là admin.', 'err'); return; }
    setBusy(true);
    const { error } = await supabase.from('admins').insert({ email });
    setBusy(false);
    if (error) { flash('Cấp quyền thất bại: ' + errText(error), 'err'); return; }
    setInput('');
    flash(`Đã cấp quyền admin cho "${uname}".`, 'ok');
    load();
  };

  const removeAdmin = async (email: string) => {
    if (currentEmail && email.toLowerCase() === currentEmail.toLowerCase()) {
      flash('Không thể tự thu hồi quyền admin của chính mình.', 'err');
      return;
    }
    if (admins.length <= 1) { flash('Phải còn ít nhất 1 admin.', 'err'); return; }
    setBusy(true);
    // RLS chặn xoá thì không báo lỗi mà chỉ xoá 0 dòng -> lấy lại dòng đã xoá để biết chắc.
    const { data, error } = await supabase.from('admins').delete().eq('email', email).select('email');
    setBusy(false);
    if (error) { flash('Thu hồi thất bại: ' + errText(error), 'err'); return; }
    if (!data?.length) { flash('Thu hồi thất bại: ' + RLS_HINT, 'err'); return; }
    flash(`Đã thu hồi quyền admin của "${toUsername(email)}".`, 'ok');
    load();
  };

  return (
    <div className="ui-card mb-6 overflow-hidden">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open}
        className="w-full flex items-center gap-2.5 px-6 py-4 text-left hover:bg-ink-50/50">
        <ShieldCheck size={18} className="text-brand-600 shrink-0" />
        <h3 className="text-body font-semibold text-ink-800">Quản lý quản trị viên</h3>
        {!open && !loading && <span className="px-2 py-0.5 rounded-full bg-ink-50 text-[11.5px] text-ink-600">{admins.length} quản trị viên</span>}
        <ChevronDown size={18} className={cn('ml-auto text-ink-400 transition-transform shrink-0', open && 'rotate-180')} />
      </button>
      {open && <div className="px-6 pb-6">
      <p className="text-caption text-ink-400 mb-4">
        Cấp hoặc thu hồi quyền admin theo tên đăng nhập. Người được cấp sẽ có quyền admin ở lần đăng nhập/tải lại kế tiếp.
      </p>

      <form onSubmit={addAdmin} className="flex flex-wrap gap-2 mb-4">
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Nhập tên đăng nhập (vd: anhdv)"
          className="flex-1 min-w-[180px] px-4 py-2.5 rounded-xl border border-hairline bg-white text-ink-black focus:outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 transition text-body-sm"
        />
        <button
          type="submit"
          disabled={busy}
          className="steep-pill steep-pill-filled px-5 py-2.5 justify-center disabled:opacity-60 text-body-sm"
        >
          <UserPlus size={16} /> Cấp quyền
        </button>
      </form>

      {msg && (
        <div className={cn(
          'mb-3 px-3 py-2 rounded-lg text-caption',
          msg.type === 'ok' ? 'bg-success-50 text-success-700' : 'bg-danger-50 text-danger-700'
        )}>
          {msg.text}
        </div>
      )}

      {loading ? (
        <div className="flex items-center gap-2 text-ink-400 text-body-sm py-4">
          <Loader2 size={16} className="animate-spin" /> Đang tải…
        </div>
      ) : (
        <ul className="divide-y divide-ink-100 border border-ink-100 rounded-xl overflow-hidden">
          {admins.map((email) => {
            const isSelf = currentEmail && email.toLowerCase() === currentEmail.toLowerCase();
            return (
              <li key={email} className="flex items-center justify-between px-4 py-3 bg-white">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-full bg-accent-100 text-accent-800 flex items-center justify-center text-[13px] font-semibold shrink-0">
                    {toUsername(email)[0]?.toUpperCase() || '?'}
                  </div>
                  <div className="min-w-0">
                    <p className="text-body-sm font-medium text-ink-800 truncate">
                      {toUsername(email)} {isSelf && <span className="text-caption text-ink-400">(bạn)</span>}
                    </p>
                    <p className="text-caption text-ink-400 truncate">{email}</p>
                  </div>
                </div>
                <button
                  onClick={() => removeAdmin(email)}
                  disabled={busy || !!isSelf}
                  className="p-2 rounded-lg text-ink-400 hover:bg-danger-50 hover:text-danger transition disabled:opacity-30 disabled:hover:bg-transparent disabled:hover:text-ink-400"
                  title={isSelf ? 'Không thể tự thu hồi' : 'Thu hồi quyền admin'}
                >
                  <Trash2 size={16} />
                </button>
              </li>
            );
          })}
        </ul>
      )}
      </div>}
    </div>
  );
}
