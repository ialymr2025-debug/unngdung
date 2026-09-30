-- =====================================================================
--  SCHEMA + RLS cho ứng dụng CDE (migrate từ Firebase/Firestore)
--  Chạy toàn bộ file này trong: Supabase Dashboard → SQL Editor → New query
--  An toàn để chạy lại (idempotent).
--
--  Tên cột dùng "camelCase" trong dấu ngoặc kép để KHỚP CHÍNH XÁC với
--  key mà code cũ đang đọc/ghi (doc.data()), nhờ đó lớp shim không phải
--  ánh xạ tên trường.
-- =====================================================================

-- ---------- Bảng admin (thay cho ADMIN_EMAILS trong code) ----------
create table if not exists public.admins (
  email text primary key
);

insert into public.admins (email) values
  ('hoaibaole2k00@gmail.com'),
  ('hoaibaole123@gmail.com'),
  ('hungvu059@gmail.com')
on conflict (email) do nothing;

-- Helper: người dùng hiện tại có phải admin không (dựa trên email trong JWT)
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.admins a
    where lower(a.email) = lower(coalesce(auth.jwt() ->> 'email', ''))
  );
$$;

-- =====================================================================
--  PORTAL ITEMS  (cổng thông tin — cấu trúc lồng nhau lưu trong jsonb)
-- =====================================================================
create table if not exists public.portal_items (
  id          uuid primary key default gen_random_uuid(),
  category    text not null check (category in ('qt','vh','at','kt','tc')),  -- 5 nhóm, xem supabase/sql/portal-5-tabs.sql
  num         text,
  title       text,
  badge       text,
  href        text,
  color       text check (color in ('red','grn','blu')),
  "order"     integer default 0,
  "subItems"  jsonb default '[]'::jsonb,
  "updatedAt" timestamptz default now()
);

alter table public.portal_items enable row level security;

drop policy if exists portal_read   on public.portal_items;
drop policy if exists portal_write  on public.portal_items;
create policy portal_read  on public.portal_items
  for select to authenticated using (true);
create policy portal_write on public.portal_items
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- =====================================================================
--  SETTINGS  (vd: settings/onedrive)
-- =====================================================================
create table if not exists public.settings (
  id          text primary key,
  url         text,
  "updatedAt" timestamptz default now()
);

alter table public.settings enable row level security;

drop policy if exists settings_read  on public.settings;
drop policy if exists settings_write on public.settings;
create policy settings_read  on public.settings
  for select to authenticated using (true);
create policy settings_write on public.settings
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- =====================================================================
--  ACTIVITY LOGS  (nhật ký hoạt động — chỉ admin đọc)
-- =====================================================================
create table if not exists public.activity_logs (
  id          uuid primary key default gen_random_uuid(),
  "userId"    uuid,
  "userEmail" text,
  "userName"  text,
  action      text,
  details     text,
  timestamp   timestamptz default now()
);

alter table public.activity_logs enable row level security;

drop policy if exists logs_read   on public.activity_logs;
drop policy if exists logs_insert on public.activity_logs;
drop policy if exists logs_delete on public.activity_logs;
-- Đọc: CHỈ admin. Việc ghi log của người dùng thường không cần quyền đọc vì
-- logActivity ghi trực tiếp không đọc-lại row (xem App.tsx – insert không .select).
create policy logs_read   on public.activity_logs
  for select to authenticated using (public.is_admin());
create policy logs_insert on public.activity_logs
  for insert to authenticated with check ("userId" = auth.uid());
create policy logs_delete on public.activity_logs
  for delete to authenticated using (public.is_admin());
-- (không có policy update → cấm sửa)

-- =====================================================================
--  FORUM MESSAGES  (diễn đàn — người đã đăng nhập đọc/gửi)
-- =====================================================================
create table if not exists public.forum_messages (
  id          uuid primary key default gen_random_uuid(),
  text        text check (text is null or char_length(text) <= 4000),  -- có thể trống nếu chỉ gửi media
  "userId"    uuid not null,
  "userName"  text,
  "userEmail" text,
  "userTitle" text,              -- Chức vụ tại thời điểm gửi (để hiển thị "Tên · Chức vụ")
  "mediaPath" text,              -- Đường dẫn tệp ảnh/video trong Storage (bucket forum-media)
  "mediaType" text,              -- 'image' | 'video' | 'file'
  "mediaName" text,              -- tên tệp gốc (tài liệu)
  "mediaSize" bigint,            -- dung lượng tệp (byte)
  "createdAt" timestamptz default now()
);
-- Bổ sung cột cho DB đã tạo trước đó (idempotent).
alter table public.forum_messages add column if not exists "userTitle" text;
alter table public.forum_messages add column if not exists "mediaPath" text;
alter table public.forum_messages add column if not exists "mediaType" text;
alter table public.forum_messages add column if not exists "mediaName" text;
alter table public.forum_messages add column if not exists "mediaSize" bigint;
-- Cho phép tin nhắn CHỈ có media (không có chữ): nới ràng buộc độ dài text.
alter table public.forum_messages drop constraint if exists forum_messages_text_check;
alter table public.forum_messages alter column text drop not null;
alter table public.forum_messages add constraint forum_messages_text_len
  check (text is null or char_length(text) <= 4000);

alter table public.forum_messages enable row level security;

drop policy if exists forum_read   on public.forum_messages;
drop policy if exists forum_insert on public.forum_messages;
drop policy if exists forum_delete on public.forum_messages;
create policy forum_read   on public.forum_messages
  for select to authenticated using (true);
create policy forum_insert on public.forum_messages
  for insert to authenticated with check ("userId" = auth.uid());
create policy forum_delete on public.forum_messages
  for delete to authenticated using ("userId" = auth.uid() or public.is_admin());
-- (không có policy update → tin nhắn bất biến)

-- =====================================================================
--  FEEDBACK THREADS  (góp ý: mọi người đọc & cùng trả lời; sửa/xoá = tác giả hoặc admin)
-- =====================================================================
create table if not exists public.feedback_threads (
  id           uuid primary key default gen_random_uuid(),
  title        text check (char_length(title) between 1 and 200),
  content      text check (char_length(content) between 1 and 8000),
  category     text,
  "authorId"   uuid not null,
  "authorName" text,
  "authorEmail" text,
  status       text default 'open' check (status in ('open','answered','closed')),
  "createdAt"  timestamptz default now(),
  "updatedAt"  timestamptz
);

alter table public.feedback_threads enable row level security;

drop policy if exists fb_read   on public.feedback_threads;
drop policy if exists fb_insert on public.feedback_threads;
drop policy if exists fb_update on public.feedback_threads;
drop policy if exists fb_delete on public.feedback_threads;
create policy fb_read   on public.feedback_threads
  for select to authenticated using (true);   -- thảo luận chung: ai đăng nhập cũng đọc
create policy fb_insert on public.feedback_threads
  for insert to authenticated with check ("authorId" = auth.uid() and status = 'open');
create policy fb_update on public.feedback_threads
  for update to authenticated using ("authorId" = auth.uid() or public.is_admin());
create policy fb_delete on public.feedback_threads
  for delete to authenticated using ("authorId" = auth.uid() or public.is_admin());

-- =====================================================================
--  FEEDBACK REPLIES  (phản hồi trong một góp ý — thay subcollection)
-- =====================================================================
create table if not exists public.feedback_replies (
  id           uuid primary key default gen_random_uuid(),
  thread_id    uuid not null references public.feedback_threads(id) on delete cascade,
  text         text not null check (char_length(text) between 1 and 4000),
  "authorId"   uuid not null,
  "authorName" text,
  "authorEmail" text,
  "isAdmin"    boolean default false,
  "createdAt"  timestamptz default now(),
  "updatedAt"  timestamptz
);
alter table public.feedback_replies add column if not exists "updatedAt" timestamptz;
-- Bổ sung cột cho DB đã tạo trước đó (idempotent).
alter table public.feedback_replies add column if not exists "authorEmail" text;
alter table public.feedback_replies add column if not exists "isAdmin" boolean default false;

create index if not exists feedback_replies_thread_idx on public.feedback_replies(thread_id);

alter table public.feedback_replies enable row level security;

drop policy if exists reply_read   on public.feedback_replies;
drop policy if exists reply_insert on public.feedback_replies;
create policy reply_read on public.feedback_replies
  for select to authenticated using (true);
create policy reply_insert on public.feedback_replies
  for insert to authenticated with check (
    "authorId" = auth.uid()
    and ("isAdmin" is not true or public.is_admin())   -- chặn giả mạo cờ quản trị
  );
drop policy if exists reply_delete on public.feedback_replies;
create policy reply_delete on public.feedback_replies
  for delete to authenticated using ("authorId" = auth.uid() or public.is_admin());
-- SỬA: chỉ chính người viết. Admin không sửa lời người khác (chỉ được xoá).
drop policy if exists reply_update on public.feedback_replies;
create policy reply_update on public.feedback_replies
  for update to authenticated
  using ("authorId" = auth.uid())
  with check (
    "authorId" = auth.uid()
    and ("isAdmin" is not true or public.is_admin())
  );

-- =====================================================================
--  SURVEYS  (khảo sát: câu hỏi Có/Không + trả lời tự do — chỉ admin tạo)
-- =====================================================================
create table if not exists public.surveys (
  id             uuid primary key default gen_random_uuid(),
  title          text check (char_length(title) between 1 and 200),
  description    text,
  questions      jsonb default '[]'::jsonb,  -- [{ id, text, type: 'yesno'|'text' }]
  status         text default 'open' check (status in ('open','closed')),
  "createdBy"    uuid not null,
  "createdByName" text,
  "createdAt"    timestamptz default now(),
  "updatedAt"    timestamptz,
  "closedAt"     timestamptz
);

alter table public.surveys enable row level security;

drop policy if exists survey_read   on public.surveys;
drop policy if exists survey_write  on public.surveys;
create policy survey_read  on public.surveys
  for select to authenticated using (true);
create policy survey_write on public.surveys
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- Câu trả lời (mỗi người 1 phiếu / 1 khảo sát)
create table if not exists public.survey_responses (
  id          uuid primary key default gen_random_uuid(),
  "surveyId"  uuid not null references public.surveys(id) on delete cascade,
  "userId"    uuid not null,
  "userName"  text,
  "userEmail" text,
  answers     jsonb default '{}'::jsonb,  -- { [questionId]: 'yes'|'no'|'<văn bản>' }
  "createdAt" timestamptz default now(),
  "updatedAt" timestamptz,
  unique ("surveyId", "userId")
);

create index if not exists survey_responses_survey_idx on public.survey_responses("surveyId");

alter table public.survey_responses enable row level security;

drop policy if exists sr_read   on public.survey_responses;
drop policy if exists sr_insert on public.survey_responses;
drop policy if exists sr_update on public.survey_responses;
drop policy if exists sr_delete on public.survey_responses;
create policy sr_read on public.survey_responses
  for select to authenticated using ("userId" = auth.uid() or public.is_admin());
create policy sr_insert on public.survey_responses
  for insert to authenticated with check (
    "userId" = auth.uid() and exists (
      select 1 from public.surveys s where s.id = "surveyId" and s.status = 'open'
    )
  );
create policy sr_update on public.survey_responses
  for update to authenticated using ("userId" = auth.uid()) with check (
    "userId" = auth.uid() and exists (
      select 1 from public.surveys s where s.id = "surveyId" and s.status = 'open'
    )
  );
create policy sr_delete on public.survey_responses
  for delete to authenticated using ("userId" = auth.uid() or public.is_admin());

-- =====================================================================
--  REALTIME  (bật thay đổi realtime cho các bảng cần onSnapshot)
-- =====================================================================
do $$
declare t text;
begin
  foreach t in array array[
    'portal_items','settings','activity_logs',
    'forum_messages','feedback_threads','feedback_replies',
    'surveys','survey_responses'
  ]
  loop
    begin
      execute format('alter publication supabase_realtime add table public.%I', t);
    exception when duplicate_object then null;
    end;
  end loop;
end $$;
