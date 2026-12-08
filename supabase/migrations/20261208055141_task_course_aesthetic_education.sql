alter table public.task_courses
  drop constraint task_courses_subject_check;

update public.task_courses
set subject = 'aesthetic_education'
where subject in ('art', 'science', 'sports');

alter table public.task_courses
  add constraint task_courses_subject_check
  check (subject in ('chinese', 'english', 'math', 'aesthetic_education', 'dance', 'piano', 'swimming', 'other'));
