-- =====================================================================
--  THÔNG BÁO (diễn đàn): ĐÍNH KÈM ẢNH, VIDEO NGẮN VÀ TÀI LIỆU
--  Hỗ trợ: ảnh, video ngắn, Word (.doc/.docx), Excel (.xls/.xlsx), PDF.
--  Chỉ tài khoản đã đăng nhập mới xem/tải được (bucket riêng tư + link ký).
--  Chạy trong: Supabase → SQL Editor. An toàn khi chạy lại nhiều lần.
-- =====================================================================

-- 1) Cột lưu tệp đính kèm trên tin nhắn ---------------------------------------
alter table public.forum_messages add column if not exists "mediaPath" text;
alter table public.forum_messages add column if not exists "mediaType" text;   -- 'image' | 'video' | 'file'
alter table public.forum_messages add column if not exists "mediaName" text;   -- tên tệp gốc để hiển thị và tải về
alter table public.forum_messages add column if not exists "mediaSize" bigint; -- byte, để hiển thị dung lượng

-- Cho phép tin nhắn CHỈ có tệp (không có chữ)
alter table public.forum_messages drop constraint if exists forum_messages_text_check;
alter table public.forum_messages alter column text drop not null;
alter table public.forum_messages drop constraint if exists forum_messages_text_len;
alter table public.forum_messages add constraint forum_messages_text_len
  check (text is null or char_length(text) <= 4000);

-- 2) Bucket Storage riêng tư --------------------------------------------------
insert into storage.buckets (id, name, public)
values ('forum-media', 'forum-media', false)
on conflict (id) do nothing;

-- 3) Quyền truy cập Storage (chỉ người đã đăng nhập) --------------------------
-- Đọc: cần để tạo link có chữ ký khi xem ảnh/video hoặc tải tài liệu.
drop policy if exists forum_media_read on storage.objects;
create policy forum_media_read on storage.objects
  for select to authenticated using (bucket_id = 'forum-media');

-- Tải lên: mỗi người chỉ được ghi vào thư mục mang chính uid của mình.
drop policy if exists forum_media_insert on storage.objects;
create policy forum_media_insert on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'forum-media'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

-- Xoá: chủ tệp hoặc admin (dùng khi xoá tin nhắn kèm tệp).
drop policy if exists forum_media_delete on storage.objects;
create policy forum_media_delete on storage.objects
  for delete to authenticated using (
    bucket_id = 'forum-media'
    and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin())
  );
