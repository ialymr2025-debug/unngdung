-- =====================================================================
--  THÔNG BÁO: GHI NHẬN AI ĐÃ XEM TIN NHẮN
--  Người gửi thấy được số người đã xem và danh sách tên.
--  Chạy trong: Supabase → SQL Editor. An toàn khi chạy lại nhiều lần.
-- =====================================================================

create table if not exists public.forum_message_reads (
  id           uuid primary key default gen_random_uuid(),
  message_id   uuid not null references public.forum_messages(id) on delete cascade,
  "userId"     uuid not null,
  "userName"   text,
  "readAt"     timestamptz default now(),
  unique (message_id, "userId")          -- mỗi người chỉ ghi 1 lần cho 1 tin
);

create index if not exists forum_reads_msg_idx on public.forum_message_reads(message_id);

alter table public.forum_message_reads enable row level security;

-- Đọc: mọi người đăng nhập. Cần thiết để NGƯỜI GỬI xem được ai đã đọc tin
-- của mình. Bảng chỉ chứa tên + thời điểm xem, không có nội dung nhạy cảm.
drop policy if exists reads_read on public.forum_message_reads;
create policy reads_read on public.forum_message_reads
  for select to authenticated using (true);

-- Ghi: chỉ được đánh dấu CHÍNH MÌNH đã đọc, không thay mặt người khác.
drop policy if exists reads_insert on public.forum_message_reads;
create policy reads_insert on public.forum_message_reads
  for insert to authenticated with check ("userId" = auth.uid());

-- Cố ý KHÔNG có policy update/delete: dấu đã đọc là bất biến, không ai xoá
-- được vết đã xem của mình.

-- Bật realtime để số lượt xem cập nhật ngay không cần tải lại trang.
do $$
begin
  begin
    execute 'alter publication supabase_realtime add table public.forum_message_reads';
  exception when duplicate_object then null;
  end;
end $$;
