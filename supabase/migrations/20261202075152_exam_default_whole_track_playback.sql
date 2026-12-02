begin;

create or replace function public.exam_listening_duration_ms(p_content jsonb, p_files jsonb, p_section_id text default null)
returns bigint language plpgsql immutable security invoker set search_path = '' as $$
declare
  v_slot jsonb; v_file jsonb; v_program jsonb; v_length bigint; v_total bigint := 0;
  v_repeat integer; v_wait bigint; v_found boolean := false; v_applies boolean;
begin
  for v_slot in select value from pg_catalog.jsonb_array_elements(p_content -> 'mediaSlots')
    where value ->> 'purpose' = 'exam_listening' and value -> 'required' = 'true'::jsonb loop
    v_applies := p_section_id is null;
    if not v_applies then
      if v_slot #>> '{target,kind}' = 'content_set' then v_applies := p_section_id = 'listening';
      elsif v_slot #>> '{target,kind}' = 'group' then
        v_applies := exists (select 1 from pg_catalog.jsonb_array_elements(p_content -> 'groups') item
          where item ->> 'id' = v_slot #>> '{target,id}' and item ->> 'sectionId' = p_section_id);
      elsif v_slot #>> '{target,kind}' = 'guidance' then
        v_applies := exists (select 1 from pg_catalog.jsonb_array_elements(p_content -> 'guidance') guidance,
          pg_catalog.jsonb_array_elements_text(guidance -> 'groupIds') as referenced_group(id),
          pg_catalog.jsonb_array_elements(p_content -> 'groups') item
          where guidance ->> 'id' = v_slot #>> '{target,id}' and item ->> 'id' = referenced_group.id and item ->> 'sectionId' = p_section_id);
      end if;
    end if;
    if not v_applies then continue; end if;
    v_found := true;
    select value into v_file from pg_catalog.jsonb_array_elements(p_files) where value ->> 'slot_id' = v_slot ->> 'id';
    v_program := v_slot -> 'playback';
    -- A whole audio track plays once as recorded when no program was authored.
    if coalesce(v_program, 'null'::jsonb) = 'null'::jsonb
      and coalesce(v_slot -> 'segment', 'null'::jsonb) = 'null'::jsonb then
      v_program := '{"repeatCount":1,"waitAfterMs":0,"includesSourceRepetitions":false}'::jsonb;
    end if;
    if not found or v_file -> 'slot' is distinct from v_slot or v_file -> 'reviewed' is distinct from 'true'::jsonb
      or pg_catalog.jsonb_typeof(v_program) is distinct from 'object'
    then raise exception 'exam_listening_program_missing'; end if;
    if pg_catalog.jsonb_typeof(v_slot -> 'segment') = 'object' then
      v_length := (v_slot #>> '{segment,endMs}')::bigint - (v_slot #>> '{segment,startMs}')::bigint;
      if v_file ->> 'duration_ms' is not null and (v_slot #>> '{segment,endMs}')::bigint > (v_file ->> 'duration_ms')::bigint
      then raise exception 'exam_listening_program_missing'; end if;
    else v_length := (v_file ->> 'duration_ms')::bigint; end if;
    v_repeat := (v_program ->> 'repeatCount')::integer;
    v_wait := (v_program ->> 'waitAfterMs')::bigint;
    if v_length is null or v_length <= 0 or v_repeat is null or v_repeat < 1 or v_wait is null or v_wait < 0
      or (v_program -> 'includesSourceRepetitions' = 'true'::jsonb and (v_repeat <> 1 or v_wait <> 0))
    then raise exception 'exam_listening_program_missing'; end if;
    v_total := v_total + v_length * v_repeat + v_wait;
    if v_total > 86400000 then raise exception 'exam_listening_program_missing'; end if;
  end loop;
  if not v_found then return null; end if;
  return v_total;
exception when invalid_text_representation or numeric_value_out_of_range then raise exception 'exam_listening_program_missing';
end $$;

commit;
