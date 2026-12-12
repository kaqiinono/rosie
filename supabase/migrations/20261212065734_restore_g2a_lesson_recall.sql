-- 保留字卡组词，同时恢复二上课后「读一读，记一记」整栏，教材第4、24、41、46页。
update public.chinese_lessons l
set recall_phrases = string_to_array(s.words,' '), updated_at = now()
from (values
 ('g2a::u1-l1','小蝌蚪找妈妈','脑袋 口袋 袋子 袋鼠 快活 生活 活动 活力 欢迎 迎接 迎风 迎面'),
 ('g2a::u2-l4','田家四季歌','耕田 犁地 播种 插秧 除草 割麦 打谷'),
 ('g2a::u4-l7','古诗二首','穷尽 山穷水尽 层叠 层林叠翠 烟云 烟消云散 山川 名山大川'),
 ('g2a::u4-l9','日月潭','群山环绕 名胜古迹 点点灯光 树木茂盛 山清水秀 蒙蒙细雨')
) s(lesson_key,title,words)
where l.lesson_key = s.lesson_key and l.lesson_title = s.title and cardinality(l.recall_phrases) = 0;
