-- =====================================================================
--  NHÓM THẢO LUẬN gắn vào một mục của Cổng thông tin (vd "1.7 › Chỉ đạo, trao đổi › LĐPX-Trưởng ca").
--
--  - Admin tạo nhóm, thêm / xoá thành viên (theo tên đăng nhập).
--  - CHỈ thành viên mới đọc và gửi được tin nhắn (admin không phải thành viên cũng không đọc được).
--  - Người không trong nhóm chỉ biết "ở mục này có nhóm kín" (hàm discussion_slots), không thấy nội dung.
--  Chạy trong: Supabase → SQL Editor (chạy lại nhiều lần không sao).
-- =====================================================================

create table if not exists public.discussion_groups (
  id          uuid primary key default gen_random_uuid(),
  slot        text not null unique check (char_length(slot) between 1 and 400),  -- vị trí trong cổng: "<id đầu mục>|<nhánh › mục>"
  name        text not null check (char_length(name) between 1 and 120),
  created_by  text,
  created_at  timestamptz not null default now()
);

create table if not exists public.discussion_members (
  group_id  uuid not null references public.discussion_groups(id) on delete cascade,
  email     text not null check (email = lower(email) and email like '%_@_%'),
  name      text check (name is null or char_length(name) <= 120),
  added_by  text,
  added_at  timestamptz not null default now(),
  primary key (group_id, email)
);

create table if not exists public.discussion_messages (
  id            uuid primary key default gen_random_uuid(),
  group_id      uuid not null references public.discussion_groups(id) on delete cascade,
  sender_id     uuid not null default auth.uid(),
  sender_email  text not null,
  sender_name   text check (sender_name is null or char_length(sender_name) <= 120),
  body          text not null check (char_length(btrim(body)) between 1 and 4000),
  created_at    timestamptz not null default now()
);
create index if not exists discussion_messages_group_time on public.discussion_messages (group_id, created_at desc);

-- Người đang đăng nhập có trong nhóm không (security definer để policy không tự gọi vòng).
create or replace function public.is_group_member(gid uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.discussion_members m
    where m.group_id = gid and m.email = lower(coalesce(auth.jwt() ->> 'email', ''))
  );
$$;

alter table public.discussion_groups   enable row level security;
alter table public.discussion_members  enable row level security;
alter table public.discussion_messages enable row level security;

-- Nhóm: thành viên hoặc admin thấy; chỉ admin tạo / sửa tên / xoá.
drop policy if exists dg_read on public.discussion_groups;
drop policy if exists dg_write on public.discussion_groups;
create policy dg_read  on public.discussion_groups for select to authenticated using (public.is_admin() or public.is_group_member(id));
create policy dg_write on public.discussion_groups for all    to authenticated using (public.is_admin()) with check (public.is_admin());

-- Thành viên: người trong nhóm xem được danh sách; chỉ admin thêm / xoá.
drop policy if exists dm_read on public.discussion_members;
drop policy if exists dm_insert on public.discussion_members;
drop policy if exists dm_delete on public.discussion_members;
create policy dm_read   on public.discussion_members for select to authenticated using (public.is_admin() or public.is_group_member(group_id));
create policy dm_insert on public.discussion_members for insert to authenticated with check (public.is_admin());
create policy dm_delete on public.discussion_members for delete to authenticated using (public.is_admin());

-- Tin nhắn: chỉ thành viên đọc / gửi; gửi đúng tên mình; xoá tin của mình (admin xoá được mọi tin). Không sửa.
drop policy if exists dmsg_read on public.discussion_messages;
drop policy if exists dmsg_insert on public.discussion_messages;
drop policy if exists dmsg_delete on public.discussion_messages;
create policy dmsg_read   on public.discussion_messages for select to authenticated using (public.is_group_member(group_id));
create policy dmsg_insert on public.discussion_messages for insert to authenticated
  with check (public.is_group_member(group_id) and sender_id = auth.uid()
              and lower(sender_email) = lower(coalesce(auth.jwt() ->> 'email', '')));
create policy dmsg_delete on public.discussion_messages for delete to authenticated
  using (sender_id = auth.uid() or public.is_admin());

revoke all on public.discussion_groups, public.discussion_members, public.discussion_messages from anon;
grant select, insert, update, delete on public.discussion_groups to authenticated;
grant select, insert, delete on public.discussion_members to authenticated;
grant select, insert, delete on public.discussion_messages to authenticated;

-- Tên / email người gửi lấy từ tài khoản đăng nhập, không tin giá trị trình duyệt gửi lên (chống giả tên).
create or replace function public.discussion_message_sender()
returns trigger language plpgsql security definer set search_path = public, auth as $$
begin
  select lower(u.email), coalesce(nullif(u.raw_user_meta_data ->> 'full_name', ''), split_part(u.email, '@', 1))
    into new.sender_email, new.sender_name
  from auth.users u where u.id = auth.uid();
  new.sender_id := auth.uid();
  new.created_at := now();
  return new;
end $$;
drop trigger if exists discussion_message_sender on public.discussion_messages;
create trigger discussion_message_sender before insert on public.discussion_messages
  for each row execute function public.discussion_message_sender();

-- Các mục cổng có nhóm (cho mọi người đăng nhập): tên nhóm, số thành viên và mình có trong nhóm không.
-- Không trả về tin nhắn hay danh sách thành viên.
create or replace function public.discussion_slots()
returns table (slot text, group_id uuid, name text, is_member boolean, member_count int)
language sql stable security definer set search_path = public as $$
  select g.slot, g.id, g.name, public.is_group_member(g.id),
         (select count(*)::int from public.discussion_members m where m.group_id = g.id)
  from public.discussion_groups g;
$$;
revoke all on function public.discussion_slots() from public, anon;
grant execute on function public.discussion_slots() to authenticated;

-- Danh bạ tài khoản (tên đăng nhập + họ tên + chức danh) để admin chọn người khi thêm vào nhóm.
create or replace function public.user_directory()
returns table (email text, full_name text, title text)
language plpgsql stable security definer set search_path = public, auth as $$
begin
  if not public.is_admin() then raise exception 'Chỉ admin được xem danh bạ'; end if;
  return query
    select u.email::text, (u.raw_user_meta_data ->> 'full_name')::text, (u.raw_user_meta_data ->> 'title')::text
    from auth.users u where u.email is not null order by u.email limit 2000;
end $$;
revoke all on function public.user_directory() from public, anon;
grant execute on function public.user_directory() to authenticated;

-- Báo tin nhắn mới tức thì (Realtime vẫn lọc theo RLS: chỉ thành viên nhận được).
do $$ begin
  alter publication supabase_realtime add table public.discussion_messages;
exception when duplicate_object then null; when undefined_object then null;
end $$;
