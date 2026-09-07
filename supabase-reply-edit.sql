-- =====================================================================
--  PHẢN HỒI GÓP Ý: cho phép người viết SỬA và XOÁ phản hồi của mình
--  Chạy trong: Supabase → SQL Editor.
-- =====================================================================

-- Cột ghi nhận thời điểm sửa (để hiển thị nhãn "đã sửa").
alter table public.feedback_replies add column if not exists "updatedAt" timestamptz;

-- SỬA: chỉ chính người viết phản hồi đó.
-- Cố ý KHÔNG cho admin sửa phản hồi của người khác — sửa lời người khác mà vẫn
-- để tên họ là chuyện không nên. Admin cần can thiệp thì đã có quyền xoá.
-- with check khoá "authorId" để không đổi chủ sở hữu, và chặn tự gắn cờ isAdmin.
drop policy if exists reply_update on public.feedback_replies;
create policy reply_update on public.feedback_replies
  for update to authenticated
  using ("authorId" = auth.uid())
  with check (
    "authorId" = auth.uid()
    and ("isAdmin" is not true or public.is_admin())
  );

-- XOÁ: đã có sẵn từ trước (tác giả phản hồi hoặc admin) — ghi lại cho chắc.
drop policy if exists reply_delete on public.feedback_replies;
create policy reply_delete on public.feedback_replies
  for delete to authenticated
  using ("authorId" = auth.uid() or public.is_admin());
