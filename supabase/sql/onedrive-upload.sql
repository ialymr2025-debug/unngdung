-- Nút "Tải lên" ở Cổng thông tin: lưu file thẳng vào OneDrive qua một tài khoản
-- Microsoft do admin kết nối một lần (server/routes/onedrive.ts).
-- Bảng chỉ máy chủ đọc/ghi bằng SUPABASE_SERVICE_ROLE_KEY: bật RLS và KHÔNG tạo
-- policy nào → người dùng (anon/authenticated) không đọc được refresh token.
create table if not exists public.onedrive_connection (
  id             text primary key default 'main' check (id = 'main'),
  account        text not null,
  refresh_token  text not null,
  connected_by   text,
  updated_at     timestamptz not null default now()
);

alter table public.onedrive_connection enable row level security;
revoke all on public.onedrive_connection from anon, authenticated;
