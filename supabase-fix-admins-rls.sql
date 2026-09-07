-- =====================================================================
--  BẮT BUỘC CHẠY TRƯỚC khi bật tính năng "admin đặt lại mật khẩu".
--
--  Lỗi: bảng public.admins KHÔNG bật RLS → mọi tài khoản đã đăng nhập đều
--  ghi được, tức tự thêm mình vào để thành admin. Đã kiểm chứng thực tế:
--  tài khoản thường đọc được toàn bộ danh sách admin qua REST API.
--
--  Nếu chưa vá mà đã cho admin đổi mật khẩu người khác thì bất kỳ nhân
--  viên nào cũng có thể tự lên admin rồi đổi mật khẩu của admin thật.
--  Chạy trong: Supabase → SQL Editor.
-- =====================================================================

alter table public.admins enable row level security;

-- Đọc: người đã đăng nhập được đọc (App.tsx cần đọc để biết ai là admin).
drop policy if exists admins_read on public.admins;
create policy admins_read on public.admins
  for select to authenticated using (true);

-- CỐ Ý KHÔNG có policy ghi: thêm/bớt admin phải làm trong Supabase Dashboard
-- hoặc qua Edge Function dùng service_role. Việc này sẽ làm màn hình
-- "Quản lý admin" trong app không thêm/xoá được nữa — đúng như thiết kế.
drop policy if exists admins_write on public.admins;

revoke all on public.admins from anon;

-- Kiểm tra lại danh sách admin xem có dòng lạ do lỗ hổng để lại không:
--   select * from public.admins order by email;
