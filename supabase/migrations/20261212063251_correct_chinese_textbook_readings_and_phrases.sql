-- 教材附录及正文的课次勘误，依据见 packages/chinese/scripts/lesson-reading-evidence.json。
-- 线上一下使用旧字键前缀。只更新核对过的旧值，不动学习记录、答题快照或其他版次的课次。
do $$
declare
  affected integer;
begin
  update public.chinese_lesson_chars as lc
  set pinyin_in_lesson = fix.new_py
  from (values
    ('u3-l5', 'g1-下::种', 'recognize', 'zhǒng', 'zhòng'),
      ('u3-l6', 'g1-下::还', 'recognize', 'huán', 'hái'),
      ('u3-l6', 'g1-下::乐', 'recognize', 'lè', 'yuè'),
      ('u3-l6', 'g1-下::得', 'recognize', 'de', 'děi'),
      ('u4-l9', 'g1-下::了', 'recognize', 'le', 'liǎo'),
      ('u5-l6', 'g1-下::朝', 'recognize', 'cháo', 'zhāo'),
      ('u6-l13', 'g1-下::空', 'recognize', 'kōng', 'kòng'),
      ('u6-l13', 'g1-下::闷', 'recognize', 'mèn', 'mēn'),
      ('u7-l14', 'g1-下::仔', 'recognize', 'zǎi', 'zǐ'),
      ('u7-l15', 'g1-下::背', 'recognize', 'bèi', 'bēi'),
      ('u7-l16', 'g1-下::呀', 'recognize', 'ya', 'yā'),
      ('u8-l20', 'g1-下::哪', 'recognize', 'nǎ', 'na'),
      ('g2a::u1-l1', 'g2a::教', 'recognize', 'jiào', 'jiāo'),
      ('g2a::u1-l2', 'g2a::没', 'recognize', 'méi', 'mò'),
      ('g2a::u2-l1', 'g2a::行', 'recognize', 'xíng', 'háng'),
      ('g2a::u2-l4', 'g2a::场', 'recognize', 'chǎng', 'cháng'),
      ('g2a::u3-garden', 'g2a::弹', 'recognize', 'dàn', 'tán'),
      ('g2a::u3-l4', 'g2a::系', 'recognize', 'xì', 'jì'),
      ('g2a::u3-l6', 'g2a::转', 'recognize', 'zhuǎn', 'zhuàn'),
      ('g2a::u4-garden', 'g2a::更', 'recognize', 'gèng', 'gēng'),
      ('g2a::u4-l10', 'g2a::好', 'recognize', 'hǎo', 'hào'),
      ('g2a::u4-l10', 'g2a::干', 'recognize', 'gàn', 'gān'),
      ('g2a::u4-l10', 'g2a::分', 'recognize', 'fēn', 'fèn'),
      ('g2a::u4-l8', 'g2a::都', 'recognize', 'dōu', 'dū'),
      ('g2a::u5-l12', 'g2a::号', 'recognize', 'hào', 'háo'),
      ('g2a::u5-l12', 'g2a::当', 'recognize', 'dāng', 'dàng'),
      ('g2a::u5-l12', 'g2a::重', 'recognize', 'zhòng', 'chóng'),
      ('g2a::u6-l15', 'g2a::担', 'recognize', 'dān', 'dàn'),
      ('g2a::u6-l16', 'g2a::铺', 'recognize', 'pù', 'pū'),
      ('g2a::u6-l16', 'g2a::盛', 'recognize', 'shèng', 'chéng'),
      ('g2a::u7-garden', 'g2a::杠', 'recognize', 'gāng', 'gàng'),
      ('g2a::u7-garden', 'g2a::杆', 'recognize', 'gān', 'gǎn'),
      ('g2a::u7-l18', 'g2a::笼', 'recognize', 'lóng', 'lǒng'),
      ('g2a::u8-l22', 'g2a::扎', 'recognize', 'zhā', 'zā'),
      ('g2a::u3-l6', 'g2a::数', 'write', 'shù', 'shǔ'),
      ('g2a::u3-l6', 'g2a::撒', 'recognize', 'sā', 'sǎ'),
      ('g2b::u1-l3', 'g2b::啊', 'recognize', 'a', 'à'),
      ('g2b::u2-garden', 'g2b::发', 'recognize', 'fā', 'fà'),
      ('g2b::u2-l6', 'g2b::磨', 'recognize', 'mó', 'mò'),
      ('g2b::u2-l6', 'g2b::的', 'recognize', 'de', 'dí'),
      ('g2b::u3-l3', 'g2b::漂', 'recognize', 'piāo', 'piào'),
      ('g2b::u3-l4', 'g2b::炸', 'recognize', 'zhà', 'zhá'),
      ('g2b::u4-garden', 'g2b::倒', 'recognize', 'dào', 'dǎo'),
      ('g2b::u5-l11', 'g2b::圈', 'recognize', 'quān', 'juàn'),
      ('g2b::u5-l13', 'g2b::坊', 'recognize', 'fāng', 'fáng'),
      ('g2b::u5-l13', 'g2b::哩', 'recognize', 'lī', 'li'),
      ('g2b::u5-l13', 'g2b::唉', 'recognize', 'āi', 'ài'),
      ('g2b::u6-l14', 'g2b::泊', 'recognize', 'pō', 'bó'),
      ('g2b::u7-garden', 'g2b::扫', 'recognize', 'sǎo', 'sào'),
      ('g2b::u7-garden', 'g2b::抹', 'recognize', 'mǒ', 'mā'),
      ('g2b::u7-garden', 'g2b::簸', 'recognize', 'bǒ', 'bò'),
      ('g2b::u7-l18', 'g2b::扇', 'recognize', 'shàn', 'shān'),
      ('g2b::u7-l20', 'g2b::喝', 'recognize', 'hē', 'hè'),
      ('g2b::u7-l21', 'g2b::量', 'recognize', 'liàng', 'liáng'),
      ('g2b::u7-l21', 'g2b::挣', 'recognize', 'zhēng', 'zhèng'),
      ('g2b::u8-l23', 'g2b::待', 'recognize', 'dài', 'dāi'),
      ('g2b::u8-l24', 'g2b::难', 'recognize', 'nán', 'nàn'),
      ('g2b::u2-l5', 'g2b::背', 'write', 'bèi', 'bēi'),
      ('g2b::u4-l8', 'g2b::结', 'write', 'jié', 'jiē'),
      ('g2b::u4-l10', 'g2b::教', 'write', 'jiào', 'jiāo'),
      ('g2b::u6-l14', 'g2b::泊', 'write', 'pō', 'bó')
  ) as fix(lesson_key, char_key, track, old_py, new_py)
  where (lc.lesson_key, lc.char_key, lc.track, lc.pinyin_in_lesson)
      = (fix.lesson_key, fix.char_key, fix.track, fix.old_py);
  get diagnostics affected = row_count;
  if affected <> 61 then raise exception '课次读音已变化，请重新核对（匹配 %/61）', affected; end if;

  -- 按本册各课认写字位归并主音和其他课内音，保留乐、扇等字的分课/分轨读音。
  update public.chinese_char_entries as e
  set pinyin = fix.new_py, pinyin_alt = fix.new_alt, updated_at = now()
  from (values
    ('g1-下::乐', 'lè', array[]::text[], 'lè', array['yuè']::text[]),
      ('g1-下::了', 'le', array[]::text[], 'liǎo', array[]::text[]),
      ('g1-下::仔', 'zǎi', array[]::text[], 'zǐ', array[]::text[]),
      ('g1-下::呀', 'ya', array[]::text[], 'ya', array['yā']::text[]),
      ('g1-下::哪', 'nǎ', array[]::text[], 'nǎ', array['na']::text[]),
      ('g1-下::得', 'de', array[]::text[], 'de', array['děi']::text[]),
      ('g1-下::朝', 'cháo', array[]::text[], 'zhāo', array[]::text[]),
      ('g1-下::种', 'zhǒng', array[]::text[], 'zhòng', array[]::text[]),
      ('g1-下::空', 'kōng', array[]::text[], 'kòng', array['kōng']::text[]),
      ('g1-下::背', 'bèi', array[]::text[], 'bèi', array['bēi']::text[]),
      ('g1-下::还', 'huán', array['hái']::text[], 'hái', array[]::text[]),
      ('g1-下::闷', 'mèn', array[]::text[], 'mēn', array[]::text[]),
      ('g2a::分', 'fēn', array[]::text[], 'fèn', array[]::text[]),
      ('g2a::号', 'hào', array[]::text[], 'hào', array['háo']::text[]),
      ('g2a::场', 'chǎng', array[]::text[], 'cháng', array[]::text[]),
      ('g2a::好', 'hǎo', array[]::text[], 'hào', array[]::text[]),
      ('g2a::干', 'gàn', array[]::text[], 'gān', array[]::text[]),
      ('g2a::弹', 'dàn', array[]::text[], 'tán', array[]::text[]),
      ('g2a::当', 'dāng', array[]::text[], 'dàng', array[]::text[]),
      ('g2a::扎', 'zhā', array[]::text[], 'zā', array[]::text[]),
      ('g2a::担', 'dān', array[]::text[], 'dàn', array[]::text[]),
      ('g2a::撒', 'sā', array[]::text[], 'sǎ', array[]::text[]),
      ('g2a::教', 'jiào', array[]::text[], 'jiāo', array[]::text[]),
      ('g2a::数', 'shù', array[]::text[], 'shǔ', array[]::text[]),
      ('g2a::更', 'gèng', array[]::text[], 'gèng', array['gēng']::text[]),
      ('g2a::杆', 'gān', array[]::text[], 'gǎn', array[]::text[]),
      ('g2a::杠', 'gāng', array[]::text[], 'gàng', array[]::text[]),
      ('g2a::没', 'méi', array[]::text[], 'mò', array[]::text[]),
      ('g2a::盛', 'shèng', array[]::text[], 'shèng', array['chéng']::text[]),
      ('g2a::笼', 'lóng', array[]::text[], 'lǒng', array[]::text[]),
      ('g2a::系', 'xì', array[]::text[], 'jì', array[]::text[]),
      ('g2a::行', 'xíng', array[]::text[], 'háng', array[]::text[]),
      ('g2a::转', 'zhuǎn', array[]::text[], 'zhuǎn', array['zhuàn']::text[]),
      ('g2a::都', 'dōu', array[]::text[], 'dū', array[]::text[]),
      ('g2a::重', 'zhòng', array[]::text[], 'chóng', array[]::text[]),
      ('g2a::铺', 'pù', array[]::text[], 'pù', array['pū']::text[]),
      ('g2b::倒', 'dào', array[]::text[], 'dǎo', array['dào']::text[]),
      ('g2b::发', 'fā', array[]::text[], 'fà', array[]::text[]),
      ('g2b::哩', 'lī', array[]::text[], 'li', array[]::text[]),
      ('g2b::唉', 'āi', array[]::text[], 'ài', array[]::text[]),
      ('g2b::啊', 'a', array[]::text[], 'à', array[]::text[]),
      ('g2b::喝', 'hē', array[]::text[], 'hè', array[]::text[]),
      ('g2b::圈', 'quān', array[]::text[], 'juàn', array[]::text[]),
      ('g2b::坊', 'fāng', array[]::text[], 'fáng', array[]::text[]),
      ('g2b::待', 'dài', array[]::text[], 'dài', array['dāi']::text[]),
      ('g2b::扇', 'shàn', array[]::text[], 'shān', array['shàn']::text[]),
      ('g2b::扫', 'sǎo', array[]::text[], 'sǎo', array['sào']::text[]),
      ('g2b::抹', 'mǒ', array[]::text[], 'mā', array[]::text[]),
      ('g2b::挣', 'zhēng', array[]::text[], 'zhèng', array[]::text[]),
      ('g2b::教', 'jiào', array[]::text[], 'jiāo', array[]::text[]),
      ('g2b::泊', 'pō', array[]::text[], 'bó', array[]::text[]),
      ('g2b::漂', 'piāo', array[]::text[], 'piào', array[]::text[]),
      ('g2b::炸', 'zhà', array[]::text[], 'zhá', array[]::text[]),
      ('g2b::的', 'de', array[]::text[], 'dí', array[]::text[]),
      ('g2b::磨', 'mó', array[]::text[], 'mò', array[]::text[]),
      ('g2b::簸', 'bǒ', array[]::text[], 'bò', array[]::text[]),
      ('g2b::结', 'jié', array[]::text[], 'jiē', array[]::text[]),
      ('g2b::背', 'bèi', array[]::text[], 'bēi', array[]::text[]),
      ('g2b::量', 'liàng', array[]::text[], 'liáng', array[]::text[]),
      ('g2b::难', 'nán', array[]::text[], 'nàn', array[]::text[])
  ) as fix(char_key, old_py, old_alt, new_py, new_alt)
  where (e.char_key, e.pinyin, e.pinyin_alt) = (fix.char_key, fix.old_py, fix.old_alt);
  get diagnostics affected = row_count;
  if affected <> 60 then raise exception '字档读音已变化，请重新核对（匹配 %/60）', affected; end if;

  -- 「已」仍在《一分钟》会认表。两字都沿用自己的字键。
  update public.chinese_lesson_chars
  set char_key = 'g1-下::己', pinyin_in_lesson = 'jǐ'
  where lesson_key = 'u3-l4' and char_key = 'g1-下::已' and track = 'write' and pinyin_in_lesson = 'yǐ';
  if not found then raise exception '请复核《小公鸡和小鸭子》写字表'; end if;

  update public.chinese_char_entries as e
  set tiers = fix.new_tiers, updated_at = now()
  from (values
    ('g1-下::己', array['recognize'], array['recognize','write']),
    ('g1-下::已', array['recognize','write'], array['recognize'])
  ) as fix(char_key, old_tiers, new_tiers)
  where e.char_key = fix.char_key and e.tiers = fix.old_tiers;
  get diagnostics affected = row_count;
  if affected <> 2 then raise exception '请复核己、已的认写分类'; end if;

  update public.chinese_char_entries as e
  set phrases = fix.new_phrases, phrase_sources = e.phrase_sources - fix.invalid_phrase, updated_at = now()
  from (values
    ('g2a::爱', array['可爱','相亲','相爱'], array['可爱','相爱'], '相亲'),
    ('g2b::的', array['的人'], array['的确'], '的人'),
    ('g2b::哩', array['哩'], array['深得很哩'], '哩'),
    ('g2b::咦', array['咦'], array[]::text[], '咦')
  ) as fix(char_key, old_phrases, new_phrases, invalid_phrase)
  where e.char_key = fix.char_key and e.phrases = fix.old_phrases;
  get diagnostics affected = row_count;
  if affected <> 4 then raise exception '请复核已变动的字卡组词（匹配 %/4）', affected; end if;

  update public.chinese_lessons
  set recall_phrases = array['灌溉田地','发动机器','淹没庄稼','冲毁房屋'], updated_at = now()
  where lesson_key = 'g2a::u1-l2' and cardinality(recall_phrases) = 0;
  if not found then raise exception '请复核《我是什么》的回顾词组'; end if;
end $$;
