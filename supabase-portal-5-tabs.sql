-- =====================================================================
--  CỔNG THÔNG TIN: MỞ RỘNG TỪ 3 LÊN 5 NHÓM
--    qt  Quản Trị Nội Bộ
--    vh  Quản Lý Vận Hành                      (mới)
--    at  An Toàn - Môi Trường & PCTT – TKCN
--    kt  Quản Lý Kỹ Thuật
--    tc  Tiện Ích & Tra Cứu Nhanh              (mới)
--
--  Chỉ nới ràng buộc cho phép thêm 'vh' và 'tc'. Không sửa, không xoá
--  dòng dữ liệu nào: mọi mục đang có vẫn nằm nguyên ở nhóm cũ.
--  Chạy trong: Supabase → SQL Editor. An toàn khi chạy lại nhiều lần.
-- =====================================================================

-- Tên ràng buộc do Postgres tự đặt nên tìm theo nội dung rồi mới xoá.
do $$
declare c text;
begin
  for c in
    select con.conname
    from pg_constraint con
    join pg_class rel on rel.oid = con.conrelid
    join pg_namespace n on n.oid = rel.relnamespace
    where n.nspname = 'public'
      and rel.relname = 'portal_items'
      and con.contype = 'c'
      and pg_get_constraintdef(con.oid) ilike '%category%'
  loop
    execute format('alter table public.portal_items drop constraint %I', c);
  end loop;
end $$;

alter table public.portal_items
  add constraint portal_items_category_check
  check (category in ('qt','vh','at','kt','tc'));

-- Kiểm tra: số mục theo từng nhóm
--   select category, count(*) from public.portal_items group by category order by category;
