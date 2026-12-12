alter table public.chinese_special_plans
  add column lesson_keys text[]
  constraint chinese_special_plans_lesson_keys_check check (
    lesson_keys is null or (
      cardinality(lesson_keys) between 1 and 64
      and array_position(lesson_keys, null) is null
      and array_to_string(lesson_keys, ',') ~ '^u[1-8]-(l[1-9][0-9]?|garden)(,u[1-8]-(l[1-9][0-9]?|garden))*$'
    )
  );

grant insert (lesson_keys) on table public.chinese_special_plans to authenticated;
