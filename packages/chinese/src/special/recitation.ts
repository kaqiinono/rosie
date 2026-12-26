import type { ChineseBookSlug } from '../utils/chinese-books'
import { getBookAccumulation, getBookPoems, isTextHeld } from '../utils/chinese-book-content'
import { accumulationItemId } from '../utils/chinese-accumulation-helpers'
import type { SpecialKind, SpecialQuestion } from './bank'
import { g2aOptionalIndices, type RecitationTarget } from './types'

// 只给原题中完全相同的空位标注出处，不能将原来的局部挖空出处沿用到整行。
const sampleSheet = 'https://zy.21cnjy.com/27286821'
const textbookExercise = 'https://www.yeyulingfeng.com/wendang/91710557.html'
const evidencedTargets: Record<string, { terms: string[]; source: string }> = {
  'ye-su-shan-si': { terms: ['危楼高百尺', '手可摘星辰'], source: sampleSheet },
  'chi-le-ge': { terms: ['风吹草低见牛羊'], source: sampleSheet },
  '与朋友交，言而有信。': { terms: ['言而有信'], source: sampleSheet },
  '一九二九不出手，三九四九冰上走，五九六九，沿河看柳，七九河开，八九雁来，九九加一九，耕牛遍地走。':
    { terms: ['一九二九不出手'], source: sampleSheet },
  'yong-liu': { terms: ['二月春风似剪刀'], source: textbookExercise },
}

// 统编语文一下第 45 页，按园地四原文标音。释义为练习提示。
const idioms: Record<string, SpecialQuestion['idiom']> = {
  尊老爱幼: { meaning: '尊敬年长的人，爱护年纪小的孩子。', pinyin: 'zūn lǎo ài yòu' },
  其乐融融: { meaning: '大家相处得很和睦，个个都很开心。最后两个字一样。', pinyin: 'qí lè róng róng', showInitial: true },
  血浓于水: { meaning: '用两种液体的浓淡作比喻，说的是亲人之间的感情特别深。', pinyin: 'xuè nóng yú shuǐ' },
  手足情深: { meaning: '把兄弟姐妹比作身体的两个部位，形容他们感情很深。', pinyin: 'shǒu zú qíng shēn' },
  同心协力: { meaning: '大家心往一处想，劲往一处使，一起把事情做好。', pinyin: 'tóng xīn xié lì', showInitial: true },
  同甘共苦: { meaning: '好日子一起过，遇到困难也一起扛。词里有两种相反的味道。', pinyin: 'tóng gān gòng kǔ' },
  天伦之乐: { meaning: '爷爷奶奶、爸爸妈妈和孩子们一家人团聚时的快乐。', pinyin: 'tiān lún zhī lè', showInitial: true },
  欢聚一堂: { meaning: '从各处赶来的人们高高兴兴地聚在一起。', pinyin: 'huān jù yì táng' },
}

// 二上第 79 页、二下第 52 页。没有上下句的名言，用出处和句意共同提示整句。
const quoteHints: Record<string, string> = {
  '有志者事竟成。': '有志向、肯坚持的人，最后能把事情做成。',
  '志当存高远。': '诸葛亮告诉我们，要从小立下远大的志向。',
  '失信不立。': '一个人说话不算数，就很难在大家中间站稳脚跟。',
  '小信成则大信立。': '小事上也能说到做到，别人才会在大事上信任你。',
}

interface Passage {
  id: string
  accumulationId?: string
  unit: number
  lessonKey?: string
  title: string
  text: string
  targets: string[]
  hint?: string
  idiom?: SpecialQuestion['idiom']
}

/** 校验原教材范围。暂停中的条目仍然有效，组题时再按当前暂停键排除。 */
export function hasRecitationTarget(book: ChineseBookSlug, unit: number, target: RecitationTarget) {
  if ('poemId' in target) return getBookPoems(book).some(p => p.unit === unit && p.id === target.poemId)
  return getBookAccumulation(book).some(block => block.unit === unit &&
    block.items.some((_, index) => accumulationItemId(block, index) === target.accumulationId))
}

function accumulationTargets(text: string): string[] {
  // 二下第 38 页十二生肖每行四组。第 67 页《弟子规》两个三字短句合成半句。
  if (text.startsWith('子鼠 ')) return text.match(/[\u3400-\u9fff]{2}(?: [\u3400-\u9fff]{2}){3}/g) ?? []
  if (/^(?:[\u3400-\u9fff]{3}，){3}[\u3400-\u9fff]{3}。$/.test(text)) {
    return text.match(/[\u3400-\u9fff]{3}，[\u3400-\u9fff]{3}/g) ?? []
  }
  return text.match(/[\u3400-\u9fff]+/g) ?? []
}

export function accumulationPassages(book: ChineseBookSlug): Passage[] {
  return getBookAccumulation(book).flatMap(block => block.items.map((item, index) => {
    const text = item.answer ? item.text + '——' + item.answer : item.text
    const idiom = block.kind === 'idiom_4' ? idioms[text] : undefined
    const title = block.lessonTitle ? `《${block.lessonTitle}》课后积累`
      : item.source ?? (idiom ? '看释义，写成语'
        : text.startsWith('一九二九') ? '数九歌'
        : text.startsWith('子鼠 ') ? '十二生肖'
        : text.startsWith('春雨惊春') ? '二十四节气歌'
        : book === 'g2b' && block.unit === 5 ? '《弟子规》'
        : '日积月累')
    const targets = item.answer ? [item.answer] : accumulationTargets(text)
    return { id: text, accumulationId: accumulationItemId(block, index),
      title, unit: block.unit, lessonKey: block.lessonKey, text, targets, idiom, hint: quoteHints[text] }
  }))
}

export function recitationQuestions(
  book: ChineseBookSlug, units: ReadonlySet<number>, kind: Extract<SpecialKind, 'poem' | 'accumulation'>,
  learnedBy: ReadonlyMap<string, number>,
  holds?: readonly string[],
  recitation?: RecitationTarget,
): SpecialQuestion[] {
  const poems = getBookPoems(book, holds).filter(p => kind === 'poem' || p.source === 'garden')
  const passages: Passage[] = poems.map(p => ({
    id: p.id, unit: p.unit, lessonKey: p.source === 'lesson' ? `u${p.unit}-l${p.lesson}` : undefined,
    title: p.title, text: p.lines.join(''), targets: p.lines.map(line => line.replace(/[，。！？；]+$/, '')),
  }))
  if (kind === 'accumulation') passages.push(...accumulationPassages(book))

  const questions = new Map<string, SpecialQuestion>()
  for (const { id, accumulationId, unit, lessonKey = `u${unit}-garden`, title, text, targets, hint, idiom } of passages) {
    // 只收窄来源。题号继续按原文位置生成，和常规专项共用同一题。
    if (recitation && ('poemId' in recitation ? id !== recitation.poemId : accumulationId !== recitation.accumulationId)) continue
    if (!units.has(unit) || isTextHeld(holds, lessonKey, text)) continue
    const evidence = evidencedTargets[id]
    const group: SpecialQuestion[] = []
    let offset = 0
    for (const target of targets) {
      const start = text.indexOf(target, offset)
      if (start < 0) continue
      offset = start + target.length
      const before = text.slice(0, start)
      const after = text.slice(offset)
      if (before.includes(target) || after.includes(target)) continue
      if (!idiom && !hint && !/[\u3400-\u9fff]/.test(before + after)) continue

      // 同一园地诗从两种题型进入时共用原文位置。标点留在题面，不占书写格。
      const key = [book, 'blank', id, start, target.length].join(':')
      const answer = target.replace(/[， ]/g, '')
      const unlearned = book === 'g2a'
        ? g2aOptionalIndices(answer)
        : [...answer].flatMap((char, index) => (learnedBy.get(char) ?? Infinity) > unit ? [index] : [])
      questions.set(key, {
        key, unit, lessonKey, kind, title, before, after, answer, hint, idiom,
        recitationGroup: book + ':' + (accumulationId ? 'accumulation:' + accumulationId : 'poem:' + id),
        answerText: target === answer ? undefined : target,
        unlearned: unlearned.length ? unlearned : undefined,
        source: evidence?.terms.includes(target) ? evidence.source : undefined,
      })
      group.push(questions.get(key)!)
    }
    for (const line of group) line.recitationSize = group.length
  }
  return [...questions.values()]
}
