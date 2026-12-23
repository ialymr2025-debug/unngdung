import { useEffect, useMemo, useState, useCallback, useRef } from 'react';
import {
  collection,
  onSnapshot,
  query,
  orderBy,
  limit,
  where,
  Timestamp,
} from '../lib/fireshim';
import { db } from '../lib/fireshim';
import { supabase } from '../lib/supabase';
import { useFeedbackReads } from './useFeedbackReads';

/**
 * Đếm số "mới / cần chú ý" cho khu Diễn đàn, chạy ở cấp ứng dụng nên badge trên
 * nav chính luôn cập nhật kể cả khi người dùng đang ở màn hình khác.
 *
 *  - forumUnread   : tin nhắn của người khác kể từ lần cuối xem tab Thông báo.
 *  - feedbackCount : số góp ý chưa đọc (góp ý mới hoặc có phản hồi mới của người khác); mở góp ý nào thì tính đã đọc góp ý đó.
 *  - surveyCount   : khảo sát đang mở, chưa trả lời, mở ra sau lần cuối xem tab Khảo sát.
 *  - total         : tổng của cả ba (dùng cho badge nav chính).
 *
 * Mốc "đã xem" lưu trên máy chủ (bảng notification_seen) để đồng bộ giữa các
 * thiết bị; localStorage chỉ là bản nháp tạm cho lần tải trang đầu và để app
 * vẫn chạy khi bảng chưa được tạo.
 */
function tsMillis(v: any): number {
  if (!v) return 0;
  if (v instanceof Timestamp) return v.toMillis();
  if (typeof v?.toDate === 'function') return v.toDate().getTime();
  if (typeof v === 'string') return new Date(v).getTime();
  return 0;
}

/** Trạng thái chưa đọc của một góp ý. */
export type FeedbackNew = { isNew: boolean; replies: number };
/** Người chưa từng xem Góp ý: chỉ tính là mới trong ngần này ngày gần đây, để khỏi báo mới toàn bộ góp ý cũ. */
const FIRST_VISIT_DAYS = 14;

type SeenKind = 'forum' | 'feedback' | 'survey';
type SeenMap = Record<SeenKind, number | null>;

const SEEN_TABLE = 'notification_seen';
const SEEN_COL: Record<SeenKind, string> = {
  forum: 'seen_forum',
  feedback: 'seen_feedback',
  survey: 'seen_survey',
};
const KINDS: SeenKind[] = ['forum', 'feedback', 'survey'];

const localKey = (kind: SeenKind, uid: string) =>
  kind === 'forum' ? `ialy.seenForum.${uid}`
    : kind === 'feedback' ? `ialy.seenFeedback.${uid}`
    : `ialy.seenSurvey.${uid}`;

function readLocal(uid: string | null): SeenMap {
  const out: SeenMap = { forum: null, feedback: null, survey: null };
  if (!uid) return out;
  for (const k of KINDS) {
    try {
      const v = localStorage.getItem(localKey(k, uid));
      out[k] = v ? Number(v) : null;
    } catch { /* localStorage không khả dụng */ }
  }
  return out;
}

const maxOrNull = (a: number | null, b: number | null) =>
  a == null ? b : b == null ? a : Math.max(a, b);

export function useForumNotifications(user: any, isAdmin: boolean) {
  const uid: string | null = user?.uid ?? null;

  const [forumMsgs, setForumMsgs] = useState<any[]>([]);
  const [fbThreads, setFbThreads] = useState<any[]>([]);
  const [fbReplies, setFbReplies] = useState<any[]>([]);
  const [surveys, setSurveys] = useState<any[]>([]);
  const [answeredSurveyIds, setAnsweredSurveyIds] = useState<Set<string>>(new Set());

  // Mốc đã xem: bản trong trình duyệt và bản trên máy chủ, lấy cái mới hơn.
  const [localSeen, setLocalSeen] = useState<SeenMap>(() => readLocal(uid));
  const [serverSeen, setServerSeen] = useState<SeenMap>({ forum: null, feedback: null, survey: null });
  // Bảng chưa tạo (chưa chạy SQL) thì bỏ qua máy chủ, chỉ dùng trình duyệt.
  const serverOk = useRef(true);
  // Tài khoản hoàn toàn mới (chưa từng xem gì ở đâu): tin nhắn trước thời
  // điểm mở app coi như đã xem, tránh cả trăm tin cũ đổ về một lúc.
  const firstOpenAt = useRef(Date.now());

  useEffect(() => {
    setLocalSeen(readLocal(uid));
    setServerSeen({ forum: null, feedback: null, survey: null });
    firstOpenAt.current = Date.now();
  }, [uid]);

  // Tải mốc đã xem từ máy chủ khi đăng nhập.
  useEffect(() => {
    if (!uid) return;
    let cancelled = false;
    supabase
      .from(SEEN_TABLE)
      .select('seen_forum, seen_feedback, seen_survey')
      .eq('userId', uid)
      .maybeSingle()
      .then(({ data, error }) => {
        if (cancelled) return;
        if (error) { serverOk.current = false; return; }
        if (!data) return;
        setServerSeen({
          forum: data.seen_forum ? tsMillis(data.seen_forum) : null,
          feedback: data.seen_feedback ? tsMillis(data.seen_feedback) : null,
          survey: data.seen_survey ? tsMillis(data.seen_survey) : null,
        });
      });
    return () => { cancelled = true; };
  }, [uid]);

  const seen = useMemo(() => {
    const m = (k: SeenKind) => maxOrNull(localSeen[k], serverSeen[k]);
    return {
      forum: m('forum') ?? firstOpenAt.current,
      // Mốc chung của Góp ý: trước mốc này coi như đã đọc hết; sau mốc thì xét từng góp ý.
      feedback: m('feedback') ?? firstOpenAt.current - FIRST_VISIT_DAYS * 86400_000,
      // Khảo sát: chưa xem lần nào thì hiện hết một lần, xem xong tự tắt.
      survey: m('survey') ?? 0,
    };
  }, [localSeen, serverSeen]);

  // Diễn đàn
  useEffect(() => {
    if (!uid) return;
    const q = query(collection(db, 'forum_messages'), orderBy('createdAt', 'desc'), limit(100));
    return onSnapshot(q, (snap: any) => setForumMsgs(snap.docs.map((d: any) => ({ id: d.id, ...d.data() }))), () => {});
  }, [uid]);

  // Góp ý là thảo luận chung: mọi người đăng nhập đều thấy tất cả.
  useEffect(() => {
    if (!uid) return;
    const q = query(collection(db, 'feedback_threads'), orderBy('createdAt', 'desc'), limit(200));
    return onSnapshot(q, (snap: any) => setFbThreads(snap.docs.map((d: any) => ({ id: d.id, ...d.data() }))), () => {});
  }, [uid]);

  // Phản hồi trong các góp ý — để badge sáng khi có người trả lời.
  useEffect(() => {
    if (!uid) return;
    const q = query(collection(db, 'feedback_replies'), orderBy('createdAt', 'desc'), limit(200));
    return onSnapshot(q, (snap: any) => setFbReplies(snap.docs.map((d: any) => ({ id: d.id, ...d.data() }))), () => {});
  }, [uid]);

  // Khảo sát + phiếu của tôi
  useEffect(() => {
    if (!uid) return;
    const q = query(collection(db, 'surveys'), orderBy('createdAt', 'desc'), limit(100));
    return onSnapshot(q, (snap: any) => setSurveys(snap.docs.map((d: any) => ({ id: d.id, ...d.data() }))), () => {});
  }, [uid]);
  useEffect(() => {
    if (!uid) return;
    const q = query(collection(db, 'survey_responses'), where('userId', '==', uid), limit(500));
    return onSnapshot(q, (snap: any) => setAnsweredSurveyIds(new Set(snap.docs.map((d: any) => d.data().surveyId))), () => {});
  }, [uid]);

  const forumUnread = useMemo(
    () => forumMsgs.filter((m) => m.userId !== uid && tsMillis(m.createdAt) > seen.forum).length,
    [forumMsgs, uid, seen.forum]
  );
  // Góp ý chưa đọc, xét TỪNG góp ý: góp ý mới hoặc phản hồi mới của NGƯỜI KHÁC sau lần cuối mình mở góp ý đó.
  const { ready: readsReady, readAt, markRead } = useFeedbackReads(uid);
  const { feedbackNew, feedbackLast } = useMemo(() => {
    const news = new Map<string, FeedbackNew>();
    const last = new Map<string, number>(); // thời điểm có nội dung mới nhất của góp ý (kể cả của mình)
    fbThreads.forEach((t) => {
      const at = tsMillis(t.createdAt);
      last.set(t.id, at);
      if (t.authorId !== uid && at > Math.max(seen.feedback, readAt(t.id))) news.set(t.id, { isNew: true, replies: 0 });
    });
    fbReplies.forEach((r) => {
      if (!last.has(r.thread_id)) return; // góp ý đã xoá hoặc quá cũ, không có trong danh sách
      const at = tsMillis(r.createdAt);
      last.set(r.thread_id, Math.max(last.get(r.thread_id)!, at));
      if (r.authorId === uid || at <= Math.max(seen.feedback, readAt(r.thread_id))) return;
      const n = news.get(r.thread_id) || { isNew: false, replies: 0 };
      news.set(r.thread_id, { ...n, replies: n.replies + 1 });
    });
    return { feedbackNew: news, feedbackLast: last };
  }, [fbThreads, fbReplies, uid, seen.feedback, readAt]);
  // Chờ tải xong mốc đã đọc rồi mới hiện số, tránh nháy số cũ lúc mở ứng dụng
  const feedbackCount = readsReady ? feedbackNew.size : 0;
  const markThreadRead = useCallback((id: string) => {
    markRead(id, Math.max(Date.now(), feedbackLast.get(id) || 0));
  }, [markRead, feedbackLast]);
  const surveyCount = useMemo(
    () => surveys.filter((s) =>
      (s.status || 'open') === 'open'
      && !answeredSurveyIds.has(s.id)
      && tsMillis(s.createdAt) > seen.survey
    ).length,
    [surveys, answeredSurveyIds, seen.survey]
  );

  // Ghi mốc đã xem. Lấy MỐC MUỘN NHẤT giữa giờ máy và thời điểm của mục mới
  // nhất đang thấy — nếu đồng hồ máy chạy chậm hơn máy chủ thì vẫn không bị
  // "đã xem mà badge không tắt".
  const markSeen = useCallback((kind: SeenKind, items: any[][]) => {
    if (!uid) return;
    let at = Date.now();
    for (const list of items) for (const it of list) at = Math.max(at, tsMillis(it.createdAt));

    setLocalSeen((prev) => ({ ...prev, [kind]: at }));
    try { localStorage.setItem(localKey(kind, uid), String(at)); } catch { /* bỏ qua */ }

    if (!serverOk.current) return;
    supabase
      .from(SEEN_TABLE)
      .upsert(
        { userId: uid, [SEEN_COL[kind]]: new Date(at).toISOString(), updated_at: new Date().toISOString() },
        { onConflict: 'userId' }
      )
      .then(({ error }) => {
        if (error) {
          serverOk.current = false;
          console.warn('Không lưu được mốc đã xem lên máy chủ (đã chạy supabase/sql/notification-seen.sql chưa?):', error.message);
        }
      });
  }, [uid]);

  const markForumSeen = useCallback(() => markSeen('forum', [forumMsgs]), [markSeen, forumMsgs]);
  const markFeedbackSeen = useCallback(() => markSeen('feedback', [fbThreads, fbReplies]), [markSeen, fbThreads, fbReplies]);
  const markSurveySeen = useCallback(() => markSeen('survey', [surveys]), [markSeen, surveys]);

  return {
    forumUnread,
    feedbackCount,
    surveyCount,
    total: forumUnread + feedbackCount + surveyCount,
    markForumSeen,
    markFeedbackSeen,
    markSurveySeen,
    feedbackNew,
    feedbackLast,
    markThreadRead,
  };
}
