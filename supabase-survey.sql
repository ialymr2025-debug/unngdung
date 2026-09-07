-- =====================================================================
--  KHẢO SÁT (SURVEYS) — câu hỏi Có/Không + câu hỏi trả lời tự do
--  Chạy trong: Supabase Dashboard → SQL Editor → New query
--  An toàn để chạy lại (idempotent).
--
--  Quy ước: tên cột "camelCase" trong ngoặc kép để KHỚP key trong code
--  (giống portal_items / feedback_threads), lớp shim không phải ánh xạ.
-- =====================================================================

-- ---------- Bảng khảo sát (chỉ admin tạo/sửa/đóng) ----------
create table if not exists public.surveys (
  id             uuid primary key default gen_random_uuid(),
  title          text check (char_length(title) between 1 and 200),
  description    text,
  -- questions: mảng [{ id, text, type: 'yesno' | 'text' }]
  questions      jsonb default '[]'::jsonb,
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

-- ---------- Bảng câu trả lời (mỗi người 1 phiếu / 1 khảo sát) ----------
create table if not exists public.survey_responses (
  id          uuid primary key default gen_random_uuid(),
  "surveyId"  uuid not null references public.surveys(id) on delete cascade,
  "userId"    uuid not null,
  "userName"  text,
  "userEmail" text,
  -- answers: { [questionId]: 'yes' | 'no' | '<văn bản>' }
  answers     jsonb default '{}'::jsonb,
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

-- Người dùng đọc phiếu của mình; admin đọc tất cả (để tổng hợp kết quả)
create policy sr_read on public.survey_responses
  for select to authenticated using ("userId" = auth.uid() or public.is_admin());

-- Chỉ nộp phiếu của chính mình, và chỉ khi khảo sát còn mở
create policy sr_insert on public.survey_responses
  for insert to authenticated with check (
    "userId" = auth.uid() and exists (
      select 1 from public.surveys s where s.id = "surveyId" and s.status = 'open'
    )
  );

-- Sửa phiếu của chính mình khi khảo sát còn mở
create policy sr_update on public.survey_responses
  for update to authenticated using ("userId" = auth.uid()) with check (
    "userId" = auth.uid() and exists (
      select 1 from public.surveys s where s.id = "surveyId" and s.status = 'open'
    )
  );

-- Admin có thể xoá phiếu (dọn dữ liệu); người dùng xoá phiếu của mình
create policy sr_delete on public.survey_responses
  for delete to authenticated using ("userId" = auth.uid() or public.is_admin());

-- ---------- Bật Realtime ----------
do $$
declare t text;
begin
  foreach t in array array['surveys','survey_responses']
  loop
    begin
      execute format('alter publication supabase_realtime add table public.%I', t);
    exception when duplicate_object then null;
    end;
  end loop;
end $$;
