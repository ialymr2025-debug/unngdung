-- =====================================================================
--  NHÓM THẢO LUẬN: ĐẾM TIN CHƯA ĐỌC (báo cho thành viên khi có người nhắn)
--  Chạy SAU discussion-groups.sql, trong Supabase → SQL Editor (chạy lại nhiều lần không sao).
--  Mốc "đã đọc" lưu trên máy chủ để đồng bộ giữa máy tính và điện thoại.
-- =====================================================================

create table if not exists public.discussion_reads (
  group_id      uuid not null references public.discussion_groups(id) on delete cascade,
  email         text not null,
  last_read_at  timestamptz not null default now(),
  primary key (group_id, email)
);
alter table public.discussion_reads enable row level security;
revoke all on public.discussion_reads from anon;
-- Mỗi người chỉ thấy mốc đọc của chính mình (ghi qua hàm mark_discussion_read bên dưới).
drop policy if exists dr_read on public.discussion_reads;
create policy dr_read on public.discussion_reads for select to authenticated
  using (email = lower(coalesce(auth.jwt() ->> 'email', '')));
grant select on public.discussion_reads to authenticated;

-- Đánh dấu đã đọc hết nhóm (chỉ thành viên).
create or replace function public.mark_discussion_read(gid uuid)
returns void language plpgsql security definer set search_path = public as $$
declare me text := lower(coalesce(auth.jwt() ->> 'email', ''));
begin
  if not public.is_group_member(gid) then return; end if;
  insert into public.discussion_reads (group_id, email, last_read_at) values (gid, me, now())
  on conflict (group_id, email) do update set last_read_at = excluded.last_read_at;
end $$;
revoke all on function public.mark_discussion_read(uuid) from public, anon;
grant execute on function public.mark_discussion_read(uuid) to authenticated;

-- Các nhóm mình là thành viên: số tin chưa đọc (của người khác) + tin mới nhất để xem nhanh.
-- Chưa đọc lần nào thì tính từ lúc được thêm vào nhóm.
create or replace function public.discussion_unread()
returns table (group_id uuid, slot text, name text, unread int, last_at timestamptz, last_sender text, last_body text, last_file text)
language sql stable security definer set search_path = public as $$
  with me as (select lower(coalesce(auth.jwt() ->> 'email', '')) as email, auth.uid() as uid),
  mine as (
    select g.id, g.slot, g.name, coalesce(r.last_read_at, m.added_at) as since
    from public.discussion_members m
    join me on m.email = me.email
    join public.discussion_groups g on g.id = m.group_id
    left join public.discussion_reads r on r.group_id = g.id and r.email = me.email
  )
  select mine.id, mine.slot, mine.name,
    (select count(*)::int from public.discussion_messages x, me
      where x.group_id = mine.id and x.created_at > mine.since and x.sender_id <> me.uid),
    l.created_at, l.sender_name, left(l.body, 140), l.file_name
  from mine
  left join lateral (
    select x.created_at, x.sender_name, x.body, x.file_name from public.discussion_messages x
    where x.group_id = mine.id order by x.created_at desc limit 1
  ) l on true;
$$;
revoke all on function public.discussion_unread() from public, anon;
grant execute on function public.discussion_unread() to authenticated;
