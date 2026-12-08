alter table public.task_homework
  add column schedule_include_weekends boolean;

comment on column public.task_homework.schedule_include_weekends is
  'Explicit weekend scheduling for every cycle. NULL preserves the legacy schedule.';

notify pgrst, 'reload schema';
