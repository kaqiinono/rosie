-- 同步课本《植物妈妈有办法》第 9 页及轻声词表的两种确切题面。
-- 旧记录没有 lessonKey，按完整词境匹配。保留答案、笔迹、进度及家长批改状态。
update public.chinese_special_attempts
set question = jsonb_set(question, '{hint}', to_jsonb('shi'::text), false)
where book = 'g2a' and question_key = 'g2a:pinyin:识'
  and question @> '{"kind":"pinyin","answer":"识","before":"那里有许许多多的知","after":"","hint":"shí"}'::jsonb;

update public.chinese_special_attempts
set question = jsonb_set(question, '{hint}', to_jsonb('jiàn shi'::text), false)
where book = 'g2a' and question_key = 'g2a:word:见识'
  and question @> '{"kind":"word","answer":"见识","before":"","after":"","hint":"jiàn shí"}'::jsonb;
