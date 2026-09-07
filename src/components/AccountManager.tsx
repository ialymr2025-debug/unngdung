import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { supabase } from '../lib/supabase';
import { KeyRound, Search, ShieldAlert, Loader2, CheckCircle2, RefreshCw } from 'lucide-react';
import { cn } from '../lib/utils';

/**
 * Đặt lại mật khẩu cho tài khoản khác — chỉ dành cho admin@ialy.local.
 *
 * Toàn bộ thao tác đi qua Edge Function `admin-reset-password`; service_role
 * key nằm phía máy chủ, không có trong mã frontend. Quyền được kiểm tra lại
 * ở phía máy chủ, nên việc ẩn/hiện giao diện ở đây chỉ là tiện dụng, không
 * phải lớp bảo vệ.
 */
type AccountRow = {
  id: string;
  email: string;
  username: string;
  fullName: string | null;
  title: string | null;
  team: string | null;
  lastSignInAt: string | null;
};

// Tên Edge Function đã deploy trên Supabase. Trình soạn thảo của Supabase tự
// sinh tên ngẫu nhiên khi tạo hàm, nên tên thật là 'bright-service'. Nếu sau
// này deploy lại với tên rõ nghĩa hơn thì chỉ cần sửa đúng dòng này.
const FN = 'bright-service';

export const AccountManager: React.FC<{ logActivity?: (a: string, d: string) => void }> = ({ logActivity }) => {
  const [users, setUsers] = useState<AccountRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadErr, setLoadErr] = useState('');
  const [search, setSearch] = useState('');

  const [target, setTarget] = useState<AccountRow | null>(null);
  const [pw1, setPw1] = useState('');
  const [pw2, setPw2] = useState('');
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ text: string; ok: boolean } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadErr('');
    try {
      const { data, error } = await supabase.functions.invoke(FN, { body: { action: 'list' } });
      if (error) throw error;
      if ((data as any)?.error) throw new Error((data as any).error);
      setUsers(((data as any)?.users ?? []) as AccountRow[]);
    } catch (e: any) {
      const raw = e?.message || '';
      setLoadErr(
        /failed to send|not found|non-2xx/i.test(raw)
          ? 'Chưa triển khai Edge Function "admin-reset-password" trên Supabase, hoặc bạn không có quyền.'
          : raw || 'Không tải được danh sách tài khoản.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  // Trên điện thoại biểu mẫu nằm DƯỚI danh sách dài, nên khi chọn một tài
  // khoản phải cuộn tới nơi nhập mật khẩu, nếu không sẽ tưởng bấm không ăn.
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (target) formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [target]);

  const filtered = useMemo(() => {
    const k = search.trim().toLowerCase();
    if (!k) return users;
    return users.filter(
      (u) => u.username.toLowerCase().includes(k) || (u.fullName || '').toLowerCase().includes(k)
    );
  }, [users, search]);

  const submit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!target || saving) return;
    setMsg(null);
    if (pw1.length < 6) { setMsg({ text: 'Mật khẩu mới phải từ 6 ký tự trở lên.', ok: false }); return; }
    if (pw1 !== pw2) { setMsg({ text: 'Xác nhận mật khẩu không khớp.', ok: false }); return; }

    setSaving(true);
    try {
      const { data, error } = await supabase.functions.invoke(FN, {
        body: { action: 'reset', userId: target.id, newPassword: pw1 },
      });
      if (error) throw error;
      if ((data as any)?.error) throw new Error((data as any).error);
      setMsg({ text: `Đã đặt lại mật khẩu cho "${target.username}".`, ok: true });
      logActivity?.('Đặt lại mật khẩu', `Đặt lại mật khẩu tài khoản "${target.username}"`);
      setPw1('');
      setPw2('');
      setTarget(null);
    } catch (e: any) {
      setMsg({ text: e?.message || 'Đặt lại mật khẩu thất bại.', ok: false });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h2 className="ui-heading text-h3 text-ink-800 flex items-center gap-2">
            <KeyRound size={20} className="text-brand-600" /> Đặt lại mật khẩu tài khoản
          </h2>
          <p className="text-body-sm text-ink-500 mt-1">
            Cấp mật khẩu mới cho người dùng quên mật khẩu. Chỉ tài khoản quản trị cao nhất dùng được.
          </p>
        </div>
        <button onClick={load} disabled={loading} className="ui-btn ui-btn-quiet h-10 px-3.5 disabled:opacity-50">
          <RefreshCw size={15} className={loading ? 'animate-spin' : ''} /> Tải lại
        </button>
      </div>

      {loadErr && (
        <div className="flex items-start gap-2.5 p-4 rounded-md bg-danger/5 border border-danger/20 text-body-sm text-danger">
          <ShieldAlert size={17} className="shrink-0 mt-0.5" />
          <span>{loadErr}</span>
        </div>
      )}

      {msg && (
        <div className={cn(
          'flex items-start gap-2.5 p-4 rounded-md border text-body-sm',
          msg.ok ? 'bg-success/5 border-success/25 text-success' : 'bg-danger/5 border-danger/20 text-danger'
        )}>
          {msg.ok ? <CheckCircle2 size={17} className="shrink-0 mt-0.5" /> : <ShieldAlert size={17} className="shrink-0 mt-0.5" />}
          <span>{msg.text}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-[1fr_360px] gap-6 items-start">
        {/* Danh sách tài khoản */}
        <div className="ui-card overflow-hidden">
          <div className="p-4 border-b border-ink-100">
            <div className="relative">
              <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-400" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Tìm tên đăng nhập, họ tên…"
                className="w-full pl-9 pr-3 h-11 rounded-md bg-white border border-ink-200 text-body-sm text-ink-800 outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/15"
              />
            </div>
          </div>

          <div className="max-h-[440px] overflow-y-auto custom-scrollbar">
            {loading ? (
              <div className="p-10 text-center text-ink-400 text-body-sm flex items-center justify-center gap-2">
                <Loader2 size={16} className="animate-spin" /> Đang tải danh sách…
              </div>
            ) : filtered.length === 0 ? (
              <div className="p-10 text-center text-ink-400 text-body-sm">Không có tài khoản phù hợp.</div>
            ) : (
              filtered.map((u) => (
                <button
                  key={u.id}
                  onClick={() => { setTarget(u); setPw1(''); setPw2(''); setMsg(null); }}
                  className={cn(
                    'w-full text-left px-5 py-3.5 border-b border-ink-100 transition-colors flex items-center gap-3',
                    target?.id === u.id ? 'bg-brand-50' : 'hover:bg-fog-white'
                  )}
                >
                  <div className="w-9 h-9 rounded-full bg-brand-100 text-brand-700 flex items-center justify-center text-[13px] font-semibold shrink-0">
                    {(u.fullName || u.username || '?')[0].toUpperCase()}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-body-sm font-medium text-ink-800 truncate">
                      {u.fullName || u.username}
                      {u.title && <span className="ml-2 text-[11px] font-semibold text-accent-700">{u.title}</span>}
                    </div>
                    <div className="text-caption text-ink-400 truncate">
                      @{u.username}{u.team ? ` · Kíp ${u.team}` : ''}
                    </div>
                  </div>
                </button>
              ))
            )}
          </div>
        </div>

        {/* Biểu mẫu đặt lại */}
        <form ref={formRef} onSubmit={submit} className="ui-card p-5 space-y-4 scroll-mt-4">
          <p className="overline">Mật khẩu mới</p>
          {!target ? (
            <p className="text-body-sm text-ink-400 py-6 text-center">
              Chọn một tài khoản trong danh sách để đặt lại mật khẩu.
            </p>
          ) : (
            <>
              <div className="p-3 rounded-md bg-fog-white border border-ink-200">
                <p className="text-body-sm font-medium text-ink-800">{target.fullName || target.username}</p>
                <p className="text-caption text-ink-400">@{target.username}</p>
              </div>
              <div>
                <label className="text-body-sm font-medium text-ink-700 mb-1.5 block">Mật khẩu mới</label>
                <input
                  type="text"
                  value={pw1}
                  onChange={(e) => setPw1(e.target.value)}
                  placeholder="Tối thiểu 6 ký tự"
                  autoComplete="off"
                  className="w-full h-11 px-3.5 rounded-md bg-white border border-ink-200 text-body-sm text-ink-800 outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/15"
                />
              </div>
              <div>
                <label className="text-body-sm font-medium text-ink-700 mb-1.5 block">Nhập lại mật khẩu mới</label>
                <input
                  type="text"
                  value={pw2}
                  onChange={(e) => setPw2(e.target.value)}
                  placeholder="Nhập lại cho khớp"
                  autoComplete="off"
                  className="w-full h-11 px-3.5 rounded-md bg-white border border-ink-200 text-body-sm text-ink-800 outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/15"
                />
              </div>
              <p className="text-caption text-ink-400 leading-relaxed">
                Mật khẩu hiển thị dạng chữ để bạn đọc lại cho người dùng. Hãy nhắc họ tự đổi
                mật khẩu sau khi đăng nhập được.
              </p>
              <div className="flex gap-2">
                <button type="submit" disabled={saving || !pw1 || !pw2} className="ui-btn ui-btn-primary flex-1 justify-center disabled:opacity-40 disabled:cursor-not-allowed">
                  {saving ? <><Loader2 size={16} className="animate-spin" /> Đang lưu…</> : <><KeyRound size={16} /> Đặt lại</>}
                </button>
                <button type="button" onClick={() => { setTarget(null); setPw1(''); setPw2(''); }} className="ui-btn ui-btn-ghost">
                  Huỷ
                </button>
              </div>
            </>
          )}
        </form>
      </div>
    </div>
  );
};
