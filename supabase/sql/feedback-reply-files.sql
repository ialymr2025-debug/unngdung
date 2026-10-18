-- =====================================================================
--  GÓP Ý: ĐÍNH KÈM TÀI LIỆU (Word, Excel, PDF) TRONG PHẦN TRẢ LỜI
--  Dùng chung bucket riêng tư 'forum-media' (đã tạo trong forum-media.sql),
--  tệp nằm trong thư mục <uid>/feedback/… nên quyền tải lên/xoá giữ nguyên.
--  Tệp góp ý tự xoá sau 20 ngày (FEEDBACK_FILE_TTL_DAYS, do admin dọn khi mở app).
--  Chạy trong: Supabase → SQL Editor. An toàn khi chạy lại nhiều lần.
-- =====================================================================

alter table public.feedback_replies add column if not exists "mediaPath" text;
alter table public.feedback_replies add column if not exists "mediaName" text;   -- tên tệp gốc
alter table public.feedback_replies add column if not exists "mediaSize" bigint; -- byte

-- Cho phép phản hồi CHỈ có tệp (không có chữ)
alter table public.feedback_replies drop constraint if exists feedback_replies_text_check;
alter table public.feedback_replies alter column text drop not null;
alter table public.feedback_replies drop constraint if exists feedback_replies_text_len;
alter table public.feedback_replies add constraint feedback_replies_text_len
  check (text is null or char_length(text) <= 4000);
alter table public.feedback_replies drop constraint if exists feedback_replies_has_body;
alter table public.feedback_replies add constraint feedback_replies_has_body
  check (coalesce(char_length(text), 0) > 0 or "mediaPath" is not null);
