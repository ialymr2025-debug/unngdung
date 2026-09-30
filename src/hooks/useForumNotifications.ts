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

/**
 * Đếm số "mới / cần chú ý" cho khu Diễn đàn, chạy ở cấp ứng dụng nên badge trên
 * nav chính luôn cập nhật kể cả khi người dùng đang ở màn hình khác.
 *
 *  - forumUnread   : tin nhắn của người khác kể từ lần cuối xem tab Thông báo.
 *  - feedbackCount : góp ý có hoạt động mới của người khác kể từ lần cuối xem tab Góp ý.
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
      // Góp ý và khảo sát: chưa xem lần nào thì hiện hết một lần, xem xong tự tắt.
      feedback: m('feedback') ?? 0,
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
  // Số góp ý có hoạt động mới của NGƯỜI KHÁC kể từ lần cuối mở tab Góp ý
  // (góp ý mới, hoặc có người trả lời). Tính theo góp ý nên một góp ý được
  // trả lời nhiều lần vẫn chỉ đếm là 1.
  const feedbackCount = useMemo(() => {
    const ids = new Set<string>();
    fbThreads.forEach((t) => {
      if (t.authorId !== uid && tsMillis(t.createdAt) > seen.feedback) ids.add(t.id);
    });
    fbReplies.forEach((r) => {
      if (r.authorId !== uid && tsMillis(r.createdAt) > seen.feedback) ids.add(r.thread_id);
    });
    return ids.size;
  }, [fbThreads, fbReplies, uid, seen.feedback]);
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
  };
}
