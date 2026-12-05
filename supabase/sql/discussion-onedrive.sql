-- =====================================================================
--  NHÓM THẢO LUẬN: TỆP ĐÍNH KÈM LƯU TRÊN ONEDRIVE
--  Chạy SAU discussion-files.sql, trong Supabase → SQL Editor (chạy lại nhiều lần không sao).
--
--  Tệp mới được máy chủ đưa vào OneDrive "41. Dung Chung VHIALY/Thảo luận/<nhóm>/<tháng>",
--  tin nhắn lưu file_path = 'od:<id tệp OneDrive>'. Máy chủ chỉ trả link cho thành viên nhóm và
--  kiểm tra tệp nằm đúng thư mục của nhóm, nên tin nhắn không thể trỏ sang tệp OneDrive khác.
-- =====================================================================

-- Tối đa 100 MB/tệp
alter table public.discussion_messages drop constraint if exists discussion_messages_content;
alter table public.discussion_messages add constraint discussion_messages_content check (
  (body is null or char_length(body) <= 4000)
  and (char_length(btrim(coalesce(body, ''))) > 0 or file_path is not null)
  and (file_type is null or file_type in ('image', 'file'))
  and (file_name is null or char_length(file_name) <= 200)
  and (file_size is null or file_size between 1 and 104857600)
  and (file_path is null or char_length(file_path) <= 300)
);

-- Cho phép đường dẫn OneDrive 'od:<id>' (tệp cũ trong bucket Supabase vẫn theo quy tắc cũ)
drop policy if exists dmsg_insert on public.discussion_messages;
create policy dmsg_insert on public.discussion_messages for insert to authenticated
  with check (
    public.is_group_member(group_id) and sender_id = auth.uid()
    and lower(sender_email) = lower(coalesce(auth.jwt() ->> 'email', ''))
    and (
      file_path is null
      or file_path ~ '^od:[A-Za-z0-9!._-]{5,200}$'
      or file_path like group_id::text || '/' || auth.uid()::text || '/%'
    )
  );
