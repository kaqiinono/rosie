-- Only future receipts use the new English rate. Daily limits and coin exchange are unchanged.
create or replace function spirit_private.practice_base(subject text, units numeric) returns numeric
language sql immutable strict set search_path='' as $$
 select case subject
   when 'calc' then units / 15
   when 'math' then units * 10 / 5
   when 'english' then units / 10
   when 'chinese' then units
   when 'focus' then units * 10 / 3
 end
$$;
