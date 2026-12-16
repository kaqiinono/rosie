-- Finish harmonizing variant labels across the three active character lists.
do $$
declare
  changed integer;
begin
  with corrections(radical, old_name, new_name, keys) as (
    values
      ('阝', '阝部', '耳刀旁', array['g1-下::那', 'g1-下::邻', 'g1-下::部', 'g1-下::都', 'g1-下::阳', 'g1-下::阴', 'g1-下::降', 'g2a::都', 'g2a::防', 'g2a::际', 'g2a::陡', 'g2a::除', 'g2a::隐', 'g2b::邓', 'g2b::邦', 'g2b::郁', 'g2b::郊', 'g2b::郎', 'g2b::阿', 'g2b::陆', 'g2b::随', 'g2b::隔']),
      ('水', '水字旁', '水部', array['g1-下::泉', 'g2b::永', 'g2b::泉']),
      ('勹', '勹部', '包字头', array['g1-下::包', 'g2b::匆']),
      ('丬', '丬部', '将字旁', array['g2a::将']),
      ('彡', '彡部', '三撇', array['g1-下::形', 'g2b::须'])
  )
  update public.chinese_char_entries e set radical_name = c.new_name
    from corrections c
   where e.char_key = any(c.keys) and e.radical = c.radical and e.radical_name = c.old_name;
  get diagnostics changed = row_count;
  if changed <> 30 then
    raise exception 'Chinese radical label conflict: expected 30, matched %', changed;
  end if;
end;
$$;
