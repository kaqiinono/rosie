alter table public.chinese_special_plans
  drop constraint chinese_special_plans_kinds_check,
  add constraint chinese_special_plans_kinds_check check (
    cardinality(kinds) between 1 and (case when book_slug = 'g2a' then 8 else 5 end)
    and array_position(kinds, null) is null
    and kinds <@ array['pinyin', 'character', 'radical', 'stroke-order', 'word', 'extension', 'accumulation', 'poem']
    and (book_slug = 'g2a' or not (kinds && array['extension', 'radical', 'stroke-order']))
  );
