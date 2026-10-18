// Dọn dữ liệu cũ khi admin mở app: nhật ký hoạt động quá 1 tháng và tệp đính
// kèm tab Thông báo quá FORUM_MEDIA_TTL_DAYS ngày. Chỉ admin có quyền xoá (RLS),
// nên người dùng thường bỏ qua để tránh lỗi 403 vô hại.
import { useEffect } from 'react';
import { supabase } from '../lib/supabase';
import { FEEDBACK_FILE_TTL_DAYS, FORUM_MEDIA_TTL_DAYS } from '../constants';

const START_DELAY_MS = 5000;      // đợi app tải xong rồi mới dọn
const LOG_RETENTION_MONTHS = 1;
const BATCH = 100;
const MAX_BATCHES = 40;

async function purgeOldLogs() {
  const cutoff = new Date();
  cutoff.setMonth(cutoff.getMonth() - LOG_RETENTION_MONTHS);
  let removed = 0;
  for (let i = 0; i < MAX_BATCHES; i++) {
    const { data, error } = await supabase
      .from('activity_logs')
      .select('id')
      .lt('timestamp', cutoff.toISOString())
      .limit(BATCH);
    if (error) throw error;
    if (!data?.length) break;
    const { error: delErr } = await supabase.from('activity_logs').delete().in('id', data.map((r) => r.id));
    if (delErr) throw delErr;
    removed += data.length;
    if (data.length < BATCH) break;
  }
  if (removed > 0) console.log(`🧹 Đã xoá ${removed} nhật ký hoạt động cũ hơn ${LOG_RETENTION_MONTHS} tháng.`);
}

// Chỉ xoá TỆP trong Storage, giữ nguyên tin nhắn; giao diện tự tính tuổi tin
// nhắn để hiện "tệp đã hết hạn". Xoá lại tệp đã xoá là vô hại nên chạy lại được.
async function purgeOldForumMedia() {
  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - FORUM_MEDIA_TTL_DAYS);
  const { data, error } = await supabase
    .from('forum_messages')
    .select('id, mediaPath, createdAt')
    .not('mediaPath', 'is', null)
    .lt('createdAt', cutoff.toISOString())
    .limit(500);
  if (error || !data?.length) return;
  const paths = data.map((m) => m.mediaPath as string).filter(Boolean);
  for (let i = 0; i < paths.length; i += BATCH) {
    await supabase.storage.from('forum-media').remove(paths.slice(i, i + BATCH));
  }
  console.log(`🧹 Đã xoá ${paths.length} tệp đính kèm quá ${FORUM_MEDIA_TTL_DAYS} ngày.`);
}

// Tệp đính kèm trong phần trả lời Góp ý: xoá tệp quá FEEDBACK_FILE_TTL_DAYS ngày (giữ phản hồi).
async function purgeOldFeedbackFiles() {
  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - FEEDBACK_FILE_TTL_DAYS);
  const { data, error } = await supabase
    .from('feedback_replies')
    .select('id, mediaPath')
    .not('mediaPath', 'is', null)
    .lt('createdAt', cutoff.toISOString())
    .limit(500);
  if (error || !data?.length) return;
  const paths = data.map((m) => m.mediaPath as string).filter(Boolean);
  for (let i = 0; i < paths.length; i += BATCH) {
    await supabase.storage.from('forum-media').remove(paths.slice(i, i + BATCH));
  }
  console.log(`🧹 Đã xoá ${paths.length} tệp góp ý quá ${FEEDBACK_FILE_TTL_DAYS} ngày.`);
}

export function useAdminCleanup(enabled: boolean) {
  useEffect(() => {
    if (!enabled) return;
    const timer = setTimeout(async () => {
      try {
        await purgeOldLogs();
        await purgeOldForumMedia();
        await purgeOldFeedbackFiles();
      } catch (error) {
        console.error('Lỗi khi dọn dẹp dữ liệu cũ:', error);
      }
    }, START_DELAY_MS);
    return () => clearTimeout(timer);
  }, [enabled]);
}
