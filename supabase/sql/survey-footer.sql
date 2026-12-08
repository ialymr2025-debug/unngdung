-- =====================================================================
--  KHẢO SÁT: thêm ô "Mô tả cuối phiếu" (tuỳ chọn, hiện bên dưới các câu hỏi)
--  Chạy trong Supabase → SQL Editor (chạy lại nhiều lần không sao).
-- =====================================================================
alter table public.surveys add column if not exists footer text;
alter table public.surveys drop constraint if exists surveys_footer_len;
alter table public.surveys add constraint surveys_footer_len check (footer is null or char_length(footer) <= 2000);

-- ---------------------------------------------------------------------
--  Chỉ NGƯỜI TẠO khảo sát được sửa nội dung (tiêu đề, mô tả, câu hỏi, mô tả cuối).
--  Admin khác vẫn đóng/mở lại/xoá được như trước.
-- ---------------------------------------------------------------------
create or replace function public.survey_only_creator_edits()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if (new.title is distinct from old.title
      or new.description is distinct from old.description
      or new.footer is distinct from old.footer
      or new.questions is distinct from old.questions
      or new."createdBy" is distinct from old."createdBy")
     and old."createdBy" is distinct from auth.uid() then
    raise exception 'Chỉ người tạo khảo sát mới được sửa nội dung';
  end if;
  return new;
end $$;

drop trigger if exists survey_only_creator_edits on public.surveys;
create trigger survey_only_creator_edits before update on public.surveys
  for each row execute function public.survey_only_creator_edits();
