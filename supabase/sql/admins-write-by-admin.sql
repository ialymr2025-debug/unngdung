-- =====================================================================
--  Cho phép màn hình "Quản lý quản trị viên" trong app cấp / thu hồi quyền.
--
--  fix-admins-rls.sql đã khoá ghi hoàn toàn bảng public.admins (vá lỗi mọi
--  tài khoản tự thêm mình làm admin). Bản này mở lại quyền ghi nhưng CHỈ
--  cho người đang là admin (public.is_admin(), security definer):
--    - Tài khoản thường vẫn không tự thêm/xoá được ai.
--    - Admin không tự thu hồi quyền của chính mình (tránh mất hết admin).
--  Chạy sau fix-admins-rls.sql, trong: Supabase → SQL Editor.
-- =====================================================================

alter table public.admins enable row level security;

drop policy if exists admins_insert_by_admin on public.admins;
create policy admins_insert_by_admin on public.admins
  for insert to authenticated
  with check (public.is_admin() and email = lower(trim(email)) and email like '%@%');

drop policy if exists admins_delete_by_admin on public.admins;
create policy admins_delete_by_admin on public.admins
  for delete to authenticated
  using (public.is_admin() and lower(email) <> lower(coalesce(auth.jwt() ->> 'email', '')));

grant insert, delete on public.admins to authenticated;
