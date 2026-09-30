-- =====================================================================
--  THÔNG BÁO: GHI NHỚ "ĐÃ XEM" TRÊN MÁY CHỦ
--
--  Trước đây mốc "đã xem" chỉ lưu trong trình duyệt, nên đăng nhập trên
--  máy khác / điện thoại / sau khi xoá dữ liệu trình duyệt thì các thông
--  báo cũ lại hiện như chưa xem. Bảng này lưu mốc theo từng tài khoản để
--  mọi thiết bị dùng chung.
--
--  Chạy trong: Supabase → SQL Editor. An toàn khi chạy lại nhiều lần.
-- =====================================================================

create table if not exists public.notification_seen (
  "userId"      uuid primary key default auth.uid(),
  seen_forum    timestamptz,   -- lần cuối xem tab Thông báo
  seen_feedback timestamptz,   -- lần cuối xem tab Góp ý
  seen_survey   timestamptz,   -- lần cuối xem tab Khảo sát
  updated_at    timestamptz not null default now()
);

alter table public.notification_seen enable row level security;

-- Mỗi người chỉ đọc/ghi đúng dòng của chính mình.
drop policy if exists seen_select on public.notification_seen;
create policy seen_select on public.notification_seen
  for select to authenticated using ("userId" = auth.uid());

drop policy if exists seen_insert on public.notification_seen;
create policy seen_insert on public.notification_seen
  for insert to authenticated with check ("userId" = auth.uid());

drop policy if exists seen_update on public.notification_seen;
create policy seen_update on public.notification_seen
  for update to authenticated
  using ("userId" = auth.uid())
  with check ("userId" = auth.uid());

-- Không có policy delete: không cần xoá.
revoke all on public.notification_seen from anon;
