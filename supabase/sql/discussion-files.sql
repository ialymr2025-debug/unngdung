-- =====================================================================
--  NHÓM THẢO LUẬN: GỬI ẢNH VÀ TỆP ĐÍNH KÈM
--  Chạy SAU discussion-groups.sql, trong Supabase → SQL Editor (chạy lại nhiều lần không sao).
--
--  - Tệp nằm trong bucket RIÊNG TƯ "discussion-files", đường dẫn: <id nhóm>/<id người gửi>/<tên ngẫu nhiên>.
--  - Chỉ thành viên của nhóm mới tải lên / xem / tải về được (link có chữ ký, hết hạn sau 1 giờ).
--  - Người gửi chỉ ghi vào thư mục của chính mình; xoá: người gửi hoặc admin.
-- =====================================================================

-- 1) Cột đính kèm trên tin nhắn; tin có thể chỉ có tệp (không chữ)
alter table public.discussion_messages add column if not exists file_path text;
alter table public.discussion_messages add column if not exists file_name text;
alter table public.discussion_messages add column if not exists file_type text;   -- 'image' | 'file'
alter table public.discussion_messages add column if not exists file_size bigint;
alter table public.discussion_messages alter column body drop not null;
alter table public.discussion_messages drop constraint if exists discussion_messages_body_check;
alter table public.discussion_messages drop constraint if exists discussion_messages_content;
alter table public.discussion_messages add constraint discussion_messages_content check (
  (body is null or char_length(body) <= 4000)
  and (char_length(btrim(coalesce(body, ''))) > 0 or file_path is not null)
  and (file_type is null or file_type in ('image', 'file'))
  and (file_name is null or char_length(file_name) <= 200)
  and (file_size is null or file_size between 1 and 26214400)
);

-- Tệp phải nằm trong thư mục <nhóm>/<người gửi>/ của chính tin nhắn đó
drop policy if exists dmsg_insert on public.discussion_messages;
create policy dmsg_insert on public.discussion_messages for insert to authenticated
  with check (
    public.is_group_member(group_id) and sender_id = auth.uid()
    and lower(sender_email) = lower(coalesce(auth.jwt() ->> 'email', ''))
    and (file_path is null or file_path like group_id::text || '/' || auth.uid()::text || '/%')
  );

-- 2) Bucket riêng tư, tối đa 25 MB/tệp
insert into storage.buckets (id, name, public, file_size_limit)
values ('discussion-files', 'discussion-files', false, 26214400)
on conflict (id) do update set public = false, file_size_limit = 26214400;

-- Thành viên của nhóm ghi trong phần đầu đường dẫn? (đường dẫn sai dạng -> false, không báo lỗi)
create or replace function public.is_group_member_path(p text)
returns boolean language plpgsql stable security definer set search_path = public as $$
declare gid uuid;
begin
  begin gid := split_part(p, '/', 1)::uuid; exception when others then return false; end;
  return public.is_group_member(gid);
end $$;

-- 3) Quyền trên Storage
drop policy if exists discussion_files_read on storage.objects;
create policy discussion_files_read on storage.objects for select to authenticated
  using (bucket_id = 'discussion-files' and public.is_group_member_path(name));

drop policy if exists discussion_files_insert on storage.objects;
create policy discussion_files_insert on storage.objects for insert to authenticated
  with check (
    bucket_id = 'discussion-files'
    and public.is_group_member_path(name)
    and split_part(name, '/', 2) = auth.uid()::text
  );

drop policy if exists discussion_files_delete on storage.objects;
create policy discussion_files_delete on storage.objects for delete to authenticated
  using (bucket_id = 'discussion-files' and (split_part(name, '/', 2) = auth.uid()::text or public.is_admin()));
