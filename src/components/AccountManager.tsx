import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { supabase } from '../lib/supabase';
import { KeyRound, Search, ShieldAlert, Loader2, CheckCircle2, RefreshCw, UserPlus, Trash2, X } from 'lucide-react';
import { cn } from '../lib/utils';

/**
 * Quản lý tài khoản (thêm, xoá, đặt lại mật khẩu) — chỉ admin@ialy.local.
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

const inputCls =
  'w-full h-11 px-3.5 rounded-md bg-white border border-ink-200 text-body-sm text-ink-800 outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/15';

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

  // Khung bên phải làm hai việc: đặt lại mật khẩu, hoặc tạo tài khoản mới.
  const [creating, setCreating] = useState(false);
  const [nUser, setNUser] = useState('');
  const [nPw, setNPw] = useState('');
  const [nName, setNName] = useState('');
  const [nTitle, setNTitle] = useState('');
  const [nTeam, setNTeam] = useState('');
  // Xoá là việc không lấy lại được, nên phải bấm xác nhận lần hai.
  const [confirmDel, setConfirmDel] = useState<AccountRow | null>(null);
  const [deleting, setDeleting] = useState(false);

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
    if (target || creating) formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [target, creating]);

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

  const createAccount = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (saving) return;
    setMsg(null);
    const username = nUser.trim().toLowerCase();
    if (!/^[a-z0-9._-]{3,32}$/.test(username)) {
      setMsg({ text: 'Tên đăng nhập chỉ gồm chữ thường không dấu, số, dấu chấm/gạch (3–32 ký tự).', ok: false });
      return;
    }
    if (nPw.length < 6) { setMsg({ text: 'Mật khẩu phải từ 6 ký tự trở lên.', ok: false }); return; }

    setSaving(true);
    try {
      const { data, error } = await supabase.functions.invoke(FN, {
        body: { action: 'create', username, password: nPw, fullName: nName, title: nTitle, team: nTeam },
      });
      if (error) throw error;
      if ((data as any)?.error) throw new Error((data as any).error);
      setMsg({ text: `Đã tạo tài khoản "${username}". Mật khẩu: ${nPw}`, ok: true });
      logActivity?.('Thêm tài khoản', `Tạo tài khoản "${username}"`);
      setNUser(''); setNPw(''); setNName(''); setNTitle(''); setNTeam('');
      setCreating(false);
      load();
    } catch (e: any) {
      setMsg({ text: e?.message || 'Tạo tài khoản thất bại.', ok: false });
    } finally {
      setSaving(false);
    }
  };

  const removeAccount = async () => {
    if (!confirmDel || deleting) return;
    setMsg(null);
    setDeleting(true);
    try {
      const { data, error } = await supabase.functions.invoke(FN, {
        body: { action: 'delete', userId: confirmDel.id },
      });
      if (error) throw error;
      if ((data as any)?.error) throw new Error((data as any).error);
      setMsg({ text: `Đã xoá tài khoản "${confirmDel.username}".`, ok: true });
      logActivity?.('Xoá tài khoản', `Xoá tài khoản "${confirmDel.username}"`);
      if (target?.id === confirmDel.id) setTarget(null);
      setConfirmDel(null);
      load();
    } catch (e: any) {
      setMsg({ text: e?.message || 'Xoá tài khoản thất bại.', ok: false });
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h2 className="ui-heading text-h3 text-ink-800 flex items-center gap-2">
            <KeyRound size={20} className="text-brand-600" /> Quản lý tài khoản
          </h2>
          <p className="text-body-sm text-ink-500 mt-1">
            Thêm, xoá tài khoản và cấp lại mật khẩu. Chỉ tài khoản quản trị cao nhất dùng được.
          </p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => { setCreating(true); setTarget(null); setMsg(null); }}
            className="ui-btn ui-btn-primary h-10 px-3.5"
          >
            <UserPlus size={15} /> Thêm tài khoản
          </button>
          <button onClick={load} disabled={loading} className="ui-btn ui-btn-quiet h-10 px-3.5 disabled:opacity-50">
            <RefreshCw size={15} className={loading ? 'animate-spin' : ''} /> Tải lại
          </button>
        </div>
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
                <div
                  key={u.id}
                  className={cn(
                    'border-b border-ink-100 transition-colors flex items-center gap-1 pr-2',
                    target?.id === u.id ? 'bg-brand-50' : 'hover:bg-fog-white'
                  )}
                >
                  <button
                    onClick={() => { setTarget(u); setCreating(false); setPw1(''); setPw2(''); setMsg(null); }}
                    className="flex-1 min-w-0 text-left px-5 py-3.5 flex items-center gap-3"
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
                  {/* Không cho xoá chính tài khoản quản trị cao nhất. */}
                  {u.username !== 'admin' && (
                    <button
                      onClick={() => { setConfirmDel(u); setMsg(null); }}
                      className="shrink-0 p-2 rounded-md text-ink-300 hover:text-danger hover:bg-danger/10 transition"
                      title={`Xoá tài khoản @${u.username}`}
                      aria-label={`Xoá tài khoản @${u.username}`}
                    >
                      <Trash2 size={16} />
                    </button>
                  )}
                </div>
              ))
            )}
          </div>
        </div>

        {/* Biểu mẫu đặt lại */}
        <form ref={formRef} onSubmit={submit} className="ui-card p-5 space-y-4 scroll-mt-4">
          <p className="overline">{creating ? 'Tài khoản mới' : 'Mật khẩu mới'}</p>
          {creating ? (
            <>
              <div>
                <label className="text-body-sm font-medium text-ink-700 mb-1.5 block">Tên đăng nhập *</label>
                <input
                  value={nUser}
                  onChange={(e) => setNUser(e.target.value)}
                  placeholder="vd: nguyenvana"
                  autoComplete="off"
                  className={inputCls}
                />
                <p className="text-caption text-ink-400 mt-1">Chữ thường không dấu, số, dấu chấm hoặc gạch.</p>
              </div>
              <div>
                <label className="text-body-sm font-medium text-ink-700 mb-1.5 block">Mật khẩu *</label>
                <input
                  type="text"
                  value={nPw}
                  onChange={(e) => setNPw(e.target.value)}
                  placeholder="Tối thiểu 6 ký tự"
                  autoComplete="off"
                  className={inputCls}
                />
              </div>
              <div>
                <label className="text-body-sm font-medium text-ink-700 mb-1.5 block">Họ và tên</label>
                <input value={nName} onChange={(e) => setNName(e.target.value)} placeholder="Nguyễn Văn A" className={inputCls} />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-body-sm font-medium text-ink-700 mb-1.5 block">Chức danh</label>
                  <input value={nTitle} onChange={(e) => setNTitle(e.target.value)} placeholder="Trực chính" className={inputCls} />
                </div>
                <div>
                  <label className="text-body-sm font-medium text-ink-700 mb-1.5 block">Kíp</label>
                  <input value={nTeam} onChange={(e) => setNTeam(e.target.value)} placeholder="1" className={inputCls} />
                </div>
              </div>
              <p className="text-caption text-ink-400 leading-relaxed">
                Mật khẩu hiển thị dạng chữ để bạn đọc lại cho người dùng. Hãy nhắc họ tự đổi sau khi đăng nhập được.
              </p>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={createAccount}
                  disabled={saving || !nUser || !nPw}
                  className="ui-btn ui-btn-primary flex-1 justify-center disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  {saving ? <><Loader2 size={16} className="animate-spin" /> Đang tạo…</> : <><UserPlus size={16} /> Tạo tài khoản</>}
                </button>
                <button type="button" onClick={() => setCreating(false)} className="ui-btn ui-btn-ghost">Huỷ</button>
              </div>
            </>
          ) : !target ? (
            <p className="text-body-sm text-ink-400 py-6 text-center">
              Chọn một tài khoản trong danh sách để đặt lại mật khẩu, hoặc bấm “Thêm tài khoản”.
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

      {/* Hỏi lại trước khi xoá — xoá tài khoản là không lấy lại được. */}
      {confirmDel && (
        <div
          className="fixed inset-0 z-[260] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-md"
          onClick={() => !deleting && setConfirmDel(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm bg-white rounded-2xl p-6 shadow-2xl border border-ink-100 flex flex-col gap-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-body font-semibold text-ink-800">Xoá tài khoản</h3>
              <button type="button" onClick={() => setConfirmDel(null)} disabled={deleting} className="p-1.5 hover:bg-ink-50 rounded-full">
                <X size={16} className="text-ink-400" />
              </button>
            </div>
            <p className="text-body-sm text-ink-600 leading-relaxed">
              Xoá tài khoản <b>{confirmDel.fullName || confirmDel.username}</b> (@{confirmDel.username})?
              Người này sẽ không đăng nhập được nữa. Tin nhắn và góp ý cũ vẫn còn.
              Thao tác này không hoàn tác được.
            </p>
            <div className="flex gap-2">
              <button type="button" onClick={() => setConfirmDel(null)} disabled={deleting} className="flex-1 ui-btn ui-btn-ghost justify-center">
                Huỷ
              </button>
              <button
                type="button"
                onClick={removeAccount}
                disabled={deleting}
                className="flex-1 justify-center inline-flex items-center gap-2 h-10 px-4 rounded-md bg-danger text-white font-medium text-body-sm hover:opacity-90 disabled:opacity-50 transition"
              >
                {deleting ? <><Loader2 size={16} className="animate-spin" /> Đang xoá…</> : <><Trash2 size={16} /> Xoá</>}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
