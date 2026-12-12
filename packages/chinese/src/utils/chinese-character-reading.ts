import dictionary from './chinese-phrase-readings.json'
import { alignWordPinyin } from './chinese-word-pinyin'
import { isDisputedPhrase } from './chinese-book-content'
import { chiLeReading } from './g2a/poems'

// 2026-12-12 字卡整词核对表。只收《现代汉语规范词典》能唯一回对的目标字音，
// 排除目标字重复或词义待核的组词。仅用于同词同字匹配，不能按字头推断新词。
type Readings = Record<string, Record<string, string>>
const cardReadings: Readings = dictionary

// 课文、识写表和园地的辨音用例。只给指定字的位置定音，不能推断相邻字。
// 例词须能独立辨音，例如「背着书包」不能缩短成「背着」。
const examples: Readings = {
  只: { 只有: 'zhǐ', 只要: 'zhǐ', 一只: 'zhī', 两只: 'zhī', 一只只: 'zhī' },
  种: { 种了: 'zhòng', 种在: 'zhòng', 种树: 'zhòng', 种子: 'zhǒng', 一种: 'zhǒng' },
  都: { 都有: 'dōu', 都能: 'dōu', 都看: 'dōu', 天都峰: 'dū', 金鸡叫天都: 'dū' },
  乐: { 音乐: 'yuè', 快乐: 'lè', 乐坏了: 'lè' },
  还: { 还有: 'hái', 还是: 'hái', 还会: 'hái', 归还: 'huán' },
  得: {
    得有人听: 'děi', 就得告别: 'děi', 真得谢谢: 'děi', 得使用: 'děi', 我得让: 'děi',
    得不到: 'dé', 得救: 'dé', 得到: 'dé',
    睡得正香: 'de', 烧得旺旺: 'de', 觉得: 'de', 看得见: 'de', 跑得快: 'de', 飞得高: 'de',
  },
  了: { 了解: 'liǎo', 吃了: 'le', 为了: 'le', 除了: 'le' },
  朝: { 朝霞: 'zhāo', 朝向: 'cháo' },
  空: { 空气: 'kōng', 天空: 'kōng', 太空: 'kōng', 有空: 'kòng' },
  闷: { 闷得很: 'mēn', 闷热: 'mēn', 苦闷: 'mèn' },
  仔: { 仔细: 'zǐ' },
  背: { 背着书包: 'bēi', 背着年迈的大娘: 'bēi', 背上坐着: 'bèi', 自己的背上: 'bèi' },
  呀: { 哎呀: 'yā', 开呀: 'ya' },
  哪: { 难看哪: 'na', 大得很哪: 'na', 哪里: 'nǎ', 哪天: 'nǎ' },
  肚: { 肚皮: 'dù', 肚子: 'dù', 猪肚: 'dǔ', 牛肚: 'dǔ' },
  冲: { 冲着瀑布喊道: 'chòng', 冲刷: 'chōng', 冲进: 'chōng', 冲毁: 'chōng' },
  教: { 教小鲤鱼: 'jiāo', 教喜鹊: 'jiāo', 教他们: 'jiāo', 教室: 'jiào' },
  没: { 淹没: 'mò', 没有: 'méi' },
  行: { 一行垂柳: 'háng', 一行白鹭: 'háng', 步行: 'xíng', 行走: 'xíng' },
  场: { 稻上场: 'cháng', 广场: 'chǎng' },
  弹: { 弹琴: 'tán', 子弹: 'dàn' },
  系: { 系在门前: 'jì', 系鞋带: 'jì', 联系: 'xì' },
  数: { 无数: 'shù', 数星星: 'shǔ', 数到了: 'shǔ', 数得清: 'shǔ' },
  撒: { 撒在碧玉盘里: 'sǎ', 撒种: 'sǎ', 撒手: 'sā' },
  转: { 北极星转: 'zhuàn', 转圈: 'zhuàn', 转身: 'zhuǎn' },
  更: { 三更: 'gēng', 更好: 'gèng' },
  好: { 好客: 'hào', 好地方: 'hǎo', 好孩子: 'hǎo', 很好: 'hǎo', 正好: 'hǎo' },
  干: { 葡萄干: 'gān', 干活: 'gàn', 树干: 'gàn', 能干: 'gàn' },
  分: { 水分: 'fèn', 分成: 'fēn', 分给: 'fēn' },
  号: { 寒号鸟: 'háo', 哀号: 'háo', 号码: 'hào' },
  当: { 当作: 'dàng', 当然: 'dāng', 每当: 'dāng' },
  重: { 重复: 'chóng', 重新: 'chóng', 严重: 'zhòng' },
  担: { 担心: 'dān' },
  铺: { 铺上: 'pū', 店铺: 'pù' },
  盛: { 盛满: 'chéng', 茂盛: 'shèng', 盛产: 'shèng' },
  杆: { 笔杆: 'gǎn', 旗杆: 'gān' },
  笼: { 笼盖: 'lǒng', 鸟笼: 'lóng' },
  扎: { 扎风筝: 'zā', 扎了一只风筝: 'zā', 扎一只风筝: 'zā', 挣扎: 'zhá', 扎实: 'zhā' },
  似: { 似的: 'shì', 相似: 'sì' },
  假: { 真假: 'jiǎ', 假如: 'jiǎ', 放假: 'jià', 暑假: 'jià' },
  斗: { 北斗星: 'dǒu', 北斗七星: 'dǒu', 斗争: 'dòu' },
  啊: { '啊，通往': 'à', 美啊: 'a', 物啊: 'a', 蹦啊: 'a', 跳啊: 'a' },
  磨: { 磨成粉: 'mò', 磨坊: 'mò', 磨刀: 'mó' },
  的: { 的确: 'dí', 是的: 'de', 做的: 'de', 吃的: 'de', 种的: 'de', 出来的: 'de', 做成的: 'de', 的糕: 'de', 的味道: 'de', 的话: 'de', 的时候: 'de', 的劳动: 'de' },
  发: { 头发: 'fà', 出发: 'fā' },
  漂: { 漂亮: 'piào', 漂浮: 'piāo', 漂到: 'piāo', 漂哇漂: 'piāo' },
  炸: { 炸酱面: 'zhá', 炸鸡: 'zhá', 爆炸: 'zhà' },
  倒: { 倒下: 'dǎo', 跌倒: 'dǎo', 倒映: 'dào' },
  结: { 结一个苹果: 'jiē', 结出果实: 'jiē', 团结: 'jié' },
  圈: { 羊圈: 'juàn', 圆圈: 'quān' },
  坊: { 磨坊: 'fáng', 牌坊: 'fāng' },
  哩: { 深得很哩: 'li' },
  泊: { 门泊东吴万里船: 'bó', 湖泊: 'pō' },
  扇: { 耳朵一扇: 'shān', 扇动: 'shān', 扇子: 'shàn' },
  扫: { 扫帚: 'sào', 扫地: 'sǎo' },
  抹: { 抹布: 'mā', 涂抹: 'mǒ' },
  簸: { 簸箕: 'bò', 颠簸: 'bǒ' },
  喝: { 喝彩: 'hè', 喝水: 'hē' },
  尽: { 尽管: 'jǐn', 尽心竭力: 'jìn' },
  量: { 测量: 'liáng', 力量: 'liàng' },
  挣: { 挣脱: 'zhèng', 挣扎: 'zhēng' },
  待: { 待在: 'dāi', 待不住: 'dāi', 等待: 'dài', 待客: 'dài' },
  难: { 灾难: 'nàn', 艰难: 'nán' },
  吐: { 吐丝: 'tǔ', 呕吐: 'tù' },
  薄: { 薄薄的: 'báo', 薄弱: 'bó' },
  为: { 成为: 'wéi', 为家: 'wéi', 为了: 'wèi', 为什么: 'wèi' },
  觉: { 睡觉: 'jiào', 觉得: 'jué' },
  佛: { 仿佛: 'fú', 佛像: 'fó' },
  啦: { 好啦: 'la', 哗啦: 'lā' },
  哇: { 好哇: 'wa', 哇的一声: 'wā' },
  蚂: { 蚂蚱: 'mà', 蚂蚁: 'mǎ' },
}

type Word = { word: string; pinyin: string }

type ReadingProfile = {
  pinyin: string
  pinyinAlt: string[]
  phrases: string[]
}

export function knownReadings(char: string): string[] {
  return [...Object.values(examples[char] ?? {}), ...Object.values(cardReadings[char] ?? {})]
}

export function knownPhrases(): string[] {
  return [cardReadings, examples].flatMap(source => Object.values(source).flatMap(words => Object.keys(words)))
}

/** 字卡优先展示短词。课内词保留，只有长例句能辨音时也保留原句。 */
export function primaryReadingExamples(phrases: string[], words: readonly Word[]) {
  const primary = phrases.filter(phrase => phrase.length <= 3 || words.some(w => w.word === phrase))
  return primary.length ? primary : phrases
}

export function readingContext(
  char: string, pinyin: string, profile?: ReadingProfile, words: readonly Word[] = [],
  allow?: (word: string) => boolean,
) {
  const phrases = primaryReadingExamples(readingPhrases(char, pinyin, profile?.phrases, words, allow), words)
  const readings = new Set([
    ...knownReadings(char), profile?.pinyin, ...(profile?.pinyinAlt ?? []),
    ...words.flatMap(({ word, pinyin: text }) => {
      if (!word.includes(char)) return []
      return alignWordPinyin(word, text)?.filter((_, index) => word[index] === char) ?? []
    }),
  ])
  const alternatives = [...readings].filter((value): value is string => !!value && value !== pinyin)
  // 无词境的单字只允许在明确标注识字表/写字表的题型中出现。
  const canQuiz = !!pinyin && (!!phrases.length || !alternatives.length)
  return { phrases, alternatives, canQuiz }
}

/** 同一个目标字在叠词中可能先读本调后读轻声，单字提示不使用这类词。 */
export function readingPhrases(
  char: string, pinyin: string, phrases: readonly string[] = [], words: readonly Word[] = [],
  allow?: (word: string) => boolean,
): string[] {
  if (!pinyin) return []
  const readings = { ...cardReadings[char], ...examples[char] }
  const annotated = new Set<string>()
  const accepted = new Set<string>()
  const expected = pinyin.trim().normalize('NFC').toLowerCase()
  const usable = (word: string) => /^[\u3400-\u9fff]{2,8}$/.test(word) &&
    word.includes(char) && word.indexOf(char) === word.lastIndexOf(char) && (!allow || allow(word))
  for (const { word, pinyin: text } of words) {
    if (!usable(word)) continue
    annotated.add(word)
    const actual = alignWordPinyin(word, text)?.[word.indexOf(char)]
    if (actual?.toLowerCase() === expected && (!examples[char]?.[word] || examples[char][word] === expected)) {
      accepted.add(word)
    }
  }
  for (const phrase of [...phrases, ...Object.keys(examples[char] ?? {})]) {
    if (!annotated.has(phrase) && !isDisputedPhrase(phrase) && usable(phrase) && readings[phrase] === expected) {
      accepted.add(phrase)
    }
  }
  return [...accepted]
}

/** 只在本次点击的字位上匹配。较长的原文词组优先，同长不同音留空。 */
export function passageReadingAt(
  text: string, index: number, words: readonly Word[], lessonReadings: readonly string[],
  alternativeReadings: readonly string[] = [],
  allow?: (phrase: string) => boolean,
) {
  const char = text[index]
  const clause = text.slice(0, index).split(/[，。！？；：“”\s]/).pop()! +
    text.slice(index).split(/[，。！？；：“”\s]/)[0]
  // 暂停的词可能已从整词表移除。不可再由字典、字头音或分句朗读补回。
  if (allow && !allow(clause)) return { char, phrase: '', pinyin: '' }
  if (char === chiLeReading.char && clause === chiLeReading.phrase) {
    return { char, phrase: clause, pinyin: chiLeReading.pinyin }
  }
  const matches: { phrase: string; pinyin: string }[] = []
  function addMatches(phrase: string, slots: string[]) {
    for (let offset = 0; offset < phrase.length; offset++) {
      const start = index - offset
      if (start >= 0 && phrase[offset] === char && text.startsWith(phrase, start)) {
        matches.push({ phrase, pinyin: slots[offset] })
      }
    }
  }
  for (const [phrase, pinyin] of Object.entries({ ...cardReadings[char], ...examples[char] })) {
    if (!isDisputedPhrase(phrase)) addMatches(phrase, Array(phrase.length).fill(pinyin))
  }
  for (const { word, pinyin } of words) {
    if (!word.includes(char)) continue
    const slots = alignWordPinyin(word, pinyin)
    if (slots) addMatches(word, slots)
  }
  matches.sort((a, b) => b.phrase.length - a.phrase.length)
  const best = matches[0]
  if (best) {
    const ambiguous = matches.some(m => m.phrase.length === best.phrase.length && m.pinyin !== best.pinyin)
    return { char, phrase: best.phrase, pinyin: ambiguous ? '' : best.pinyin }
  }
  const lesson = lessonReadings.filter(Boolean)
  const possible = new Set([...lesson, ...alternativeReadings, ...knownReadings(char)].filter(Boolean))
  const pinyin = possible.size === 1 ? lesson[0] ?? '' : ''
  return { char, phrase: clause, pinyin }
}
