import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  MessagesSquare,
  Inbox,
  BarChart3,
  Send,
  ShieldCheck,
  Trash2,
  Plus,
  X,
  Lock,
  CheckCircle2,
  Clock,
  CornerDownRight,
  Circle,
  ImagePlus,
  Paperclip,
  Loader2,
  Film,
  Pencil,
  FileText,
  FileSpreadsheet,
  Download,
  Eye,
  ChevronDown,
  ChevronLeft,
} from 'lucide-react';
import {
  db,
  collection,
  addDoc,
  onSnapshot,
  query,
  orderBy,
  limit,
  serverTimestamp,
  doc,
  updateDoc,
  deleteDoc,
  Timestamp,
} from '../lib/fireshim';
import { supabase } from '../lib/supabase';
import { cn } from '../lib/utils';
import { FEEDBACK_FILE_TTL_DAYS, FORUM_MEDIA_TTL_DAYS } from '../constants';
import { SurveyBoard } from './SurveyBoard';
import type { FeedbackNew } from '../hooks/useForumNotifications';

interface ForumNotif {
  forumUnread: number;
  feedbackCount: number;
  surveyCount: number;
  total: number;
  markForumSeen: () => void;
  markFeedbackSeen: () => void;
  markSurveySeen: () => void;
  feedbackNew: Map<string, FeedbackNew>;
  feedbackLast: Map<string, number>;
  markThreadRead: (id: string) => void;
}
interface ForumChatProps {
  user: any;
  isAdmin: boolean;
  logActivity?: (action: string, details: string) => void;
  notif: ForumNotif;
}

type FeedbackStatus = 'open' | 'answered' | 'closed';
const STATUS_META: Record<FeedbackStatus, { label: string; cls: string; icon: React.ReactNode }> = {
  open: { label: 'Chờ xử lý', cls: 'bg-accent-100 text-accent-800', icon: <Clock size={12} /> },
  answered: { label: 'Đã phản hồi', cls: 'bg-brand-50 text-brand-700', icon: <CheckCircle2 size={12} /> },
  closed: { label: 'Đã đóng', cls: 'bg-ink-100 text-ink-500', icon: <Circle size={12} /> },
};
const FEEDBACK_CATEGORIES = ['Kỹ thuật', 'Vận hành', 'An toàn', 'Hành chính', 'Khác'];

function tsToDate(v: any): Date | null {
  if (!v) return null;
  if (v instanceof Timestamp) return v.toDate();
  if (typeof v?.toDate === 'function') return v.toDate();
  return null;
}
function fmtTime(v: any): string {
  const d = tsToDate(v);
  if (!d) return '';
  const now = new Date();
  const sameDay = d.toDateString() === now.toDateString();
  return sameDay
    ? d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })
    : d.toLocaleString('vi-VN', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
}
function initials(nameOrEmail: string): string {
  const s = (nameOrEmail || '?').trim();
  return s[0]?.toUpperCase() || '?';
}

// Badge nhỏ hiển thị số lượng "mới / cần chú ý" trên mỗi sub-tab
function TabBadge({ count }: { count: number }) {
  if (count <= 0) return null;
  return (
    <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-accent-500 text-ink-900 text-[11px] font-semibold flex items-center justify-center">
      {count > 99 ? '99+' : count}
    </span>
  );
}

export function ForumChat({ user, isAdmin, logActivity, notif }: ForumChatProps) {
  const [tab, setTab] = useState<'forum' | 'feedback' | 'survey'>('forum');
  const { forumUnread, feedbackCount, surveyCount, markForumSeen, markSurveySeen } = notif;

  // Khi đang xem tab Thông báo → coi như đã đọc hết (badge tin nhắn về 0).
  useEffect(() => {
    if (tab === 'forum' && forumUnread > 0) markForumSeen();
  }, [tab, forumUnread, markForumSeen]);

  // Tab Góp ý: không tắt cả loạt khi mở tab — mở góp ý nào thì góp ý đó mới tính là đã đọc (xem Feedback).

  // Tab Khảo sát: mở ra xem là tắt badge. Khảo sát chưa trả lời vẫn nằm trong
  // danh sách để trả lời sau, chỉ không còn đếm trên badge nữa.
  useEffect(() => {
    if (tab === 'survey' && surveyCount > 0) markSurveySeen();
  }, [tab, surveyCount, markSurveySeen]);

  return (
    <div className="flex-1 flex flex-col min-h-0 bg-fog-white">
      {/* Sub-tabs */}
      <div className="shrink-0 px-4 sm:px-4 sm:px-6 lg:px-8 pt-5 pb-4 flex items-center gap-3 flex-wrap">
        <div className="flex bg-ink-100 p-1 rounded-lg border border-ink-200">
          <button
            onClick={() => setTab('forum')}
            className={cn(
              'flex items-center gap-1.5 sm:gap-2 px-3 sm:px-5 py-2.5 rounded-md text-body-sm font-semibold whitespace-nowrap transition-all',
              tab === 'forum' ? 'bg-white text-brand-700 shadow-sm' : 'text-ink-500 hover:text-ink-800'
            )}
          >
            <MessagesSquare size={16} /> Thông báo <TabBadge count={forumUnread} />
          </button>
          <button
            onClick={() => setTab('feedback')}
            className={cn(
              'flex items-center gap-1.5 sm:gap-2 px-3 sm:px-5 py-2.5 rounded-md text-body-sm font-semibold whitespace-nowrap transition-all',
              tab === 'feedback' ? 'bg-white text-brand-700 shadow-sm' : 'text-ink-500 hover:text-ink-800'
            )}
          >
            <Inbox size={16} /> Góp ý <TabBadge count={feedbackCount} />
          </button>
          <button
            onClick={() => setTab('survey')}
            className={cn(
              'flex items-center gap-1.5 sm:gap-2 px-3 sm:px-5 py-2.5 rounded-md text-body-sm font-semibold whitespace-nowrap transition-all',
              tab === 'survey' ? 'bg-white text-brand-700 shadow-sm' : 'text-ink-500 hover:text-ink-800'
            )}
          >
            <BarChart3 size={16} /> Khảo sát <TabBadge count={surveyCount} />
          </button>
        </div>
        <span className="inline-flex items-center gap-1.5 text-caption text-ink-400">
          <Lock size={13} /> Bảo mật · chỉ người đã đăng nhập
        </span>
      </div>

      <div className="flex-1 min-h-0">
        {tab === 'forum' ? (
          <Forum user={user} isAdmin={isAdmin} />
        ) : tab === 'feedback' ? (
          <Feedback user={user} isAdmin={isAdmin} logActivity={logActivity} notif={notif} />
        ) : (
          <SurveyBoard user={user} isAdmin={isAdmin} logActivity={logActivity} />
        )}
      </div>
    </div>
  );
}

/* ============================ DIỄN ĐÀN ============================ */
const FORUM_BUCKET = 'forum-media';
const MAX_MEDIA_BYTES = 50 * 1024 * 1024; // 50MB
const MAX_VIDEO_SECONDS = 60;             // video ngắn ≤ 60s

// Tài liệu được phép đính kèm: Word, Excel, PDF.
const DOC_EXTS = ['pdf', 'doc', 'docx', 'xls', 'xlsx'];
const DOC_ACCEPT =
  '.pdf,.doc,.docx,.xls,.xlsx,application/pdf,application/msword,' +
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document,' +
  'application/vnd.ms-excel,' +
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

function fileExt(name: string): string {
  return (name.split('.').pop() || '').toLowerCase();
}
// Tệp quá hạn đã bị dọn khỏi Storage — không cần gọi mạng, cứ tính theo tuổi
// tin nhắn rồi báo cho người dùng biết.
function isMediaExpired(createdAt: any, days = FORUM_MEDIA_TTL_DAYS): boolean {
  const d = tsToDate(createdAt);
  if (!d) return false;
  return Date.now() - d.getTime() > days * 24 * 60 * 60 * 1000;
}
function fmtSize(bytes?: number | null): string {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(0) + ' KB';
  return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
}
// Biểu tượng + màu theo loại tài liệu, để nhận ra nhanh trong luồng tin nhắn.
function docStyle(name: string) {
  const e = fileExt(name);
  if (e === 'pdf') return { Icon: FileText, cls: 'bg-danger/10 text-danger', label: 'PDF' };
  if (e === 'xls' || e === 'xlsx') return { Icon: FileSpreadsheet, cls: 'bg-success/10 text-success', label: 'Excel' };
  return { Icon: FileText, cls: 'bg-brand-100 text-brand-700', label: 'Word' };
}

// Kiểm tra thời lượng video ở client (tải metadata).
function getVideoDuration(file: File): Promise<number> {
  return new Promise((resolve) => {
    try {
      const v = document.createElement('video');
      v.preload = 'metadata';
      v.onloadedmetadata = () => { URL.revokeObjectURL(v.src); resolve(v.duration || 0); };
      v.onerror = () => resolve(0);
      v.src = URL.createObjectURL(file);
    } catch { resolve(0); }
  });
}

// Tải tài liệu về với đúng tên gốc (có dấu tiếng Việt). Lỗi tải blob thì mở link trực tiếp.
async function downloadDoc(url: string, name: string) {
  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error(String(res.status));
    const blobUrl = URL.createObjectURL(await res.blob());
    const a = document.createElement('a');
    a.href = blobUrl;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(blobUrl), 30_000);
  } catch {
    window.open(url, '_blank', 'noopener');
  }
}

// Hiển thị ảnh/video đính kèm. Bucket riêng tư nên phải tạo link có chữ ký
// (hết hạn) mỗi lần xem — chỉ tài khoản đã đăng nhập mới tạo được.
function ForumMedia({
  path,
  type,
  name,
  size,
}: {
  path: string;
  type: string;
  name?: string | null;
  size?: number | null;
}) {
  const [url, setUrl] = useState<string | null>(null);
  const [err, setErr] = useState(false);
  useEffect(() => {
    let alive = true;
    // Tài liệu: KHÔNG dùng tuỳ chọn download của Supabase — nó trả tên tệp dạng mã hoá %E1%BA…
    // khi tên có dấu tiếng Việt. Tải qua blob rồi đặt đúng tên gốc (xem downloadDoc).
    supabase.storage.from(FORUM_BUCKET).createSignedUrl(path, 3600).then(({ data, error }) => {
      if (!alive) return;
      if (error || !data?.signedUrl) { setErr(true); return; }
      setUrl(data.signedUrl);
    });
    return () => { alive = false; };
  }, [path, type, name]);

  if (err) return <div className="text-[12px] text-danger italic px-1 py-2">Không tải được tệp đính kèm</div>;
  if (!url) return <div className="flex items-center gap-2 text-ink-400 text-[12px] px-1 py-3"><Loader2 size={14} className="animate-spin" /> Đang tải…</div>;
  if (type === 'video') {
    return <video src={url} controls className="rounded-lg max-w-full max-h-80 border border-ink-200 bg-black" />;
  }
  if (type === 'file') {
    const { Icon, cls, label } = docStyle(name || '');
    return (
      <a
        href={url}
        target="_blank"
        rel="noopener noreferrer"
        onClick={(e) => { e.preventDefault(); downloadDoc(url, name || 'tai-lieu'); }}
        className="flex items-center gap-3 px-3.5 py-3 rounded-lg bg-white border border-ink-200 hover:border-brand-400 hover:bg-brand-50/40 transition-colors min-w-0 sm:min-w-[240px] max-w-full sm:max-w-[320px] group/doc"
      >
        <span className={cn('w-10 h-10 rounded-lg shrink-0 flex items-center justify-center', cls)}>
          <Icon size={19} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-body-sm font-medium text-ink-800 truncate">{name || 'Tài liệu'}</span>
          <span className="block text-caption text-ink-400">
            {label}{size ? ` · ${fmtSize(size)}` : ''}
          </span>
        </span>
        <Download size={16} className="shrink-0 text-ink-300 group-hover/doc:text-brand-600 transition-colors" />
      </a>
    );
  }
  return <img src={url} alt="đính kèm" className="rounded-lg max-w-full max-h-80 object-contain border border-ink-200 bg-ink-50" />;
}

function Forum({ user, isAdmin }: { user: any; isAdmin: boolean }) {
  const [messages, setMessages] = useState<any[]>([]);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [mediaErr, setMediaErr] = useState('');
  // Ai đã xem tin nhắn nào
  const [reads, setReads] = useState<any[]>([]);
  const [openReadsFor, setOpenReadsFor] = useState<string | null>(null);
  const markedRef = useRef<Set<string>>(new Set());
  const fileInputRef = useRef<HTMLInputElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const q = query(collection(db, 'forum_messages'), orderBy('createdAt', 'desc'), limit(100));
    return onSnapshot(
      q,
      (snap) => {
        const rows = snap.docs.map((d) => ({ id: d.id, ...d.data() })).reverse();
        setMessages(rows);
      },
      (err) => console.error('Forum listen error:', err)
    );
  }, []);

  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages]);

  // Theo dõi dấu "đã xem" của mọi người (realtime).
  useEffect(() => {
    const q = query(collection(db, 'forum_message_reads'), orderBy('readAt', 'desc'), limit(1000));
    return onSnapshot(
      q,
      (snap) => setReads(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
      // Chưa chạy supabase/sql/forum-reads.sql thì lặng lẽ bỏ qua, phần còn lại vẫn chạy.
      () => {}
    );
  }, []);

  // Đang mở tab Thông báo nghĩa là đã đọc: đánh dấu các tin của NGƯỜI KHÁC.
  useEffect(() => {
    if (messages.length === 0) return;
    const rows = messages
      .filter((m) => m.userId !== user.uid && !markedRef.current.has(m.id))
      .map((m) => ({
        message_id: m.id,
        userId: user.uid,
        userName: user.displayName || user.email?.split('@')[0] || 'Ẩn danh',
      }));
    if (rows.length === 0) return;
    rows.forEach((r) => markedRef.current.add(r.message_id));
    // ignoreDuplicates: mở lại tab nhiều lần không tạo bản ghi trùng.
    supabase
      .from('forum_message_reads')
      .upsert(rows, { onConflict: 'message_id,userId', ignoreDuplicates: true })
      .then(({ error }) => {
        if (error) console.warn('Không ghi được dấu đã xem:', error.message);
      });
  }, [messages, user]);

  // Gom danh sách người đã xem theo từng tin nhắn.
  const readsByMessage = useMemo(() => {
    const map = new Map<string, { userId: string; userName: string; readAt: any }[]>();
    reads.forEach((r) => {
      const arr = map.get(r.message_id) || [];
      arr.push({ userId: r.userId, userName: r.userName, readAt: r.readAt });
      map.set(r.message_id, arr);
    });
    return map;
  }, [reads]);

  // Chọn tệp: chỉ ảnh/video, ≤50MB, video ≤60s.
  const onPickFile = useCallback(async (f: File | null) => {
    setMediaErr('');
    if (!f) { setFile(null); return; }
    const isImage = f.type.startsWith('image/');
    const isVideo = f.type.startsWith('video/');
    // Nhận diện tài liệu theo ĐUÔI TỆP, vì Windows/trình duyệt đôi khi báo
    // MIME rỗng hoặc sai với .doc/.xls.
    const isDoc = DOC_EXTS.includes(fileExt(f.name));
    if (!isImage && !isVideo && !isDoc) {
      setMediaErr('Chỉ hỗ trợ ảnh, video, Word, Excel hoặc PDF.');
      return;
    }
    if (f.size > MAX_MEDIA_BYTES) { setMediaErr('Tệp quá lớn (tối đa 50MB).'); return; }
    if (isVideo) {
      const dur = await getVideoDuration(f);
      if (dur > MAX_VIDEO_SECONDS + 0.5) { setMediaErr(`Video quá dài (tối đa ${MAX_VIDEO_SECONDS}s).`); return; }
    }
    setFile(f);
  }, []);

  const send = useCallback(async () => {
    const body = text.trim();
    if ((!body && !file) || sending || uploading) return;
    setSending(true);
    // Giữ ngoài khối try để nhánh catch dọn được tệp đã tải lên.
    let mediaPathForCleanup: string | null = null;
    try {
      let mediaPath: string | null = null;
      let mediaType: string | null = null;
      // 1) Tải tệp lên Storage (bucket riêng tư) nếu có.
      if (file) {
        setUploading(true);
        const ext = (file.name.split('.').pop() || 'bin').toLowerCase().slice(0, 8);
        const path = `${user.uid}/${Date.now()}_${Math.random().toString(36).slice(2, 8)}.${ext}`;
        const { error: upErr } = await supabase.storage.from(FORUM_BUCKET).upload(path, file, {
          contentType: file.type, upsert: false,
        });
        setUploading(false);
        if (upErr) {
          const m = upErr.message || '';
          // Chưa chạy supabase/sql/forum-media.sql thì bucket chưa tồn tại.
          setMediaErr(
            /bucket not found/i.test(m)
              ? 'Chưa bật chức năng đính kèm tệp trên Supabase (chưa chạy SQL). Tin nhắn chưa được gửi.'
              : /row-level security|not authorized/i.test(m)
              ? 'Không có quyền tải tệp lên. Liên hệ quản trị viên.'
              : 'Tải tệp thất bại: ' + (m || 'không rõ')
          );
          setSending(false);
          return;
        }
        mediaPath = path;
        mediaPathForCleanup = path;
        mediaType = file.type.startsWith('video/')
          ? 'video'
          : file.type.startsWith('image/')
          ? 'image'
          : 'file';
      }
      // 2) Ghi tin nhắn (kèm media nếu có).
      const base: any = {
        text: (body || '').slice(0, 4000),
        userId: user.uid,
        userName: user.displayName || user.email?.split('@')[0] || 'Ẩn danh',
        userEmail: user.email || '',
        createdAt: serverTimestamp(),
      };
      if (mediaPath) {
        base.mediaPath = mediaPath;
        base.mediaType = mediaType;
        // Tên và dung lượng tệp gốc — cần để hiển thị thẻ tài liệu và tải về.
        base.mediaName = file!.name.slice(0, 200);
        base.mediaSize = file!.size;
      }
      try {
        // Lưu kèm chức vụ tại thời điểm gửi để hiển thị "Tên · Chức vụ" ổn định.
        await addDoc(collection(db, 'forum_messages'), { ...base, userTitle: user.title || null });
      } catch (err: any) {
        // Nếu DB chưa có cột userTitle (chưa chạy migration) thì gửi không kèm.
        if (/userTitle/.test(err?.message || '')) {
          await addDoc(collection(db, 'forum_messages'), base);
        } else {
          throw err;
        }
      }
      setText('');
      setFile(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
    } catch (e: any) {
      console.error('Send message failed:', e);
      const raw = e?.message || '';
      // Chưa chạy supabase/sql/forum-media.sql thì thiếu các cột media.
      if (/media(Path|Type|Name|Size)/i.test(raw)) {
        setMediaErr('Chưa chạy SQL bật đính kèm tệp trên Supabase. Tin nhắn chưa được gửi.');
        // Dọn tệp vừa tải lên để không bỏ rác trong Storage.
        if (mediaPathForCleanup) {
          supabase.storage.from(FORUM_BUCKET).remove([mediaPathForCleanup]).catch(() => {});
        }
      } else {
        setMediaErr('Gửi tin nhắn thất bại.');
      }
    } finally {
      setSending(false);
      setUploading(false);
    }
  }, [text, file, sending, uploading, user]);

  const remove = async (m: any) => {
    try {
      await deleteDoc(doc(db, 'forum_messages', m.id));
      // Xoá luôn tệp trong Storage để không tốn dung lượng thừa.
      if (m.mediaPath) {
        supabase.storage.from(FORUM_BUCKET).remove([m.mediaPath]).catch(() => {});
      }
    } catch (e) {
      console.error('Delete failed:', e);
    }
  };

  return (
    <div className="h-full flex flex-col max-w-4xl mx-auto w-full px-4 sm:px-4 sm:px-6 lg:px-8 pb-4 min-h-0">
      <div ref={scrollRef} className="flex-1 overflow-y-auto custom-scrollbar space-y-3 py-4">
        {messages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center py-16">
            <MessagesSquare size={34} className="text-ink-300 mb-3" strokeWidth={1.5} />
            <p className="text-body text-ink-600 font-medium">Chưa có tin nhắn nào</p>
            <p className="text-body-sm text-ink-400 mt-1">Hãy bắt đầu cuộc trao đổi đầu tiên của phân xưởng.</p>
          </div>
        ) : (
          messages.map((m) => {
            const mine = m.userId === user.uid;
            return (
              <div key={m.id} className={cn('flex gap-3 group', mine && 'flex-row-reverse')}>
                <div className={cn(
                  'w-9 h-9 rounded-full shrink-0 flex items-center justify-center text-[13px] font-semibold',
                  mine ? 'bg-brand-700 text-white' : 'bg-brand-100 text-brand-700'
                )}>
                  {initials(m.userName || m.userEmail)}
                </div>
                <div className={cn('max-w-[85%] sm:max-w-[76%] flex flex-col', mine && 'items-end')}>
                  <div className="flex items-center gap-2 mb-1 px-1">
                    <span className="text-caption font-semibold text-ink-700">{mine ? 'Bạn' : m.userName}</span>
                    {m.userTitle && (
                      <span className="text-[11px] font-semibold text-accent-700 bg-accent-50 px-1.5 py-0.5 rounded">{m.userTitle}</span>
                    )}
                    <span className="text-[11px] text-ink-400">{fmtTime(m.createdAt)}</span>
                  </div>
                  {m.mediaPath && (
                    <div className="mb-1">
                      {isMediaExpired(m.createdAt) ? (
                        <div className="flex items-center gap-2 px-3.5 py-2.5 rounded-lg bg-ink-50 border border-dashed border-ink-300 text-caption text-ink-400 min-w-[220px]">
                          <Clock size={14} className="shrink-0" />
                          <span>
                            {m.mediaName ? `“${m.mediaName}” — ` : ''}
                            tệp đã hết hạn sau {FORUM_MEDIA_TTL_DAYS} ngày
                          </span>
                        </div>
                      ) : (
                        <ForumMedia
                          path={m.mediaPath}
                          type={m.mediaType || 'image'}
                          name={m.mediaName}
                          size={m.mediaSize}
                        />
                      )}
                    </div>
                  )}
                  {m.text && (
                    <div className={cn(
                      'px-4 py-2.5 rounded-lg text-body-sm whitespace-pre-wrap break-words',
                      mine ? 'bg-brand-700 text-white rounded-tr-sm' : 'bg-white border border-ink-200 text-ink-800 rounded-tl-sm'
                    )}>
                      {m.text}
                    </div>
                  )}

                  {/* Ai đã xem — chỉ hiện dưới tin nhắn của chính mình */}
                  {mine && (() => {
                    const viewers = readsByMessage.get(m.id) || [];
                    if (viewers.length === 0) {
                      return <span className="text-[11px] text-ink-400 mt-1 px-1">Chưa ai xem</span>;
                    }
                    const open = openReadsFor === m.id;
                    return (
                      <div className="mt-1 px-1 flex flex-col items-end">
                        <button
                          onClick={() => setOpenReadsFor(open ? null : m.id)}
                          className="inline-flex items-center gap-1 text-[11px] text-ink-400 hover:text-brand-600 transition-colors"
                          title="Xem ai đã đọc"
                        >
                          <Eye size={12} />
                          {viewers.length} đã xem
                          <ChevronDown size={11} className={cn('transition-transform', open && 'rotate-180')} />
                        </button>
                        {open && (
                          <div className="mt-1.5 w-max max-w-[240px] bg-white border border-ink-200 rounded-lg shadow-sm p-2.5 text-left">
                            <p className="text-[10px] font-semibold uppercase tracking-wide text-ink-400 mb-1.5">
                              Đã xem ({viewers.length})
                            </p>
                            <ul className="space-y-1 max-h-40 overflow-y-auto custom-scrollbar">
                              {viewers.map((v) => (
                                <li key={v.userId} className="flex items-center justify-between gap-3 text-caption">
                                  <span className="text-ink-700 truncate">{v.userName || 'Ẩn danh'}</span>
                                  <span className="text-[10px] text-ink-400 shrink-0">{fmtTime(v.readAt)}</span>
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}
                      </div>
                    );
                  })()}
                </div>
                {(mine || isAdmin) && (
                  <button
                    onClick={() => remove(m)}
                    className="self-center opacity-0 group-hover:opacity-100 transition-opacity w-8 h-8 flex items-center justify-center rounded-md text-ink-300 hover:text-danger hover:bg-danger/5"
                    title="Xoá tin nhắn"
                  >
                    <Trash2 size={14} />
                  </button>
                )}
              </div>
            );
          })
        )}
      </div>

      <div className="shrink-0 flex flex-col gap-2">
        {mediaErr && (
          <div className="text-[12px] text-danger bg-danger/5 border border-danger/20 rounded-md px-3 py-1.5">{mediaErr}</div>
        )}
        {file && (
          <div className="flex items-center gap-2 bg-brand-50 border border-brand-200 rounded-md px-3 py-2 text-[13px] text-brand-800">
            {file.type.startsWith('video/')
              ? <Film size={15} />
              : file.type.startsWith('image/')
              ? <ImagePlus size={15} />
              : <FileText size={15} />}
            <span className="truncate flex-1">{file.name}</span>
            <span className="text-brand-500 shrink-0">{(file.size / (1024 * 1024)).toFixed(1)}MB</span>
            <button onClick={() => { setFile(null); if (fileInputRef.current) fileInputRef.current.value=''; }} className="p-0.5 hover:text-danger shrink-0" title="Bỏ tệp">
              <X size={14} />
            </button>
          </div>
        )}
        <div className="flex items-end gap-2 bg-white border border-ink-200 rounded-lg p-2 shadow-sm">
          <input
            ref={fileInputRef}
            type="file"
            accept={`image/*,video/*,${DOC_ACCEPT}`}
            className="hidden"
            onChange={(e) => onPickFile(e.target.files?.[0] || null)}
          />
          <button
            onClick={() => fileInputRef.current?.click()}
            disabled={sending || uploading}
            className="h-10 w-10 flex items-center justify-center rounded-md text-ink-500 hover:text-brand-600 hover:bg-brand-50 transition-colors disabled:opacity-40"
            title="Đính kèm ảnh, video, Word, Excel hoặc PDF (≤50MB, video ≤60s)"
          >
            <ImagePlus size={18} />
          </button>
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                send();
              }
            }}
            rows={1}
            placeholder="Nhập tin nhắn…"
            title="Enter để gửi, Shift+Enter xuống dòng"
            className="flex-1 resize-none max-h-32 px-3 py-2 text-body-sm text-ink-800 bg-transparent outline-none placeholder:text-ink-400"
          />
          <button
            onClick={send}
            disabled={(!text.trim() && !file) || sending || uploading}
            className="ui-btn ui-btn-primary h-10 px-4 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {uploading ? <><Loader2 size={16} className="animate-spin" /> Đang tải…</> : <><Send size={16} /> Gửi</>}
          </button>
        </div>
      </div>
    </div>
  );
}

/* ============================ GÓP Ý ============================ */
function Feedback({
  user,
  isAdmin,
  logActivity,
  notif,
  onAttentionChange,
}: {
  user: any;
  isAdmin: boolean;
  logActivity?: (action: string, details: string) => void;
  notif: ForumNotif;
  onAttentionChange?: (count: number) => void;
}) {
  const [threads, setThreads] = useState<any[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    // Góp ý là thảo luận chung: mọi người đăng nhập đều thấy tất cả.
    const q = query(collection(db, 'feedback_threads'), orderBy('createdAt', 'desc'), limit(100));
    return onSnapshot(
      q,
      (snap) => setThreads(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
      (err) => console.error('Feedback listen error:', err)
    );
  }, []);

  // Số việc cần chú ý: Admin = số góp ý chờ xử lý; người dùng = số góp ý đã được phản hồi
  useEffect(() => {
    if (!onAttentionChange) return;
    const count = isAdmin
      ? threads.filter((t) => t.status === 'open').length
      : threads.filter((t) => t.status === 'answered').length;
    onAttentionChange(count);
  }, [threads, isAdmin, onAttentionChange]);

  const { feedbackCount, feedbackNew, feedbackLast, markThreadRead, markFeedbackSeen } = notif;
  // Đang mở góp ý nào thì góp ý đó là đã đọc (kể cả phản hồi vừa tới lúc đang xem).
  const openUnread = !creating && !!selectedId && feedbackNew.has(selectedId);
  useEffect(() => {
    if (openUnread && selectedId) markThreadRead(selectedId);
  }, [openUnread, selectedId, markThreadRead]);

  // Góp ý có nội dung mới nhất nằm trên cùng, để phản hồi mới ở góp ý cũ không bị chìm.
  const createdMs = (t: any) => tsToDate(t.createdAt)?.getTime() || 0;
  const lastMs = (t: any) => Math.max(createdMs(t), feedbackLast.get(t.id) || 0);
  const sorted = [...threads].sort((a, b) => lastMs(b) - lastMs(a));

  const selected = threads.find((t) => t.id === selectedId) || null;
  // Trên điện thoại chỉ hiện MỘT khung: danh sách, hoặc chi tiết (kèm nút quay lại).
  const showDetail = creating || !!selected;

  return (
    <div className="h-full flex flex-col lg:flex-row min-h-0">
      {/* Danh sách góp ý */}
      <aside className={cn(
        'w-full lg:w-[360px] h-full lg:h-full lg:border-b-0 lg:border-r border-hairline bg-white flex-col lg:shrink-0',
        showDetail ? 'hidden lg:flex' : 'flex'
      )}>
        <div className="px-5 py-4 border-b border-hairline flex items-center justify-between gap-3">
          <div>
            <h2 className="ui-heading text-[20px] text-ink-800 leading-none">Góp ý</h2>
            <p className="text-caption text-ink-400 mt-1">Thảo luận chung của phân xưởng</p>
          </div>
          <button onClick={() => { setCreating(true); setSelectedId(null); }} className="ui-btn ui-btn-primary h-10 px-3.5">
            <Plus size={16} /> Tạo
          </button>
        </div>
        {feedbackCount > 0 && (
          <div className="px-5 py-2 border-b border-hairline bg-red-50 flex items-center justify-between gap-3 text-[12px]">
            <span className="font-semibold text-red-700">{feedbackCount} góp ý chưa đọc</span>
            <button onClick={markFeedbackSeen} className="font-semibold text-ink-600 hover:text-brand-700 hover:underline">Đánh dấu đã đọc hết</button>
          </div>
        )}
        <div className="flex-1 overflow-y-auto custom-scrollbar">
          {threads.length === 0 ? (
            <div className="p-8 text-center">
              <Inbox size={28} className="mx-auto text-ink-300 mb-2" strokeWidth={1.5} />
              <p className="text-body-sm text-ink-500">Chưa có góp ý nào.</p>
            </div>
          ) : (
            sorted.map((t) => {
              const fresh = feedbackCount > 0 ? feedbackNew.get(t.id) : undefined;
              const meta = STATUS_META[(t.status as FeedbackStatus) || 'open'];
              return (
                <button
                  key={t.id}
                  onClick={() => { setSelectedId(t.id); setCreating(false); }}
                  className={cn(
                    'w-full text-left px-5 py-4 border-b border-hairline transition-colors relative',
                    selectedId === t.id ? 'bg-brand-50' : 'hover:bg-fog-white'
                  )}
                >
                  {selectedId === t.id && <div className="absolute left-0 inset-y-0 w-[2px] bg-brand-600" />}
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <span className={cn('inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold', meta.cls)}>
                      {meta.icon} {meta.label}
                    </span>
                    <span className="flex items-center gap-1.5 shrink-0">
                      {fresh && (
                        <span className="px-1.5 py-0.5 rounded-full bg-red-600 text-white text-[10.5px] font-bold whitespace-nowrap">
                          {fresh.isNew ? 'Mới' : `${fresh.replies} phản hồi mới`}
                        </span>
                      )}
                      <span className={cn('text-[11px]', fresh ? 'text-red-700 font-semibold' : 'text-ink-400')}
                        title={`Tạo lúc ${tsToDate(t.createdAt)?.toLocaleString('vi-VN') || ''}`}>{lastMs(t) ? fmtTime(Timestamp.fromDate(new Date(lastMs(t)))) : ''}</span>
                    </span>
                  </div>
                  <div className={cn('text-body-sm truncate', fresh ? 'font-bold text-ink-900' : 'font-medium text-ink-800')}>{t.title}</div>
                  <div className="text-caption text-ink-400 truncate mt-0.5">
                    {t.category} · {t.authorId === user.uid ? 'Bạn' : t.authorName}
                  </div>
                </button>
              );
            })
          )}
        </div>
      </aside>

      {/* Chi tiết / Tạo mới */}
      <main className={cn('flex-1 min-h-0 bg-fog-white flex-col', showDetail ? 'flex' : 'hidden lg:flex')}>
        {/* Nút quay lại danh sách — chỉ trên điện thoại */}
        {showDetail && (
          <button
            onClick={() => { setCreating(false); setSelectedId(null); }}
            className="lg:hidden shrink-0 flex items-center gap-1.5 px-4 py-3 border-b border-hairline bg-white text-body-sm font-medium text-ink-600"
          >
            <ChevronLeft size={18} /> Danh sách góp ý
          </button>
        )}
        <div className="flex-1 min-h-0">
        {creating ? (
          <FeedbackCreate
            user={user}
            onDone={(id) => { setCreating(false); if (id) setSelectedId(id); }}
            onCancel={() => setCreating(false)}
            logActivity={logActivity}
          />
        ) : selected ? (
          <FeedbackDetail
            thread={selected}
            user={user}
            isAdmin={isAdmin}
            logActivity={logActivity}
            onDeleted={() => setSelectedId(null)}
          />
        ) : (
          <div className="h-full flex flex-col items-center justify-center text-center p-8">
            <Inbox size={40} className="text-ink-300 mb-3" strokeWidth={1.25} />
            <p className="text-body text-ink-600 font-medium">Chọn một góp ý để xem chi tiết</p>
            <p className="text-body-sm text-ink-400 mt-1">hoặc bấm “Tạo” để gửi góp ý mới.</p>
          </div>
        )}
        </div>
      </main>
    </div>
  );
}

function FeedbackCreate({
  user,
  onDone,
  onCancel,
  logActivity,
}: {
  user: any;
  onDone: (id?: string) => void;
  onCancel: () => void;
  logActivity?: (action: string, details: string) => void;
}) {
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState(FEEDBACK_CATEGORIES[0]);
  const [content, setContent] = useState('');
  const [saving, setSaving] = useState(false);

  const submit = async () => {
    if (!title.trim() || !content.trim() || saving) return;
    setSaving(true);
    try {
      const ref = await addDoc(collection(db, 'feedback_threads'), {
        title: title.trim().slice(0, 200),
        content: content.trim().slice(0, 8000),
        category,
        authorId: user.uid,
        authorName: user.displayName || user.email?.split('@')[0] || 'Ẩn danh',
        authorEmail: user.email || '',
        status: 'open',
        createdAt: serverTimestamp(),
      });
      logActivity?.('Tạo góp ý', `"${title.trim().slice(0, 80)}"`);
      onDone(ref.id);
    } catch (e) {
      console.error('Create feedback failed:', e);
      setSaving(false);
    }
  };

  return (
    <div className="h-full overflow-y-auto custom-scrollbar p-6 lg:p-8">
      <div className="max-w-2xl mx-auto">
        <div className="flex items-center justify-between mb-6">
          <div>
            <p className="overline mb-2">Gửi góp ý mới</p>
            <h2 className="ui-heading text-h3 text-ink-800">Tạo cuộc góp ý</h2>
          </div>
          <button onClick={onCancel} className="w-9 h-9 flex items-center justify-center rounded-md text-ink-400 hover:bg-ink-50 hover:text-ink-800 transition-colors">
            <X size={18} />
          </button>
        </div>

        <div className="ui-card p-6 space-y-5">
          <div>
            <label className="text-body-sm font-medium text-ink-700 mb-1.5 block">Tiêu đề</label>
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={200}
              placeholder="Ngắn gọn nội dung góp ý…"
              className="w-full h-12 px-4 rounded-md bg-white border border-ink-200 text-body-sm text-ink-800 outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/15"
            />
          </div>
          <div>
            <label className="text-body-sm font-medium text-ink-700 mb-1.5 block">Lĩnh vực</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full h-12 px-4 rounded-md bg-white border border-ink-200 text-body-sm text-ink-800 outline-none focus:border-brand-500"
            >
              {FEEDBACK_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
          <div>
            <label className="text-body-sm font-medium text-ink-700 mb-1.5 block">Nội dung chi tiết</label>
            <textarea
              value={content}
              onChange={(e) => setContent(e.target.value)}
              maxLength={8000}
              rows={7}
              placeholder="Mô tả cụ thể vấn đề, đề xuất, kèm bối cảnh nếu cần…"
              className="w-full px-4 py-3 rounded-md bg-white border border-ink-200 text-body-sm text-ink-800 outline-none resize-y focus:border-brand-500 focus:ring-2 focus:ring-brand-500/15"
            />
          </div>
          <div className="flex items-center gap-2 text-caption text-ink-400">
            <MessagesSquare size={13} /> Mọi người trong phân xưởng đều xem và cùng trao đổi được.
          </div>
          <div className="flex gap-3 pt-1">
            <button onClick={submit} disabled={!title.trim() || !content.trim() || saving} className="ui-btn ui-btn-primary disabled:opacity-40 disabled:cursor-not-allowed">
              <Send size={16} /> {saving ? 'Đang gửi…' : 'Gửi góp ý'}
            </button>
            <button onClick={onCancel} className="ui-btn ui-btn-ghost">Huỷ</button>
          </div>
        </div>
      </div>
    </div>
  );
}

function FeedbackDetail({
  thread,
  user,
  isAdmin,
  logActivity,
  onDeleted,
}: {
  thread: any;
  user: any;
  isAdmin: boolean;
  logActivity?: (action: string, details: string) => void;
  onDeleted?: () => void;
}) {
  const [replies, setReplies] = useState<any[]>([]);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  // Sửa góp ý (tác giả hoặc admin)
  const [editing, setEditing] = useState(false);
  const [eTitle, setETitle] = useState('');
  const [eCategory, setECategory] = useState(FEEDBACK_CATEGORIES[0]);
  const [eContent, setEContent] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);
  // Sửa phản hồi: chỉ chính người viết phản hồi đó.
  const [editReplyId, setEditReplyId] = useState<string | null>(null);
  const [replyDraft, setReplyDraft] = useState('');
  const [savingReply, setSavingReply] = useState(false);
  const [replyErr, setReplyErr] = useState('');
  // Tệp đính kèm khi trả lời: chỉ Word, Excel, PDF.
  const [replyFile, setReplyFile] = useState<File | null>(null);
  const [fileErr, setFileErr] = useState('');
  const replyFileRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const meta = STATUS_META[(thread.status as FeedbackStatus) || 'open'];

  useEffect(() => {
    const q = query(collection(db, 'feedback_threads', thread.id, 'replies'), orderBy('createdAt', 'asc'), limit(100));
    return onSnapshot(
      q,
      (snap) => setReplies(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
      (err) => console.error('Replies listen error:', err)
    );
  }, [thread.id]);

  // Mở góp ý: đọc từ đầu. Chỉ tự cuộn xuống cuối khi có phản hồi mới đến sau đó.
  const replyCount = useRef<number | null>(null);
  useEffect(() => { replyCount.current = null; listRef.current?.scrollTo({ top: 0 }); }, [thread.id]);
  useEffect(() => {
    const el = listRef.current;
    if (el && replyCount.current !== null && replies.length > replyCount.current) el.scrollTop = el.scrollHeight;
    replyCount.current = replies.length;
  }, [replies]);

  // Ai đăng nhập cũng tham gia trả lời được (trừ khi góp ý đã đóng).
  const canReply = true;
  // Sửa / xoá vẫn chỉ dành cho người tạo hoặc quản trị viên.
  const canEdit = isAdmin || thread.authorId === user.uid;

  const startEdit = () => {
    setETitle(thread.title || '');
    setECategory(thread.category || FEEDBACK_CATEGORIES[0]);
    setEContent(thread.content || '');
    setEditing(true);
  };

  const saveEdit = async () => {
    if (!eTitle.trim() || !eContent.trim() || savingEdit) return;
    setSavingEdit(true);
    try {
      await updateDoc(doc(db, 'feedback_threads', thread.id), {
        title: eTitle.trim().slice(0, 200),
        category: eCategory,
        content: eContent.trim().slice(0, 8000),
        updatedAt: serverTimestamp(),
      });
      logActivity?.('Sửa góp ý', `"${eTitle.trim().slice(0, 80)}"`);
      setEditing(false);
    } catch (e) {
      console.error('Edit feedback failed:', e);
    } finally {
      setSavingEdit(false);
    }
  };

  const startEditReply = (r: any) => { setEditReplyId(r.id); setReplyDraft(r.text || ''); setReplyErr(''); };

  const saveReplyEdit = async (id: string) => {
    const body = replyDraft.trim();
    if (!body || savingReply) return;
    setSavingReply(true);
    try {
      await updateDoc(doc(db, 'feedback_threads', thread.id, 'replies', id), {
        text: body.slice(0, 4000),
        updatedAt: serverTimestamp(),
      });
      setEditReplyId(null);
      setReplyDraft('');
    } catch (e: any) {
      console.error('Edit reply failed:', e);
      // Chưa chạy supabase/sql/reply-edit.sql thì thiếu cột updatedAt / policy update.
      setReplyErr(
        /updatedAt/.test(e?.message || '')
          ? 'Chưa chạy SQL bật chức năng sửa phản hồi trên Supabase.'
          : e?.message || 'Sửa phản hồi thất bại.'
      );
    } finally {
      setSavingReply(false);
    }
  };

  const removeReply = async (id: string) => {
    if (!window.confirm('Xoá phản hồi này? Thao tác không khôi phục được.')) return;
    try {
      const path = replies.find((r) => r.id === id)?.mediaPath;
      await deleteDoc(doc(db, 'feedback_threads', thread.id, 'replies', id));
      if (path) supabase.storage.from(FORUM_BUCKET).remove([path]).catch(() => {});
    } catch (e) {
      console.error('Delete reply failed:', e);
    }
  };

  const removeThread = async () => {
    if (!window.confirm('Xoá góp ý này? Toàn bộ phản hồi bên trong cũng bị xoá và không khôi phục được.')) return;
    try {
      await deleteDoc(doc(db, 'feedback_threads', thread.id));
      logActivity?.('Xoá góp ý', `"${(thread.title || '').slice(0, 80)}"`);
      onDeleted?.();
    } catch (e) {
      console.error('Delete feedback failed:', e);
    }
  };

  const pickReplyFile = (f: File | null) => {
    setFileErr('');
    if (!f) { setReplyFile(null); return; }
    if (!DOC_EXTS.includes(fileExt(f.name))) { setFileErr('Chỉ đính kèm được tệp Word, Excel hoặc PDF.'); return; }
    if (f.size > MAX_MEDIA_BYTES) { setFileErr('Tệp quá lớn (tối đa 50MB).'); return; }
    setReplyFile(f);
  };
  const clearReplyFile = () => { setReplyFile(null); if (replyFileRef.current) replyFileRef.current.value = ''; };

  const sendReply = async () => {
    const body = text.trim();
    if ((!body && !replyFile) || sending || !canReply) return;
    setSending(true);
    setFileErr('');
    let uploaded: string | null = null;
    try {
      const row: Record<string, unknown> = {
        text: body ? body.slice(0, 4000) : null,
        authorId: user.uid,
        authorName: user.displayName || user.email?.split('@')[0] || 'Ẩn danh',
        authorEmail: user.email || '',
        isAdmin,
        createdAt: serverTimestamp(),
      };
      if (replyFile) {
        // Thư mục đầu là uid người gửi (policy Storage của bucket forum-media).
        const path = `${user.uid}/feedback/${Date.now()}_${Math.random().toString(36).slice(2, 8)}.${fileExt(replyFile.name).slice(0, 8)}`;
        const { error: upErr } = await supabase.storage.from(FORUM_BUCKET).upload(path, replyFile, {
          contentType: replyFile.type || 'application/octet-stream', upsert: false,
        });
        if (upErr) throw new Error('Tải tệp thất bại: ' + (upErr.message || 'không rõ'));
        uploaded = path;
        row.mediaPath = path;
        row.mediaName = replyFile.name.slice(0, 200);
        row.mediaSize = replyFile.size;
      }
      await addDoc(collection(db, 'feedback_threads', thread.id, 'replies'), row);
      // Admin phản hồi -> đánh dấu đã phản hồi (gửi lại thông tin cho người tạo)
      if (isAdmin && thread.status === 'open') {
        await updateDoc(doc(db, 'feedback_threads', thread.id), { status: 'answered', updatedAt: serverTimestamp() });
      }
      logActivity?.('Phản hồi góp ý', `"${(thread.title || '').slice(0, 80)}"`);
      setText('');
      clearReplyFile();
    } catch (e: any) {
      console.error('Reply failed:', e);
      if (uploaded) supabase.storage.from(FORUM_BUCKET).remove([uploaded]).catch(() => {});
      const m = e?.message || '';
      // Chưa chạy supabase/sql/feedback-reply-files.sql thì thiếu cột media.
      setFileErr(/media(Path|Name|Size)|null value in column "text"/i.test(m)
        ? 'Chưa bật đính kèm tệp cho góp ý trên Supabase (chạy feedback-reply-files.sql). Phản hồi chưa được gửi.'
        : m || 'Gửi phản hồi thất bại.');
    } finally {
      setSending(false);
    }
  };

  const setStatus = async (status: FeedbackStatus) => {
    try {
      await updateDoc(doc(db, 'feedback_threads', thread.id), { status, updatedAt: serverTimestamp() });
    } catch (e) {
      console.error('Update status failed:', e);
    }
  };

  return (
    <div className="h-full flex flex-col min-h-0">
      {/* Header góp ý */}
      {/* Nội dung góp ý + luồng phản hồi cuộn chung một khung, kéo xuống đọc liền mạch (ô trả lời cố định dưới cùng) */}
      <div ref={listRef} className="flex-1 min-h-0 overflow-y-auto custom-scrollbar">
      <div className="px-4 sm:px-6 lg:px-8 pt-4 lg:pt-6 pb-4 border-b border-hairline bg-white">
        {editing ? (
          /* ---- Chế độ sửa góp ý ---- */
          <div className="space-y-3">
            <p className="overline">Sửa góp ý</p>
            <input
              value={eTitle}
              onChange={(e) => setETitle(e.target.value)}
              maxLength={200}
              placeholder="Tiêu đề góp ý…"
              className="w-full h-11 px-3.5 rounded-md bg-white border border-ink-200 text-body-sm text-ink-800 outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/15"
            />
            <select
              value={eCategory}
              onChange={(e) => setECategory(e.target.value)}
              className="w-full h-11 px-3.5 rounded-md bg-white border border-ink-200 text-body-sm text-ink-800 outline-none focus:border-brand-500"
            >
              {FEEDBACK_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
            <textarea
              value={eContent}
              onChange={(e) => setEContent(e.target.value)}
              maxLength={8000}
              rows={5}
              placeholder="Nội dung chi tiết…"
              className="w-full px-3.5 py-2.5 rounded-md bg-white border border-ink-200 text-body-sm text-ink-800 outline-none resize-y focus:border-brand-500 focus:ring-2 focus:ring-brand-500/15"
            />
            <div className="flex gap-2">
              <button
                onClick={saveEdit}
                disabled={!eTitle.trim() || !eContent.trim() || savingEdit}
                className="ui-btn ui-btn-primary h-9 px-4 text-caption disabled:opacity-40 disabled:cursor-not-allowed"
              >
                {savingEdit ? 'Đang lưu…' : 'Lưu thay đổi'}
              </button>
              <button onClick={() => setEditing(false)} className="ui-btn ui-btn-ghost h-9 px-4 text-caption">Huỷ</button>
            </div>
          </div>
        ) : (
          <>
            {/* Nút thao tác luôn nằm dưới tiêu đề: khung chi tiết có thể hẹp (giao diện mới) */}
            <div className="flex flex-col items-start gap-3">
              <div className="min-w-0 w-full">
                <span className={cn('inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold mb-2', meta.cls)}>
                  {meta.icon} {meta.label}
                </span>
                <h2 className="ui-heading text-h3 text-ink-800 leading-tight break-words">{thread.title}</h2>
                <p className="text-caption text-ink-400 mt-1.5">
                  {thread.category} · {thread.authorName} · {fmtTime(thread.createdAt)}
                  {thread.updatedAt && <span className="italic"> · đã sửa</span>}
                </p>
              </div>
              <div className="w-full flex items-center gap-1.5 flex-wrap justify-start">
                {canEdit && (
                  <>
                    <button onClick={startEdit} className="ui-btn ui-btn-quiet h-9 px-3 text-caption" title="Sửa góp ý">
                      <Pencil size={14} /> Sửa
                    </button>
                    <button
                      onClick={removeThread}
                      className="ui-btn ui-btn-quiet h-9 px-3 text-caption text-danger hover:bg-danger/5"
                      title="Xoá góp ý"
                    >
                      <Trash2 size={14} /> Xoá
                    </button>
                  </>
                )}
                {isAdmin && thread.status !== 'answered' && (
                  <button onClick={() => setStatus('answered')} className="ui-btn ui-btn-quiet h-9 px-3 text-caption">Đã phản hồi</button>
                )}
                {isAdmin && thread.status !== 'closed' && (
                  <button onClick={() => setStatus('closed')} className="ui-btn ui-btn-quiet h-9 px-3 text-caption">Đóng</button>
                )}
                {isAdmin && thread.status === 'closed' && (
                  <button onClick={() => setStatus('open')} className="ui-btn ui-btn-quiet h-9 px-3 text-caption">Mở lại</button>
                )}
              </div>
            </div>
            <div className="mt-4 p-4 rounded-md bg-fog-white border border-ink-200 text-body-sm text-ink-700 whitespace-pre-wrap break-words">
              {thread.content}
            </div>
          </>
        )}
      </div>

      {/* Luồng phản hồi */}
      <div className="px-4 sm:px-6 lg:px-8 py-5 space-y-4">
        <p className="overline">Phản hồi ({replies.length})</p>
        {replies.length === 0 ? (
          <p className="text-body-sm text-ink-400 py-4">Chưa có phản hồi nào. Hãy là người đầu tiên tham gia trao đổi.</p>
        ) : (
          replies.map((r) => {
            const mine = r.authorId === user.uid;
            return (
              <div key={r.id} className={cn('flex gap-3', mine && 'flex-row-reverse')}>
                <div className={cn(
                  'w-9 h-9 rounded-full shrink-0 flex items-center justify-center text-[13px] font-semibold',
                  r.isAdmin ? 'bg-brand-700 text-white' : 'bg-ink-100 text-ink-600'
                )}>
                  {r.isAdmin ? <ShieldCheck size={16} /> : initials(r.authorName || r.authorEmail)}
                </div>
                <div className={cn('max-w-[88%] sm:max-w-[80%] flex flex-col', mine && 'items-end')}>
                  <div className="flex items-center gap-2 mb-1 px-1">
                    <span className="text-caption font-semibold text-ink-700">{mine ? 'Bạn' : r.authorName}</span>
                    {r.isAdmin && <span className="text-[10px] font-semibold text-brand-600 uppercase tracking-wide">Quản trị</span>}
                    <span className="text-[11px] text-ink-400">{fmtTime(r.createdAt)}</span>
                    {r.updatedAt && <span className="text-[11px] text-ink-400 italic">· đã sửa</span>}
                  </div>

                  {editReplyId === r.id ? (
                    /* --- Đang sửa phản hồi --- */
                    <div className="w-full min-w-[260px] bg-white border border-brand-300 rounded-lg p-2">
                      <textarea
                        value={replyDraft}
                        onChange={(e) => setReplyDraft(e.target.value)}
                        rows={3}
                        maxLength={4000}
                        autoFocus
                        className="w-full resize-y px-3 py-2 text-body-sm text-ink-800 bg-transparent outline-none"
                      />
                      {replyErr && (
                        <p className="text-[12px] text-danger px-3 pb-1">{replyErr}</p>
                      )}
                      <div className="flex gap-2 justify-end pt-1">
                        <button
                          onClick={() => { setEditReplyId(null); setReplyDraft(''); setReplyErr(''); }}
                          className="ui-btn ui-btn-ghost h-8 px-3 text-caption"
                        >
                          Huỷ
                        </button>
                        <button
                          onClick={() => saveReplyEdit(r.id)}
                          disabled={!replyDraft.trim() || savingReply}
                          className="ui-btn ui-btn-primary h-8 px-3 text-caption disabled:opacity-40 disabled:cursor-not-allowed"
                        >
                          {savingReply ? 'Đang lưu…' : 'Lưu'}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="group/reply flex items-end gap-1.5">
                      {mine && (
                        /* Nút của mình nằm bên trái bong bóng (bong bóng canh phải) */
                        <div className="flex items-center gap-0.5 opacity-0 group-hover/reply:opacity-100 transition-opacity">
                          <button
                            onClick={() => startEditReply(r)}
                            className="w-7 h-7 flex items-center justify-center rounded-md text-ink-300 hover:text-brand-600 hover:bg-brand-50"
                            title="Sửa phản hồi"
                          >
                            <Pencil size={13} />
                          </button>
                          <button
                            onClick={() => removeReply(r.id)}
                            className="w-7 h-7 flex items-center justify-center rounded-md text-ink-300 hover:text-danger hover:bg-danger/5"
                            title="Xoá phản hồi"
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      )}
                      <div className={cn('flex flex-col gap-1.5 min-w-0', mine && 'items-end')}>
                        {r.mediaPath && (isMediaExpired(r.createdAt, FEEDBACK_FILE_TTL_DAYS) ? (
                          <div className="flex items-center gap-2 px-3.5 py-2.5 rounded-lg bg-ink-50 border border-dashed border-ink-300 text-caption text-ink-400">
                            <Clock size={14} className="shrink-0" />
                            <span>{r.mediaName ? `“${r.mediaName}” — ` : ''}tệp đã hết hạn sau {FEEDBACK_FILE_TTL_DAYS} ngày</span>
                          </div>
                        ) : (
                          <ForumMedia path={r.mediaPath} type="file" name={r.mediaName} size={r.mediaSize} />
                        ))}
                        {r.text && (
                          <div className={cn(
                            'px-4 py-2.5 rounded-lg text-body-sm whitespace-pre-wrap break-words',
                            r.isAdmin ? 'bg-brand-50 border border-brand-100 text-ink-800' : 'bg-white border border-ink-200 text-ink-800'
                          )}>
                            {r.text}
                          </div>
                        )}
                      </div>
                      {!mine && isAdmin && (
                        /* Admin chỉ được XOÁ phản hồi của người khác, không sửa lời họ */
                        <button
                          onClick={() => removeReply(r.id)}
                          className="w-7 h-7 shrink-0 flex items-center justify-center rounded-md text-ink-300 hover:text-danger hover:bg-danger/5 opacity-0 group-hover/reply:opacity-100 transition-opacity"
                          title="Xoá phản hồi"
                        >
                          <Trash2 size={13} />
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
      </div>

      {/* Ô phản hồi */}
      {canReply && thread.status !== 'closed' ? (
        <div className="shrink-0 px-4 sm:px-6 lg:px-8 py-4 border-t border-hairline bg-white space-y-2">
          {fileErr && <div className="text-[12px] text-danger bg-danger/5 border border-danger/20 rounded-md px-3 py-1.5">{fileErr}</div>}
          {replyFile && (
            <div className="flex items-center gap-2 bg-brand-50 border border-brand-200 rounded-md px-3 py-2 text-[13px] text-brand-800">
              <FileText size={15} className="shrink-0" />
              <span className="truncate flex-1">{replyFile.name}</span>
              <span className="text-brand-500 shrink-0">{fmtSize(replyFile.size)}</span>
              <button onClick={clearReplyFile} className="p-0.5 hover:text-danger shrink-0" title="Bỏ tệp"><X size={14} /></button>
            </div>
          )}
          <div className="flex items-end gap-2 bg-white border border-ink-200 rounded-lg p-2">
            <input ref={replyFileRef} type="file" accept={DOC_ACCEPT} className="hidden" onChange={(e) => pickReplyFile(e.target.files?.[0] || null)} />
            <button
              onClick={() => replyFileRef.current?.click()}
              disabled={sending}
              className="h-10 w-10 shrink-0 flex items-center justify-center rounded-md text-ink-500 hover:text-brand-600 hover:bg-brand-50 transition-colors disabled:opacity-40"
              title={`Đính kèm Word, Excel hoặc PDF (≤50MB, tự xoá sau ${FEEDBACK_FILE_TTL_DAYS} ngày)`}
              aria-label="Đính kèm tệp"
            >
              <Paperclip size={18} />
            </button>
            <textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendReply(); } }}
              rows={1}
              placeholder={isAdmin ? 'Phản hồi cho người góp ý…' : 'Tham gia trao đổi…'}
              className="flex-1 resize-none max-h-28 px-3 py-2 text-body-sm text-ink-800 bg-transparent outline-none placeholder:text-ink-400"
            />
            <button onClick={sendReply} disabled={(!text.trim() && !replyFile) || sending} className="ui-btn ui-btn-primary h-10 px-4 disabled:opacity-40 disabled:cursor-not-allowed">
              {sending && replyFile ? <><Loader2 size={16} className="animate-spin" /> Đang tải…</> : <><Send size={16} /> Gửi</>}
            </button>
          </div>
        </div>
      ) : thread.status === 'closed' ? (
        <div className="shrink-0 px-4 sm:px-6 lg:px-8 py-4 border-t border-hairline bg-white text-center text-body-sm text-ink-400">
          Góp ý đã đóng.
        </div>
      ) : null}
    </div>
  );
}

export default ForumChat;
