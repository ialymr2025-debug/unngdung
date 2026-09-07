-- =====================================================================
--  DIỄN ĐÀN: ẢNH + VIDEO NGẮN (chỉ người đăng nhập xem)
--  Chạy trong Supabase → SQL Editor.
-- =====================================================================

-- 1) Cột lưu media trên tin nhắn ------------------------------------------------
alter table public.forum_messages add column if not exists "mediaPath" text;
alter table public.forum_messages add column if not exists "mediaType" text;   -- 'image' | 'video'
-- Cho phép tin CHỈ có media (text trống):
alter table public.forum_messages drop constraint if exists forum_messages_text_check;
alter table public.forum_messages alter column text drop not null;
alter table public.forum_messages drop constraint if exists forum_messages_text_len;
alter table public.forum_messages add constraint forum_messages_text_len
  check (text is null or char_length(text) <= 4000);

-- 2) Bucket Storage riêng tư ----------------------------------------------------
insert into storage.buckets (id, name, public)
values ('forum-media', 'forum-media', false)
on conflict (id) do nothing;

-- 3) Chính sách truy cập Storage (chỉ tài khoản đã đăng nhập) --------------------
-- Đọc: cần cho việc tạo signed URL để xem ảnh/video.
drop policy if exists forum_media_read   on storage.objects;
create policy forum_media_read   on storage.objects
  for select to authenticated using (bucket_id = 'forum-media');

-- Tải lên: người đăng nhập được upload vào thư mục mang chính uid của mình
-- (path bắt đầu bằng "<uid>/...").
drop policy if exists forum_media_insert on storage.objects;
create policy forum_media_insert on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'forum-media'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

-- Xoá: chủ tệp hoặc admin (để xoá tin nhắn kèm tệp).
drop policy if exists forum_media_delete on storage.objects;
create policy forum_media_delete on storage.objects
  for delete to authenticated using (
    bucket_id = 'forum-media'
    and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin())
  );
