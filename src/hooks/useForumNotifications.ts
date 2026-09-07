import { useEffect, useMemo, useState, useCallback } from 'react';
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

/**
 * Đếm số "mới / cần chú ý" cho khu Diễn đàn, chạy ở cấp ứng dụng nên badge trên
 * nav chính luôn cập nhật kể cả khi người dùng đang ở màn hình khác.
 *
 *  - forumUnread   : tin nhắn diễn đàn của người khác kể từ mốc "đã xem".
 *  - feedbackCount : admin = số góp ý chờ xử lý; người dùng = số góp ý đã phản hồi.
 *  - surveyCount   : số khảo sát đang mở mà người dùng chưa trả lời.
 *  - total         : tổng của cả ba (dùng cho badge nav chính).
 *  - markForumSeen : gọi khi người dùng mở tab Diễn đàn để xoá badge tin nhắn.
 */
function tsMillis(v: any): number {
  if (!v) return 0;
  if (v instanceof Timestamp) return v.toMillis();
  if (typeof v?.toDate === 'function') return v.toDate().getTime();
  if (typeof v === 'string') return new Date(v).getTime();
  return 0;
}

export function useForumNotifications(user: any, isAdmin: boolean) {
  const uid = user?.uid ?? null;

  const [forumMsgs, setForumMsgs] = useState<any[]>([]);
  const [fbThreads, setFbThreads] = useState<any[]>([]);
  const [fbReplies, setFbReplies] = useState<any[]>([]);
  const [surveys, setSurveys] = useState<any[]>([]);
  const [answeredSurveyIds, setAnsweredSurveyIds] = useState<Set<string>>(new Set());

  const seenKey = uid ? `ialy.seenForum.${uid}` : 'ialy.seenForum.anon';
  const seenFbKey = uid ? `ialy.seenFeedback.${uid}` : 'ialy.seenFeedback.anon';
  const [seenForum, setSeenForum] = useState<number>(() => {
    try { const v = localStorage.getItem(seenKey); return v ? Number(v) : Date.now(); } catch { return Date.now(); }
  });
  // Mốc 0 (chưa xem gì) để những góp ý đã có sẵn vẫn hiện badge một lần đầu,
  // rồi tự tắt khi người dùng mở tab Góp ý.
  const [seenFeedback, setSeenFeedback] = useState<number>(() => {
    try { const v = localStorage.getItem(seenFbKey); return v ? Number(v) : 0; } catch { return 0; }
  });

  // Đồng bộ lại mốc đã xem khi đổi tài khoản
  useEffect(() => {
    try { const v = localStorage.getItem(seenKey); setSeenForum(v ? Number(v) : Date.now()); } catch { setSeenForum(Date.now()); }
  }, [seenKey]);
  useEffect(() => {
    try { const v = localStorage.getItem(seenFbKey); setSeenFeedback(v ? Number(v) : 0); } catch { setSeenFeedback(0); }
  }, [seenFbKey]);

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
    () => forumMsgs.filter((m) => m.userId !== uid && tsMillis(m.createdAt) > seenForum).length,
    [forumMsgs, uid, seenForum]
  );
  // Số góp ý có hoạt động mới của NGƯỜI KHÁC kể từ lần cuối mở tab Góp ý
  // (góp ý mới, hoặc có người trả lời). Tính theo góp ý nên một góp ý được
  // trả lời nhiều lần vẫn chỉ đếm là 1.
  const feedbackCount = useMemo(() => {
    const ids = new Set<string>();
    fbThreads.forEach((t) => {
      if (t.authorId !== uid && tsMillis(t.createdAt) > seenFeedback) ids.add(t.id);
    });
    fbReplies.forEach((r) => {
      if (r.authorId !== uid && tsMillis(r.createdAt) > seenFeedback) ids.add(r.thread_id);
    });
    return ids.size;
  }, [fbThreads, fbReplies, uid, seenFeedback]);
  const surveyCount = useMemo(
    () => surveys.filter((s) => (s.status || 'open') === 'open' && !answeredSurveyIds.has(s.id)).length,
    [surveys, answeredSurveyIds]
  );

  const markFeedbackSeen = useCallback(() => {
    const now = Date.now();
    setSeenFeedback(now);
    try { localStorage.setItem(seenFbKey, String(now)); } catch { /* bỏ qua */ }
  }, [seenFbKey]);

  const markForumSeen = useCallback(() => {
    const now = Date.now();
    setSeenForum(now);
    try { localStorage.setItem(seenKey, String(now)); } catch { /* bỏ qua */ }
  }, [seenKey]);

  return {
    forumUnread,
    feedbackCount,
    surveyCount,
    total: forumUnread + feedbackCount + surveyCount,
    markForumSeen,
    markFeedbackSeen,
  };
}
