-- =====================================================================
--  CHỐNG DÒ MẬT KHẨU: ĐẾM SỐ LẦN NHẬP SAI Ở PHÍA MÁY CHỦ
--  Sai 5 lần liên tiếp thì khoá 10 phút, tính riêng cho từng tên đăng nhập.
--
--  Vì sao phải có bảng này?
--  Bộ đếm để trong trình duyệt thì người biết kỹ thuật xoá bộ nhớ trình
--  duyệt là dò tiếp được. Bảng này nằm trên máy chủ nên xoá gì ở máy cá
--  nhân cũng không ảnh hưởng.
--
--  Chạy trong: Supabase → SQL Editor. An toàn khi chạy lại nhiều lần.
-- =====================================================================

create table if not exists public.login_attempts (
  username     text primary key,             -- tên đăng nhập, đã hạ chữ thường
  fails        integer not null default 0,   -- số lần sai liên tiếp
  locked_until timestamptz,                  -- khoá tới thời điểm này
  updated_at   timestamptz not null default now()
);

alter table public.login_attempts enable row level security;

-- CỐ Ý KHÔNG TẠO POLICY NÀO.
-- Bật RLS mà không có policy nghĩa là mọi truy cập từ ứng dụng (anon và cả
-- người đã đăng nhập) đều bị chặn. Chỉ Edge Function dùng service_role mới
-- đọc/ghi được — nhờ đó không ai tự xoá bộ đếm của mình để dò tiếp.

-- Dọn các bản ghi cũ đã hết khoá và không còn lần sai nào (gọi khi cần).
create or replace function public.prune_login_attempts()
returns void
language sql
security definer
set search_path = public
as $$
  delete from public.login_attempts
  where updated_at < now() - interval '1 day'
    and (locked_until is null or locked_until < now());
$$;
