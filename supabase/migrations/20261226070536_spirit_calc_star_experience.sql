-- Only new calc receipts change. Daily limits, Baize sharing and coin exchange stay separate.
create or replace function spirit_private.practice_base(subject text, units numeric) returns numeric
language sql immutable strict set search_path='' as $$
 select case subject
   when 'calc' then units / 15
   when 'math' then units * 10 / 5
   when 'english' then units * 10 / 20
   when 'chinese' then units * 10 / 20
   when 'focus' then units * 10 / 3
 end
$$;
