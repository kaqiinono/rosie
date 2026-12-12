update public.chinese_char_entries as entry
set pinyin = correction.new_reading, updated_at = now()
from (values
  ('g1-下::当', 'dàng', 'dāng'),
  ('g1-下::斗', 'dòu', 'dǒu'),
  ('g1-下::兴', 'xīng', 'xìng'),
  ('g2b::茄', 'jiā', 'qié')
) as correction(char_key, old_reading, new_reading)
where entry.char_key = correction.char_key
  and entry.pinyin = correction.old_reading;

update public.chinese_lesson_chars as placement
set pinyin_in_lesson = correction.new_reading
from (values
  ('u3-l6', 'g1-下::当', 'dàng', 'dāng'),
  ('u6-garden', 'g1-下::斗', 'dòu', 'dǒu'),
  ('u7-l17', 'g1-下::兴', 'xīng', 'xìng'),
  ('g2b::u3-l4', 'g2b::茄', 'jiā', 'qié')
) as correction(lesson_key, char_key, old_reading, new_reading)
where placement.lesson_key = correction.lesson_key
  and placement.char_key = correction.char_key
  and placement.pinyin_in_lesson = correction.old_reading;
