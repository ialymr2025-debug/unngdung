-- =====================================================================
--  Thêm cột chức vụ cho tin nhắn diễn đàn.
--  Dùng để hiển thị "Tên · Chức vụ" (Quản đốc / Phó Quản Đốc); người không
--  có chức vụ (nhân viên) chỉ hiện tên. Chạy trong Supabase → SQL Editor.
-- =====================================================================
alter table public.forum_messages add column if not exists "userTitle" text;
