-- Keep all existing G1/G2 sample IDs and allow six fixed cases per upper grade.
alter table public.writing_coach_evaluations
  drop constraint writing_coach_evaluations_sample_id_check,
  add constraint writing_coach_evaluations_sample_id_check
  check (sample_id ~ '^([AB](0[1-9]|1[0-9]|2[0-8])|[C-F]0[1-6])$');
