-- =====================================================================
--  GÓP Ý: CHUYỂN THÀNH THẢO LUẬN CHUNG
--  Trước đây góp ý là riêng tư (chỉ người tạo + admin đọc). Nay mọi tài
--  khoản đã đăng nhập đều xem và cùng tham gia trả lời được.
--  ⚠️ Toàn bộ góp ý CŨ cũng sẽ hiển thị cho mọi người.
--  Chạy trong: Supabase → SQL Editor.
-- =====================================================================

-- 1) Góp ý: ai đăng nhập cũng đọc được -------------------------------------
drop policy if exists fb_read on public.feedback_threads;
create policy fb_read on public.feedback_threads
  for select to authenticated using (true);

-- Sửa / xoá góp ý: CHỈ người tạo hoặc admin (giữ nguyên, ghi lại cho chắc)
drop policy if exists fb_update on public.feedback_threads;
create policy fb_update on public.feedback_threads
  for update to authenticated using ("authorId" = auth.uid() or public.is_admin());

drop policy if exists fb_delete on public.feedback_threads;
create policy fb_delete on public.feedback_threads
  for delete to authenticated using ("authorId" = auth.uid() or public.is_admin());

-- 2) Phản hồi: ai đăng nhập cũng đọc và trả lời được ------------------------
drop policy if exists reply_read on public.feedback_replies;
create policy reply_read on public.feedback_replies
  for select to authenticated using (true);

-- Xoá phản hồi: người viết phản hồi đó hoặc admin
drop policy if exists reply_delete on public.feedback_replies;
create policy reply_delete on public.feedback_replies
  for delete to authenticated using ("authorId" = auth.uid() or public.is_admin());

-- 3) Bổ sung cột còn thiếu của bảng phản hồi -------------------------------
--    Code vẫn gửi authorEmail + isAdmin nhưng bảng chưa có 2 cột này, khiến
--    MỌI lượt trả lời góp ý đều lỗi 400 (PGRST204). Thêm vào để sửa.
alter table public.feedback_replies add column if not exists "authorEmail" text;
alter table public.feedback_replies add column if not exists "isAdmin" boolean default false;

-- Chặn giả mạo: người thường không được tự gắn cờ isAdmin cho phản hồi.
drop policy if exists reply_insert on public.feedback_replies;
create policy reply_insert on public.feedback_replies
  for insert to authenticated with check (
    "authorId" = auth.uid()
    and ("isAdmin" is not true or public.is_admin())
  );
