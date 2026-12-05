// Báo tin nhắn nhóm mới cho THÀNH VIÊN (chỉ nhóm mình đang ở trong — RLS lọc phía Supabase):
//  - nút nổi góc phải dưới "N tin nhắn nhóm mới" ở mọi trang, bấm xem danh sách và mở thẳng nhóm;
//  - số chưa đọc trên tiêu đề tab trình duyệt;
//  - thông báo của hệ điều hành khi có tin mới (người dùng bật trong danh sách).
import { useEffect, useRef, useState } from 'react';
import { Bell, BellOff, MessagesSquare, X } from 'lucide-react';
import { cn } from '../../lib/utils';
import { activeGroupId, useDiscussionSlots, useDiscussionUnread, type Unread } from '../../lib/discussion';
import { DiscussionPanel } from './DiscussionPanel';

const canNotify = () => typeof window !== 'undefined' && 'Notification' in window;
const ago = (iso: string | null) => {
  if (!iso) return '';
  const m = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (m < 1) return 'vừa xong';
  if (m < 60) return `${m} phút trước`;
  if (m < 24 * 60) return `${Math.floor(m / 60)} giờ trước`;
  return new Date(iso).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' });
};
const preview = (u: Unread) => (u.lastBody ? u.lastBody : u.lastFile ? `📎 ${u.lastFile}` : '');

export function DiscussionInbox() {
  const { list, total, ready } = useDiscussionUnread();
  const { isAdmin } = useDiscussionSlots();
  const [open, setOpen] = useState(false);
  const [chat, setChat] = useState<Unread | null>(null);
  const [perm, setPerm] = useState<NotificationPermission | 'unsupported'>(canNotify() ? Notification.permission : 'unsupported');
  const prev = useRef<Map<string, number> | null>(null);
  const baseTitle = useRef(document.title.replace(/^\(\d+\)\s*/, ''));

  // Số chưa đọc trên tiêu đề tab
  useEffect(() => {
    document.title = total > 0 ? `(${total}) ${baseTitle.current}` : baseTitle.current;
  }, [total]);

  // Thông báo hệ điều hành khi số chưa đọc của một nhóm tăng (bỏ qua lần tải đầu và nhóm đang mở)
  useEffect(() => {
    if (!ready) return;
    const now = new Map(list.map((u) => [u.groupId, u.unread]));
    if (prev.current && perm === 'granted') {
      for (const u of list) {
        if (u.unread > (prev.current.get(u.groupId) || 0) && u.groupId !== activeGroupId) {
          try {
            const n = new Notification(`${u.lastSender || 'Tin nhắn mới'} · ${u.name}`, { body: preview(u) || 'Có tin nhắn mới', tag: `discussion-${u.groupId}`, icon: '/favicon.ico' });
            n.onclick = () => { window.focus(); setChat(u); n.close(); };
          } catch { /* trình duyệt chặn */ }
        }
      }
    }
    prev.current = now;
  }, [list, ready, perm]);

  const askPermission = async () => {
    if (!canNotify()) return;
    setPerm(await Notification.requestPermission());
  };

  if (!ready || !list.length) return null; // chưa là thành viên nhóm nào -> không hiện gì
  return (
    <>
      <div className="fixed right-4 bottom-4 z-[300] flex flex-col items-end gap-2 print:hidden">
        {open && (
          <div className="w-[min(360px,calc(100vw-2rem))] max-h-[60vh] flex flex-col rounded-xl border border-ink-200 bg-white shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-4 py-3 border-b border-ink-100">
              <p className="font-bold text-[14px] text-ink-800">Nhóm thảo luận của bạn</p>
              <button onClick={() => setOpen(false)} className="p-1 rounded hover:bg-ink-100" aria-label="Đóng"><X size={16} /></button>
            </div>
            <ul className="flex-1 overflow-y-auto divide-y divide-ink-100">
              {list.map((u) => (
                <li key={u.groupId}>
                  <button onClick={() => { setChat(u); setOpen(false); }} className="w-full text-left px-4 py-3 hover:bg-ink-50 flex gap-3">
                    <MessagesSquare size={18} className={cn('shrink-0 mt-0.5', u.unread ? 'text-brand-600' : 'text-ink-300')} />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center justify-between gap-2">
                        <span className={cn('text-[13.5px] truncate', u.unread ? 'font-bold text-ink-900' : 'font-semibold text-ink-700')}>{u.name}</span>
                        <span className="shrink-0 text-[11px] text-ink-400">{ago(u.lastAt)}</span>
                      </span>
                      <span className="flex items-center justify-between gap-2 mt-0.5">
                        <span className="text-[12.5px] text-ink-500 truncate">{u.lastAt ? `${u.lastSender || ''}: ${preview(u)}` : 'Chưa có tin nhắn'}</span>
                        {u.unread > 0 && <span className="shrink-0 min-w-5 h-5 px-1.5 rounded-full bg-red-600 text-white text-[11px] font-bold flex items-center justify-center">{u.unread}</span>}
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
            {perm !== 'unsupported' && perm !== 'granted' && (
              <button onClick={askPermission} disabled={perm === 'denied'}
                className="shrink-0 flex items-center justify-center gap-1.5 px-4 py-2.5 border-t border-ink-100 text-[12.5px] font-semibold text-brand-700 hover:bg-brand-50 disabled:text-ink-400 disabled:hover:bg-transparent">
                {perm === 'denied' ? <><BellOff size={14} />Trình duyệt đang chặn thông báo (mở lại trong cài đặt trang)</> : <><Bell size={14} />Bật thông báo trên máy khi có tin mới</>}
              </button>
            )}
          </div>
        )}
        <button onClick={() => setOpen((v) => !v)} aria-expanded={open}
          className={cn('flex items-center gap-2 h-12 pl-4 pr-5 rounded-full shadow-lg font-semibold text-[14px] transition-colors',
            total ? 'bg-brand-600 text-white hover:bg-brand-700' : 'bg-white text-ink-700 border border-ink-200 hover:bg-ink-50')}>
          <span className="relative">
            <MessagesSquare size={20} />
            {total > 0 && <span className="absolute -top-2 -right-2.5 min-w-5 h-5 px-1 rounded-full bg-red-600 text-white text-[11px] font-bold flex items-center justify-center ring-2 ring-white">{total > 99 ? '99+' : total}</span>}
          </span>
          <span className="hidden sm:inline">{total ? `${total} tin nhắn nhóm mới` : 'Nhóm thảo luận'}</span>
        </button>
      </div>
      {chat && <DiscussionPanel groupId={chat.groupId} title={chat.name} isAdmin={isAdmin} isMember onClose={() => setChat(null)} />}
    </>
  );
}
