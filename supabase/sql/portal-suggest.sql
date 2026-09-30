-- Gợi ý "Đề xuất" ở Cổng thông tin: mục con được mở gần đây nhất (mọi người dùng).
-- Mỗi (đầu mục, liên kết) giữ 1 dòng, cập nhật thời điểm mở mới nhất.
-- Không lưu ai đã mở → không lộ thông tin cá nhân.
create table if not exists public.portal_recent (
  card_id    text not null check (char_length(card_id) between 1 and 64),
  href       text not null check (href ~* '^https?://' and char_length(href) <= 1000),
  label      text not null default '' check (char_length(label) <= 120),
  clicked_at timestamptz not null default now(),
  primary key (card_id, href)
);

alter table public.portal_recent enable row level security;

drop policy if exists "portal_recent read" on public.portal_recent;
create policy "portal_recent read" on public.portal_recent
  for select to authenticated using (true);

drop policy if exists "portal_recent insert" on public.portal_recent;
create policy "portal_recent insert" on public.portal_recent
  for insert to authenticated with check (true);

drop policy if exists "portal_recent update" on public.portal_recent;
create policy "portal_recent update" on public.portal_recent
  for update to authenticated using (true) with check (true);

create index if not exists portal_recent_time on public.portal_recent (clicked_at desc);
