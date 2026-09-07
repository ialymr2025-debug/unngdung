import React, { useEffect, useState, useCallback } from 'react';
import { supabase } from '../lib/supabase';
import { ShieldCheck, UserPlus, Trash2, Loader2 } from 'lucide-react';
import { cn } from '../lib/utils';

const LOGIN_DOMAIN = 'ialy.local';
const toEmail = (u: string) => `${u.trim().toLowerCase()}@${LOGIN_DOMAIN}`;
const toUsername = (email: string) => (email || '').replace(new RegExp(`@${LOGIN_DOMAIN}$`), '');

interface AdminManagerProps {
  currentEmail: string | null;
}

export function AdminManager({ currentEmail }: AdminManagerProps) {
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
    if (error) { flash('Cấp quyền thất bại: ' + error.message, 'err'); return; }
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
    const { error } = await supabase.from('admins').delete().eq('email', email);
    setBusy(false);
    if (error) { flash('Thu hồi thất bại: ' + error.message, 'err'); return; }
    flash(`Đã thu hồi quyền admin của "${toUsername(email)}".`, 'ok');
    load();
  };

  return (
    <div className="ui-card p-6 mb-6">
      <div className="flex items-center gap-2.5 mb-1">
        <ShieldCheck size={18} className="text-brand-600" />
        <h3 className="text-body font-semibold text-ink-800">Quản lý quản trị viên</h3>
      </div>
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
    </div>
  );
}
