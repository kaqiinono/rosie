import type { ChineseCharProfile, LessonCharGroup } from '../types/chineseCharData'
import {
  getBookAccumulation, getBookPoems, getLessonPassageForBook, getLessonReadingWords,
  isCharHeld, isTextHeld, passageReviewHolds,
} from '../utils/chinese-book-content'
import { readingPhrases } from '../utils/chinese-character-reading'
import { accumulationItemId } from '../utils/chinese-accumulation-helpers'
import { localLessonKey } from '../utils/chinese-helpers'
import { textbookStrokeNames } from '../utils/strokeName'
import { languageItems } from './language'
import { readingItems } from './reading'
import { parseSyllable } from './pinyinSpelling'
import { buildWordReview } from './wordBank'
import type { ReviewItem } from './types'

const poemTips: Record<string, string> = {
  '梅花': '“为有暗香来”的“为”读 wèi。闻到淡淡的香味，才知道远处的白色是梅花。',
  '小儿垂钓': '“不应人”的“应”读 yìng。孩子远远招手，怕一开口惊动鱼。',
  '登鹳雀楼': '前两句写落日、黄河，后两句写登高望远。“更”读 gèng。',
  '望庐山瀑布': '先看山间的紫烟，再看飞落的瀑布。“疑”是好像，诗人把瀑布想成银河。',
  '江雪': '从“千山、万径”说到“孤舟、独钓”。用“绝、灭”写出四周的寂静。',
  '敕勒歌': '“笼盖”读 lǒng gài。“见牛羊”的“见”读 xiàn，草低了，牛羊才显露出来。',
  '夜宿山寺': '“危楼”的“危”指高。伸手能摘星，说话怕惊动天上的人，都写出了楼高。',
}

const recitals = [
  ['u2-l2', '树之歌', '全文', '先按树名接背，再看每种树的样子和习性有没有配对。'],
  ['u2-l4', '田家四季歌', '全文', '顺着春、夏、秋、冬背。秋天的“场”指晒粮食的场地，读 cháng。'],
  ['u4-l9', '日月潭', '第 2—4 自然段', '名字的由来 → 清晨的薄雾 → 中午的晴景、雨景。不要从第一段背起。'],
] as const

const memoryCues: Record<number, [string, string[]]> = {
  2: ['数九歌', ['从一九背到九九，把天气、河水、柳树、大雁、耕牛的变化按顺序连起来。']],
  4: ['山水对联', ['把“有山”与“无水”、“图画”与“文章”对起来。', '塞上有白马西风，江南有杏花烟雨。', '“清风明月”对“近水远山”，“无价”对“有情”。', '上下联分别倒读一次，看看字的顺序。']],
  5: ['勤学谚语', ['“黑发”指年少，“白首”指年老，提醒我们珍惜读书的时光。', '每天读书才有收获，学习贵在坚持。', '“勤”对“苦”，“径”对“舟”。']],
  6: ['立志名言', ['有志向，还要坚持做下去。', '定下远大的志向。', '遇到困难也不放弃志向。']],
  8: ['待人处事', ['自己不愿意的事，别强加给别人。', '答应朋友的事要做到。', '做事情要遵守规则。']],
}

function reciteItems(holds: readonly string[]) {
  const result: ReviewItem[] = []
  for (const poem of getBookPoems('g2a', holds)) {
    const { title, author, dynasty, unit, lines } = poem
    const from = poem.source === 'garden' ? '园地' : '课文'
    const name = author.startsWith(dynasty) ? author : dynasty + ' · ' + author
    const study = lines.join('\n')
    result.push({
      lessonKey: poem.source === 'garden' ? `u${unit}-garden` : `u${unit}-l${poem.lesson}`,
      id: 'poem-' + poem.id, topic: 'recite', group: '古诗歌 · 背全诗，说画面', unit,
      title: `《${title}》 · ${name}`, study, source: from,
      tip: poemTips[title], oral: true, priority: 'core',
      prompt: `背一背《${title}》，说说作者或出处，再说说你看到了怎样的画面。`,
      answer: name + '\n' + study,
    })
  }
  for (const section of getBookAccumulation('g2a')) {
    const { unit, items } = section
    const lessonKey = section.lessonKey ?? `u${unit}-garden`
    const [label, cues] = section.lessonKey
      ? ['树木谚语', ['培养人才需要很长时间。', '树叶飘落，回到树根旁。', '树要扎根，人要立志。']] as const
      : memoryCues[unit]
    items.forEach(({ text, source }, i) => {
      if (isTextHeld(holds, lessonKey, text)) return
      const start = text.includes('，') ? text.split('，')[0] : text.slice(0, 2)
      result.push({
        id: `memory-${lessonKey}-${start}`, topic: 'recite', group: label, unit, lessonKey,
        rewardTarget: 'accumulation:' + accumulationItemId(section, i),
        title: source || section.lessonTitle || `语文园地${'一二三四五六七八'[unit - 1]}`,
        study: text, tip: cues[i], oral: true, priority: 'core',
        prompt: `请从“${start}”开始接着背，再说说你读懂了什么。`, answer: text,
      })
    })
  }
  for (const [lessonKey, title, scope, tip] of recitals) {
    const paragraphs = getLessonPassageForBook('g2a', lessonKey)?.paragraphs ?? []
    const study = (lessonKey === 'u4-l9' ? paragraphs.slice(1, 4) : paragraphs).join('\n')
    if (!study || isTextHeld(passageReviewHolds('g2a', lessonKey, holds), lessonKey, study)) continue
    result.push({
      id: 'passage-' + lessonKey, topic: 'recite', group: '课文背诵', unit: Number(lessonKey[1]), lessonKey,
      title: `《${title}》${scope}`, study, tip, priority: 'core', oral: true,
      prompt: `请背诵《${title}》${scope}。`, answer: study,
    })
  }
  return result
}

// 只在课次、字和读音同时匹配时使用。前三例来自课文，重担取自本课的多音字辨析。
const readingCues: Record<string, string> = {
  'recognize-u4-l10-钉-dìng': '里面钉着许多木架子。',
  'recognize-u5-l11-弄-nòng': '你弄错了。',
  'recognize-u6-l14-薄-báo': '薄毯子',
  'recognize-u6-l15-担-dàn': '重担',
}

function characterItems(groups: LessonCharGroup[], chars: ChineseCharProfile[], holds: readonly string[]) {
  const profiles = new Map(chars.map(profile => [profile.char, profile]))
  const items: ReviewItem[] = []
  const ordered = [...groups].sort((a, b) => a.unit - b.unit || (a.lesson || 99) - (b.lesson || 99))
  for (const lesson of ordered) {
    const lessonKey = localLessonKey(lesson.lessonKey)
    const words = getLessonReadingWords('g2a::' + lessonKey, holds)
    const opening = lessonKey === 'u1-l1'
      ? getLessonPassageForBook('g2a', lessonKey)?.paragraphs[0]?.split('，')[0] : undefined
    const unit = lesson.unit
    const group = `第${unit}单元 · ${lesson.lessonTitle}`
    for (const track of ['recognize', 'write'] as const) {
      lesson[track].forEach((char, index) => {
        if (isCharHeld(holds, lessonKey, char)) return
        const profile = profiles.get(char)
        const pinyin = lesson[`${track}Pinyin`][index] || (track === 'write' ? profile?.pinyin : undefined)
        if (!pinyin) return
        const phrases = readingPhrases(char, pinyin, profile?.phrases, words,
          word => !isTextHeld(holds, lessonKey, word))
        const id = `${track}-${lessonKey}-${char}-${pinyin}`
        const examples = phrases.slice(0, 2).join('、')
        if (track === 'recognize') {
          if (!parseSyllable(pinyin)) return
          const study = [pinyin, examples].filter(Boolean).join('　')
          const cue = opening?.endsWith('小蝌蚪') && '蝌蚪'.includes(char) ? opening + '。' : readingCues[id]
          const context = cue && !isTextHeld(holds, lessonKey, cue) ? cue : phrases[0] ?? ''
          items.push({
            id, topic: 'recognize', group, unit, lessonKey, title: char, study,
            spelling: { readings: [pinyin], context, lesson: lesson.lessonTitle },
            tip: '先读准这课的读音，再把字放回词里。',
            prompt: context ? `${context}　给“${char}”注音。` : `写出《${lesson.lessonTitle}》识字表中“${char}”的拼音。`,
            answer: study, priority: '号盛铺似冲'.includes(char) ? 'core' : undefined,
          })
        } else {
          const strokes = textbookStrokeNames(char)
          const study = [pinyin, profile?.radical && `${profile.radical}部`, profile?.structure,
            profile?.strokeCount && profile.strokeCount + '画', examples].filter(Boolean).join(' · ')
          const tip = strokes.length === profile?.strokeCount && strokes.length > 0 && strokes.every(Boolean)
            ? strokes.join('、') : '边写边数笔画。'
          items.push({
            id, topic: 'writing', group, unit, lessonKey, title: char, study, tip,
            prompt: `写一写“${char}”，说出部首和总笔画，再组个词。`,
            ink: true, answer: char, source: study,
          })
        }
      })
    }
  }
  return items
}

export function buildReview(groups: LessonCharGroup[], chars: ChineseCharProfile[], holds: string[], dailyWords: string[][]) {
  const words = buildWordReview(holds, dailyWords)
  const extra = [...languageItems, ...readingItems].filter(item => !item.lessonKey ||
    !isTextHeld(holds, item.lessonKey, [item.study, item.answer, item.passage, item.prompt, item.tip, item.title,
      ...(item.choices ?? []), item.story?.alt, item.story?.advanced.join(''),
      ...(item.story?.idioms.map(([, example]) => example) ?? [])].join('\n')))
  const items = [...characterItems(groups, chars, holds), ...words.items, ...extra, ...reciteItems(holds)]
  return { items, words, byId: new Map(items.map(item => [item.id, item])) }
}
