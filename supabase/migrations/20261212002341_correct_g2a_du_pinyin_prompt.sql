update public.chinese_special_attempts
set question = jsonb_set(question, '{hint}', to_jsonb('dù'::text), false)
where book = 'g2a'
  and question_key = 'g2a:pinyin:肚'
  and question @> '{"lessonKey":"u1-l3","answer":"肚","before":"","after":"子","hint":"dǔ"}'::jsonb;
