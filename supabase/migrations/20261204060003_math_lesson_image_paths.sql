-- Permit canonical lesson folders for administrator uploads while retaining the original namespaces.
alter policy "Authenticated insert math_problem_images" on public.math_problem_images
  with check (
    (select auth.uid()) = user_id
    and (
      (
        image_kind in ('analysis', 'figure')
        and problem_id like lesson_id || '-%'
        and (
          (image_kind = 'analysis' and starts_with(storage_path, 'analysis/' || lesson_id || '/'))
          or (image_kind = 'figure' and starts_with(storage_path, 'figures/' || lesson_id || '/'))
          or (
            (select public.is_admin())
            and array_length(string_to_array(storage_path, '/'), 1) = 4
            and split_part(storage_path, '/', 1) = 'lessons'
            and starts_with(split_part(storage_path, '/', 2), lesson_id || '_')
            and split_part(storage_path, '/', 3) = case substr(problem_id, length(lesson_id) + 2, 1)
              when 'P' then '课前测' when 'L' then '课堂' when 'H' then '课后巩固'
              when 'W' then '练习册' when 'S' then '附加题' else '其他'
            end
            and starts_with(split_part(storage_path, '/', 4), problem_id || '_')
            and storage_path ~ case image_kind
              when 'analysis' then '_题解([.][a-f0-9-]{36})?[.](png|jpe?g|webp|gif|avif)$'
              when 'figure' then '_题面([.][a-f0-9-]{36})?[.](png|jpe?g|webp|gif|avif)$'
            end
          )
        )
      )
      or (
        image_kind = 'summary'
        and problem_id = lesson_id || '__SUMMARY'
        and starts_with(storage_path, 'summaries/' || lesson_id || '/summary.')
      )
    )
  );

alter policy "Owners or admins update math_problem_images" on public.math_problem_images
  with check (
    ((select auth.uid()) = user_id or (select public.is_admin()))
    and (
      (
        image_kind in ('analysis', 'figure')
        and problem_id like lesson_id || '-%'
        and (
          (image_kind = 'analysis' and starts_with(storage_path, 'analysis/' || lesson_id || '/'))
          or (image_kind = 'figure' and starts_with(storage_path, 'figures/' || lesson_id || '/'))
          or (
            (select public.is_admin())
            and array_length(string_to_array(storage_path, '/'), 1) = 4
            and split_part(storage_path, '/', 1) = 'lessons'
            and starts_with(split_part(storage_path, '/', 2), lesson_id || '_')
            and split_part(storage_path, '/', 3) = case substr(problem_id, length(lesson_id) + 2, 1)
              when 'P' then '课前测' when 'L' then '课堂' when 'H' then '课后巩固'
              when 'W' then '练习册' when 'S' then '附加题' else '其他'
            end
            and starts_with(split_part(storage_path, '/', 4), problem_id || '_')
            and storage_path ~ case image_kind
              when 'analysis' then '_题解([.][a-f0-9-]{36})?[.](png|jpe?g|webp|gif|avif)$'
              when 'figure' then '_题面([.][a-f0-9-]{36})?[.](png|jpe?g|webp|gif|avif)$'
            end
          )
        )
      )
      or (
        image_kind = 'summary'
        and problem_id = lesson_id || '__SUMMARY'
        and starts_with(storage_path, 'summaries/' || lesson_id || '/summary.')
      )
    )
  );
