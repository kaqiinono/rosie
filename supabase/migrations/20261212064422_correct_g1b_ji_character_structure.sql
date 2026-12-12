-- 一下《小公鸡和小鸭子》“自己”的“己”为三画独体字。
update public.chinese_char_entries
set structure = '独体', updated_at = now()
where char_key = 'g1-下::己' and char = '己' and structure = '上下'
  and grade = 1 and semester = '下' and stroke_count = 3;
