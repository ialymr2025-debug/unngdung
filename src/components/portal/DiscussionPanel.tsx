// Khung thảo luận của một nhóm gắn vào mục Cổng thông tin.
// Tin nhắn: tên người gửi + giờ gửi, cập nhật tức thì. Thành viên: admin thêm / xoá; mọi thành viên xem được danh sách.
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Download, FileText, ImageIcon, Loader2, MessagesSquare, Paperclip, Pencil, Send, Trash2, UserPlus, Users, X } from 'lucide-react';
import { cn } from '../../lib/utils';
import { displayUsername, usernameToEmail } from '../../lib/auth';
import { useAuthUser } from '../../hooks/useAuth';
import {
  FILE_ACCEPT, MAX_MESSAGE, addMember, checkFile, deleteGroup, deleteMessage, fileUrl, fmtSize, isImageName, listMembers, listMessages,
  markRead, removeMember, renameGroup, sendMessage, setActiveGroup, subscribeMessages, userDirectory, type DirectoryUser, type Member, type Message,
} from '../../lib/discussion';

const fmtTime = (iso: string) => {
  const d = new Date(iso);
  const now = new Date();
  const hm = d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
  if (d.toDateString() === now.toDateString()) return hm;
  const y = new Date(now); y.setDate(now.getDate() - 1);
  if (d.toDateString() === y.toDateString()) return `Hôm qua ${hm}`;
  return `${hm} ${d.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: d.getFullYear() === now.getFullYear() ? undefined : 'numeric' })}`;
};
const dayLabel = (iso: string) => {
  const d = new Date(iso); const now = new Date();
  if (d.toDateString() === now.toDateString()) return 'Hôm nay';
  return d.toLocaleDateString('vi-VN', { weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric' });
};
const initials = (s: string) => s.split(/\s+/).filter(Boolean).slice(-2).map((w) => w[0]?.toUpperCase()).join('') || '?';
const nameOf = (m: { name?: string | null; email: string }) => m.name || displayUsername(m.email);

/** Ảnh hoặc tệp đính kèm trong tin nhắn (link có chữ ký, chỉ thành viên mở được). */
function Attachment({ m, mine }: { m: Message; mine: boolean }) {
  const [src, setSrc] = useState<string | null>(null);
  const [err, setErr] = useState('');
  const isImg = m.file_type === 'image';
  useEffect(() => {
    if (!isImg || !m.file_path) return;
    let alive = true;
    fileUrl(m).then((u) => alive && setSrc(u)).catch((e) => alive && setErr(e.message));
    return () => { alive = false; };
  }, [isImg, m.file_path]);
  const download = async () => {
    try { window.open(await fileUrl(m, true), '_blank', 'noopener'); }
    catch (e) { alert(e instanceof Error ? e.message : 'Không tải được tệp'); }
  };
  if (isImg) {
    return err ? <p className="text-[12px] text-ink-400 italic">{err}</p> : (
      <a href={src || undefined} target="_blank" rel="noopener noreferrer" className="block" title={m.file_name || 'Ảnh'}>
        {src
          ? <img src={src} alt={m.file_name || 'Ảnh'} className="max-w-[260px] max-h-[260px] rounded-xl border border-ink-200 object-cover bg-white" loading="lazy" />
          : <span className="w-[200px] h-[140px] rounded-xl bg-ink-100 flex items-center justify-center text-ink-300"><ImageIcon size={28} /></span>}
      </a>
    );
  }
  return (
    <button type="button" onClick={download} title="Tải về"
      className={cn('flex items-center gap-2.5 max-w-[280px] px-3 py-2 rounded-xl border text-left hover:border-brand-400', mine ? 'bg-brand-50 border-brand-200' : 'bg-white border-ink-200')}>
      <FileText size={22} className="shrink-0 text-brand-600" />
      <span className="min-w-0">
        <span className="block text-[13px] font-semibold text-ink-800 truncate">{m.file_name || 'Tệp đính kèm'}</span>
        <span className="block text-[11.5px] text-ink-400">{fmtSize(m.file_size)} · bấm để tải về</span>
      </span>
      <Download size={15} className="shrink-0 text-ink-400" />
    </button>
  );
}

export function DiscussionPanel({ groupId, title, isAdmin, isMember, onClose }: { groupId: string; title: string; isAdmin: boolean; isMember: boolean; onClose: () => void }) {
  const { user } = useAuthUser();
  const me = useMemo(() => (user?.email ? { uid: user.uid, email: user.email.toLowerCase(), name: user.fullName || user.displayName || displayUsername(user.email) } : null), [user]);
  const [messages, setMessages] = useState<Message[] | null>(null);
  const [members, setMembers] = useState<Member[]>([]);
  const [error, setError] = useState('');
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [file, setFile] = useState<File | null>(null);         // tệp chờ gửi
  const [preview, setPreview] = useState<string | null>(null); // xem trước nếu là ảnh
  const [dragOver, setDragOver] = useState(false);
  const [progress, setProgress] = useState(0); // % tải tệp lên OneDrive
  const fileRef = useRef<HTMLInputElement>(null);
  // Admin chưa là thành viên: không đọc được tin (RLS) -> mở sẵn danh sách thành viên để quản lý.
  const [showMembers, setShowMembers] = useState(!isMember);
  const listRef = useRef<HTMLDivElement>(null);
  const stick = useRef(true); // đang ở cuối danh sách thì tin mới tự cuộn xuống

  const loadMessages = useCallback(async () => {
    try { setMessages(await listMessages(groupId)); setError(''); }
    catch (e) { setError(e instanceof Error ? e.message : 'Không tải được tin nhắn'); setMessages((m) => m || []); }
  }, [groupId]);
  const loadMembers = useCallback(async () => { try { setMembers(await listMembers(groupId)); } catch { /* không có quyền xem */ } }, [groupId]);

  useEffect(() => {
    loadMembers();
    if (!isMember) { setMessages([]); return; }
    loadMessages();
    const off = subscribeMessages(groupId, loadMessages);
    // Dự phòng khi kết nối Realtime chập chờn (và để thấy tin bị xoá): 20 giây hỏi lại một lần khi đang mở.
    const t = setInterval(() => { if (document.visibilityState === 'visible') loadMessages(); }, 20000);
    return () => { off(); clearInterval(t); };
  }, [groupId, isMember, loadMessages, loadMembers]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  useEffect(() => {
    const el = listRef.current;
    if (el && stick.current) el.scrollTop = el.scrollHeight;
  }, [messages]);

  // Đang mở nhóm: tin mới coi như đã đọc (không báo), và ghi mốc đã đọc lên máy chủ mỗi khi có tin.
  useEffect(() => {
    if (!isMember) return;
    setActiveGroup(groupId);
    return () => setActiveGroup(null);
  }, [groupId, isMember]);
  useEffect(() => { if (isMember && messages) markRead(groupId).catch(() => {}); }, [groupId, isMember, messages]);

  // Chọn / dán / kéo thả tệp: kiểm tra loại và dung lượng trước khi cho gửi.
  const pick = (f: File | null | undefined) => {
    if (!f) return;
    const bad = checkFile(f);
    if (bad) { setError(bad); return; }
    setError('');
    setFile(f);
  };
  const clearFile = () => { setFile(null); if (fileRef.current) fileRef.current.value = ''; };
  useEffect(() => {
    if (!file || !isImageName(file.name)) { setPreview(null); return; }
    const u = URL.createObjectURL(file);
    setPreview(u);
    return () => URL.revokeObjectURL(u);
  }, [file]);

  const send = async () => {
    if (!me || (!draft.trim() && !file) || sending) return;
    setSending(true);
    try { setProgress(0); await sendMessage(groupId, draft, me, file, (f) => setProgress(Math.round(f * 100))); setDraft(''); clearFile(); stick.current = true; await loadMessages(); }
    catch (e) { setError(e instanceof Error ? e.message : 'Không gửi được'); }
    finally { setSending(false); }
  };

  const remove = async (m: Message) => {
    if (!confirm('Xoá tin nhắn này?')) return;
    try { await deleteMessage(m); await loadMessages(); } catch (e) { setError(e instanceof Error ? e.message : 'Không xoá được'); }
  };

  return createPortal(
    <div className="fixed inset-0 z-[400] flex items-center justify-center p-0 sm:p-6" role="dialog" aria-modal="true" aria-label={`Nhóm thảo luận ${title}`}>
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose} />
      <div className="relative w-full max-w-[1000px] h-full sm:max-h-[90vh] flex flex-col bg-[#f3f6fa] sm:rounded-xl shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between gap-3 px-4 sm:px-5 py-3.5 bg-gradient-to-br from-[#062f63] to-[#1566b8] text-white shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <MessagesSquare size={20} className="shrink-0" />
            <div className="min-w-0">
              <p className="font-bold text-[16px] leading-tight truncate">{title}</p>
              <p className="text-[12px] text-white/75">Nhóm thảo luận · {members.length || '…'} thành viên · chỉ thành viên xem được</p>
            </div>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <button onClick={() => setShowMembers((v) => !v)} className={cn('flex items-center gap-1.5 h-9 px-3 rounded-md text-[13px] font-semibold', showMembers ? 'bg-white/20' : 'hover:bg-white/10')} aria-pressed={showMembers}>
              <Users size={16} /><span className="hidden sm:inline">Thành viên</span>
            </button>
            <button onClick={onClose} className="w-9 h-9 flex items-center justify-center rounded-md hover:bg-white/10" aria-label="Đóng"><X size={20} /></button>
          </div>
        </div>

        <div className="flex-1 min-h-0 flex">
          {/* Tin nhắn */}
          <div className={cn('flex-1 min-w-0 flex flex-col', showMembers && 'hidden md:flex')}>
            <div ref={listRef} onScroll={(e) => { const el = e.currentTarget; stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80; }}
              className="flex-1 overflow-y-auto px-3 sm:px-5 py-4 space-y-1">
              {!isMember ? (
                <div className="h-full flex flex-col items-center justify-center text-center text-ink-500 gap-2 px-6">
                  <Users size={36} className="text-ink-300" />
                  <p className="text-[14px]">Bạn chưa là thành viên nên không xem được nội dung nhóm. Thêm chính mình vào danh sách thành viên nếu cần tham gia.</p>
                </div>
              ) : messages === null ? (
                <div className="h-full flex items-center justify-center text-ink-400"><Loader2 className="animate-spin" /></div>
              ) : messages.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center text-ink-400 gap-2">
                  <MessagesSquare size={36} className="text-ink-300" />
                  <p className="text-[14px]">Chưa có tin nhắn. Hãy gửi nội dung đầu tiên.</p>
                </div>
              ) : messages.map((m, i) => {
                const mine = m.sender_id === me?.uid;
                const prev = messages[i - 1];
                const newDay = !prev || new Date(prev.created_at).toDateString() !== new Date(m.created_at).toDateString();
                // Tin liền nhau của cùng người trong 5 phút thì gộp, không lặp tên
                const grouped = !newDay && prev && prev.sender_id === m.sender_id && new Date(m.created_at).getTime() - new Date(prev.created_at).getTime() < 5 * 60000;
                const who = m.sender_name || displayUsername(m.sender_email);
                return (
                  <React.Fragment key={m.id}>
                    {newDay && <div className="flex justify-center py-2"><span className="px-3 py-0.5 rounded-full bg-ink-200/70 text-[11.5px] font-semibold text-ink-600">{dayLabel(m.created_at)}</span></div>}
                    <div className={cn('group flex gap-2.5', mine && 'flex-row-reverse', !grouped && 'pt-2')}>
                      <div className={cn('w-8 h-8 shrink-0 rounded-full flex items-center justify-center text-[12px] font-bold', grouped && 'invisible', mine ? 'bg-brand-600 text-white' : 'bg-accent-100 text-accent-800')}>{initials(who)}</div>
                      <div className={cn('max-w-[78%] min-w-0 flex flex-col', mine && 'items-end')}>
                        {!grouped && (
                          <p className={cn('text-[12px] mb-0.5 flex items-baseline gap-1.5', mine && 'flex-row-reverse')}>
                            <b className="text-ink-800">{mine ? 'Bạn' : who}</b>
                            <span className="text-ink-400">{fmtTime(m.created_at)}</span>
                          </p>
                        )}
                        <div className={cn('flex items-center gap-1', mine && 'flex-row-reverse')}>
                          <div className={cn('flex flex-col gap-1 min-w-0', mine && 'items-end')}>
                            {m.file_path && <Attachment m={m} mine={mine} />}
                            {m.body && <p title={fmtTime(m.created_at)} className={cn('px-3 py-2 rounded-2xl text-[14px] leading-relaxed whitespace-pre-wrap break-words',
                              mine ? 'bg-brand-600 text-white rounded-tr-md' : 'bg-white border border-ink-200 text-ink-900 rounded-tl-md')}>{m.body}</p>}
                          </div>
                          {(mine || isAdmin) && (
                            <button onClick={() => remove(m)} className="opacity-0 group-hover:opacity-100 focus:opacity-100 p-1.5 rounded text-ink-400 hover:text-red-600 hover:bg-white" aria-label="Xoá tin nhắn"><Trash2 size={14} /></button>
                          )}
                        </div>
                      </div>
                    </div>
                  </React.Fragment>
                );
              })}
            </div>

            {isMember && error && <p className="px-4 py-2 text-[13px] text-red-700 bg-red-50 border-t border-red-100">{error}</p>}
            {isMember && file && (
              <div className="shrink-0 flex items-center gap-3 px-3 pt-3 bg-white border-t border-ink-200">
                {preview ? <img src={preview} alt="" className="w-14 h-14 rounded-lg object-cover border border-ink-200" /> : <FileText size={28} className="text-brand-600" />}
                <div className="min-w-0 flex-1">
                  <p className="text-[13px] font-semibold text-ink-800 truncate">{file.name}</p>
                  <p className="text-[11.5px] text-ink-400">{fmtSize(file.size)} · {sending ? `đang tải lên OneDrive ${progress}%` : 'sẽ gửi kèm tin nhắn, lưu trên OneDrive'}</p>
                  {sending && <div className="mt-1 h-1.5 rounded-full bg-ink-100 overflow-hidden"><div className="h-full bg-brand-600 transition-[width]" style={{ width: `${progress}%` }} /></div>}
                </div>
                <button type="button" onClick={clearFile} className="p-2 rounded-lg text-ink-400 hover:text-red-600 hover:bg-red-50" aria-label="Bỏ tệp"><X size={16} /></button>
              </div>
            )}
            {isMember && <form onSubmit={(e) => { e.preventDefault(); send(); }}
              onDragOver={(e) => { e.preventDefault(); setDragOver(true); }} onDragLeave={() => setDragOver(false)}
              onDrop={(e) => { e.preventDefault(); setDragOver(false); pick(e.dataTransfer.files?.[0]); }}
              className={cn('shrink-0 flex items-end gap-2 p-3 bg-white', !file && 'border-t border-ink-200', dragOver && 'bg-brand-50 ring-2 ring-inset ring-brand-400')}>
              <input ref={fileRef} type="file" accept={FILE_ACCEPT} className="hidden" onChange={(e) => pick(e.target.files?.[0])} />
              <button type="button" onClick={() => fileRef.current?.click()} disabled={sending} title="Gửi ảnh / tệp (tối đa 100 MB, lưu trên OneDrive). Có thể dán ảnh (Ctrl+V) hoặc kéo thả tệp vào đây."
                className="h-[42px] w-[42px] shrink-0 rounded-xl border border-ink-200 text-ink-500 hover:text-brand-700 hover:border-brand-400 flex items-center justify-center" aria-label="Đính kèm ảnh hoặc tệp">
                <Paperclip size={18} />
              </button>
              <textarea value={draft} onChange={(e) => setDraft(e.target.value.slice(0, MAX_MESSAGE))} rows={1} placeholder="Nhập nội dung…" title="Enter để gửi, Shift+Enter để xuống dòng"
                onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send(); } }}
                onPaste={(e) => {
                  // Dán ảnh chụp màn hình: trình duyệt đặt tên chung "image.png" -> đổi tên cho dễ nhận.
                  const f: File | undefined = e.clipboardData.files[0];
                  if (!f) return;
                  e.preventDefault();
                  pick(f.name && f.name !== 'image.png' ? f : new File([f], 'anh-dan-' + Date.now() + '.png', { type: f.type }));
                }}
                className="flex-1 min-h-[42px] max-h-40 resize-y px-3.5 py-2.5 rounded-xl border border-ink-200 bg-white text-[14px] outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/15" />
              <button type="submit" disabled={(!draft.trim() && !file) || sending || !me} className="h-[42px] px-4 rounded-xl bg-brand-600 text-white font-semibold text-[14px] flex items-center gap-1.5 disabled:opacity-50 hover:bg-brand-700">
                {sending ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />}<span className="hidden sm:inline">Gửi</span>
              </button>
            </form>}
          </div>

          {/* Thành viên */}
          {showMembers && (
            <MembersPane groupId={groupId} title={title} members={members} isAdmin={isAdmin} meEmail={me?.email || ''} onChanged={loadMembers} onDeleted={onClose} />
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}

function MembersPane({ groupId, title, members, isAdmin, meEmail, onChanged, onDeleted }: {
  groupId: string; title: string; members: Member[]; isAdmin: boolean; meEmail: string; onChanged: () => void; onDeleted: () => void;
}) {
  const [q, setQ] = useState('');
  const [dir, setDir] = useState<DirectoryUser[]>([]);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  useEffect(() => { if (isAdmin) userDirectory().then(setDir); }, [isAdmin]);

  const have = new Set(members.map((m) => m.email));
  const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/gi, 'd').toLowerCase();
  const suggestions = q.trim().length < 1 ? [] : dir
    .filter((u) => !have.has(u.email.toLowerCase()) && fold(`${u.email} ${u.full_name || ''} ${u.title || ''}`).includes(fold(q.trim())))
    .slice(0, 8);

  const add = async (email: string, name: string | null) => {
    setBusy(true); setMsg('');
    try { await addMember(groupId, email, name, meEmail); setQ(''); onChanged(); }
    catch (e) { setMsg(e instanceof Error && /duplicate/i.test(e.message) ? 'Người này đã ở trong nhóm.' : e instanceof Error ? e.message : 'Không thêm được'); }
    finally { setBusy(false); }
  };
  const addTyped = () => {
    const u = q.trim().toLowerCase();
    if (!u) return;
    const email = u.includes('@') ? u : usernameToEmail(u);
    const known = dir.find((d) => d.email.toLowerCase() === email);
    if (dir.length && !known) { setMsg(`Không có tài khoản "${displayUsername(email)}".`); return; }
    add(email, known?.full_name || null);
  };
  const remove = async (m: Member) => {
    if (!confirm(`Xoá ${nameOf(m)} khỏi nhóm?`)) return;
    setBusy(true); setMsg('');
    try { await removeMember(groupId, m.email); onChanged(); } catch (e) { setMsg(e instanceof Error ? e.message : 'Không xoá được'); }
    finally { setBusy(false); }
  };

  return (
    <aside className="w-full md:w-[320px] shrink-0 border-l border-ink-200 bg-white flex flex-col min-h-0">
      <div className="px-4 py-3 border-b border-ink-100">
        <p className="font-bold text-[14px] text-ink-800">Thành viên ({members.length})</p>
        {isAdmin && (
          <div className="relative mt-2">
            <div className="flex gap-2">
              <input value={q} onChange={(e) => { setQ(e.target.value); setMsg(''); }} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); suggestions[0] ? add(suggestions[0].email, suggestions[0].full_name) : addTyped(); } }}
                placeholder="Tên đăng nhập hoặc họ tên" className="flex-1 min-w-0 h-9 px-3 rounded-lg border border-ink-200 text-[13px] outline-none focus:border-brand-500" />
              <button onClick={addTyped} disabled={busy || !q.trim()} className="h-9 px-3 rounded-lg bg-brand-600 text-white text-[13px] font-semibold flex items-center gap-1 disabled:opacity-50"><UserPlus size={14} />Thêm</button>
            </div>
            {suggestions.length > 0 && (
              <ul className="absolute z-10 left-0 right-0 mt-1 max-h-64 overflow-y-auto rounded-lg border border-ink-200 bg-white shadow-lg">
                {suggestions.map((u) => (
                  <li key={u.email}>
                    <button onClick={() => add(u.email, u.full_name)} className="w-full text-left px-3 py-2 hover:bg-ink-50">
                      <span className="block text-[13px] font-semibold text-ink-800">{u.full_name || displayUsername(u.email)}</span>
                      <span className="block text-[11.5px] text-ink-400">{displayUsername(u.email)}{u.title ? ` · ${u.title}` : ''}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
        {msg && <p className="mt-2 text-[12px] text-red-700">{msg}</p>}
      </div>
      <ul className="flex-1 overflow-y-auto divide-y divide-ink-100">
        {members.map((m) => (
          <li key={m.email} className="flex items-center gap-2.5 px-4 py-2.5">
            <div className="w-8 h-8 rounded-full bg-accent-100 text-accent-800 flex items-center justify-center text-[12px] font-bold shrink-0">{initials(nameOf(m))}</div>
            <div className="min-w-0 flex-1">
              <p className="text-[13px] font-semibold text-ink-800 truncate">{nameOf(m)}{m.email === meEmail && <span className="font-normal text-ink-400"> (bạn)</span>}</p>
              <p className="text-[11.5px] text-ink-400 truncate">{displayUsername(m.email)}</p>
            </div>
            {isAdmin && (
              <button onClick={() => remove(m)} disabled={busy} className="p-2 rounded-lg text-ink-400 hover:text-red-600 hover:bg-red-50" aria-label={`Xoá ${nameOf(m)} khỏi nhóm`}><Trash2 size={15} /></button>
            )}
          </li>
        ))}
      </ul>
      {isAdmin && <GroupAdmin groupId={groupId} title={title} onDeleted={onDeleted} />}
    </aside>
  );
}

function GroupAdmin({ groupId, title, onDeleted }: { groupId: string; title: string; onDeleted: () => void }) {
  const rename = async () => {
    const name = prompt('Tên nhóm', title)?.trim();
    if (!name || name === title) return;
    try { await renameGroup(groupId, name); } catch (e) { alert(e instanceof Error ? e.message : 'Không đổi được tên'); }
  };
  const remove = async () => {
    if (!confirm(`Xoá hẳn nhóm "${title}" cùng toàn bộ tin nhắn và danh sách thành viên? Không khôi phục được.`)) return;
    try { await deleteGroup(groupId); onDeleted(); } catch (e) { alert(e instanceof Error ? e.message : 'Không xoá được nhóm'); }
  };
  return (
    <div className="shrink-0 flex gap-2 p-3 border-t border-ink-100">
      <button onClick={rename} className="flex-1 h-9 rounded-lg border border-ink-200 text-[12.5px] font-semibold text-ink-600 hover:bg-ink-50 flex items-center justify-center gap-1"><Pencil size={13} />Đổi tên</button>
      <button onClick={remove} className="flex-1 h-9 rounded-lg border border-red-200 text-[12.5px] font-semibold text-red-700 hover:bg-red-50 flex items-center justify-center gap-1"><Trash2 size={13} />Xoá nhóm</button>
    </div>
  );
}
