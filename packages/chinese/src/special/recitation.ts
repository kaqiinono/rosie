import type { ChineseBookSlug } from '../utils/chinese-books'
import { getBookAccumulation, getBookPoems, isTextHeld } from '../utils/chinese-book-content'
import type { SpecialKind, SpecialQuestion } from './bank'

// A poetic image, action, or contrasting half of a couplet makes a useful cue.
// Keep fragments tied to their work; punctuation and answers come from the local edition.
const poemTargets: Record<string, string> = {
  'jing-ye-si': '床前 明月光 地上霜 举头 低头 故乡',
  'chi-shang': '小娃 小艇 白莲 踪迹 浮萍 一道开',
  'xiao-chi': '泉眼 无声 细流 树阴 晴柔 小荷 尖尖角 蜻蜓',
  'chun-xiao': '春眠 啼鸟 夜来 风雨声 花落 知多少',
  'xun-yin-zhe': '松下 童子 采药 山中 云深 不知处',
  'zeng-wang-lun': '乘舟 岸上 踏歌声 桃花潭水 深千尺 送我情',
  'hua-ji': '红冠 雪白 平生 言语 千门 万户',
  'mei-hua': '墙角 数枝梅 凌寒 独自开 雪 暗香',
  'xiao-er-chui-diao': '稚子 垂纶 草映身 路人 招手 鱼惊',
  'deng-guan-que-lou': '白日 依山尽 黄河 入海流 千里目 一层楼',
  'wang-lu-shan-pu-bu': '香炉 紫烟 瀑布 前川 飞流 直下 三千尺 银河 九天',
  'jiang-xue': '千山 鸟飞绝 万径 人踪灭 孤舟 独钓 寒江雪',
  'chi-le-ge': '阴山 穹庐 四野 苍苍 茫茫 风吹草低见牛羊 牛羊',
  'ye-su-shan-si': '危楼高百尺 高百尺 手可摘星辰 星辰 高声语 天上人',
  'yong-liu': '碧玉 一树高 万条 绿丝绦 细叶 二月春风似剪刀 春风 剪刀',
  'cun-ju': '草长 莺飞 二月天 杨柳 春烟 儿童 散学 东风 纸鸢',
  'fu-de-gu-yuan-cao': '原上草 一岁 枯荣 野火 春风',
  'jue-ju': '黄鹂 翠柳 白鹭 青天 西岭 千秋雪 东吴 万里船',
  'xiao-chu-jing-ci-si': '西湖 六月 风光 四时 莲叶 无穷碧 荷花 别样红',
  'min-nong': '春种 秋收 四海 闲田 农夫',
  'jiang-shang-yu-zhe': '江上 往来 鲈鱼 一叶舟 风波',
}

// These answers have been observed at exactly these positions, not just on the same topic.
const sampleSheet = 'https://zy.21cnjy.com/27286821'
const textbookExercise = 'https://www.yeyulingfeng.com/wendang/91710557.html'
const evidencedTargets: Record<string, { terms: string[]; source: string }> = {
  'mei-hua': { terms: ['数枝梅', '独自开'], source: sampleSheet },
  'deng-guan-que-lou': { terms: ['依山尽', '入海流'], source: sampleSheet },
  'ye-su-shan-si': { terms: ['危楼高百尺', '手可摘星辰'], source: sampleSheet },
  'chi-le-ge': { terms: ['风吹草低见牛羊'], source: sampleSheet },
  '与朋友交，言而有信。': { terms: ['言而有信'], source: sampleSheet },
  'yong-liu': { terms: ['二月春风似剪刀'], source: textbookExercise },
  'cun-ju': { terms: ['草长', '二月天', '春烟'], source: textbookExercise },
}

const accumulationTargets: Record<string, string> = {
  '予人玫瑰，手有余香。': '玫瑰 余香',
  '平时肯帮人，急时有人帮。': '平时 急时',
  '与其锦上添花，不如雪中送炭。': '锦上添花 雪中送炭',
  '白马西风塞上，杏花烟雨江南。': '白马 西风 杏花 烟雨 江南',
  '清风明月本无价，近水远山皆有情。': '清风 明月 近水 远山',
  '十年树木，百年树人。': '十年 树木 百年 树人 人',
  '树高百尺，叶落归根。': '百尺 叶落 归根',
  '树无根不长，人无志不立。': '根 志',
  '黑发不知勤学早，白首方悔读书迟。': '黑发 勤学 白首 读书',
  '一日读书一日功，一日不读十日空。': '读书 一日功 十日空',
  '书山有路勤为径，学海无涯苦作舟。': '书山 有路 学海 无涯',
  '穷且益坚，不坠青云之志。': '益坚 青云',
  '与朋友交，言而有信。': '朋友 有信',
  '不以规矩，不能成方圆。': '规矩 方圆',
  '朝霞不出门，晚霞行千里。': '朝霞 晚霞 出门 千里',
  '有雨山戴帽，无雨半山腰。': '有雨 无雨 山腰',
  '早晨下雨当日晴，晚上下雨到天明。': '早晨 晚上 日晴 天明',
  '蚂蚁搬家蛇过道，大雨不久要来到。': '蚂蚁 搬家 过道 大雨',
  '读万卷书，行万里路。': '万卷书 万里路',
  '读书破万卷，下笔如有神。': '读书 万卷 下笔',
  '失信不立。': '失信 立',
  '诚信者，天下之结也。': '诚信 天下',
  '小信成则大信立。': '小信 大信',
  '有志者事竟成。': '有志 事竟成',
  '志当存高远。': '高远',
}

interface Passage {
  id: string
  unit: number
  lesson?: number
  lessonKey?: string
  title: string
  text: string
  targets: string[]
  evidence?: { terms: string[]; source: string }
}

function accumulationPassages(book: ChineseBookSlug): Passage[] {
  return getBookAccumulation(book).flatMap(block => block.items.map(item => {
    const text = item.answer ? item.text + '——' + item.answer : item.text
    const clauses = text.match(/[\u3400-\u9fff]+/g) ?? []
    const evidence = evidencedTargets[text] ?? (text.startsWith('一九二九不出手，')
      ? { terms: ['一九二九不出手'], source: sampleSheet }
      : undefined)
    const targets = (accumulationTargets[text] ?? '').split(' ').filter(Boolean)
    if (block.kind === 'idiom_4' && text.length === 4) {
      targets.push(text.slice(0, 2), text.slice(2))
    } else if (item.answer) {
      targets.push(item.answer)
    } else if (clauses.length > 1) {
      targets.push(...clauses.filter(clause => clause.length <= 7))
    }
    const title = block.lessonTitle ? `《${block.lessonTitle}》课后积累` : item.source ?? '日积月累'
    return { id: text, title, unit: block.unit, lessonKey: block.lessonKey, text, targets, evidence }
  }))
}

export function recitationQuestions(
  book: ChineseBookSlug, units: ReadonlySet<number>, kind: Extract<SpecialKind, 'poem' | 'accumulation'>,
  learnedBy: ReadonlyMap<string, number>,
  holds?: readonly string[],
): SpecialQuestion[] {
  const poems = getBookPoems(book, holds).filter(p => kind === 'poem' || p.source === 'garden')
  const passages: Passage[] = poems.map(p => ({
    id: p.id, unit: p.unit, lesson: p.source === 'lesson' ? p.lesson : undefined, title: p.title, text: p.lines.join(''),
    targets: (poemTargets[p.id] ?? '').split(' ').filter(Boolean), evidence: evidencedTargets[p.id],
  }))
  if (kind === 'accumulation') passages.push(...accumulationPassages(book))

  const questions = new Map<string, SpecialQuestion>()
  for (const passage of passages) {
    if (!units.has(passage.unit)) continue
    const blanks = new Map<string, SpecialQuestion>()
    const lessonKey = passage.lessonKey ?? `u${passage.unit}-${passage.lesson ? `l${passage.lesson}` : 'garden'}`
    if (holds?.includes(`poem:${passage.id}`) || isTextHeld(holds, lessonKey, passage.text)) continue
    const learned = (ch: string) => (learnedBy.get(ch) ?? Infinity) <= passage.unit
    const add = (start: number, answer: string, source?: string) => {
      const before = passage.text.slice(0, start)
      const after = passage.text.slice(start + answer.length)
      if (before.includes(answer) || after.includes(answer)) return
      // Garden poems retain their key when reached through either practice mode.
      const key = [book, 'blank', passage.id, start, answer.length].join(':')
      if (!blanks.has(key)) blanks.set(key, {
        key, unit: passage.unit, lessonKey, kind, title: passage.title, before, after, answer, source,
      })
    }
    for (const target of new Set([...(passage.evidence?.terms ?? []), ...passage.targets])) {
      const start = passage.text.indexOf(target)
      if (start < 0) continue
      if ([...target].every(learned)) {
        add(start, target, passage.evidence?.terms.includes(target) ? passage.evidence.source : undefined)
      } else {
        // Leave unlearned characters in context; a partial target is a new exercise
        // and must never inherit an attribution for the original whole phrase.
        for (let i = 0; i < target.length; i++) {
          if (learned(target[i]) && !'之其而以于的则不有'.includes(target[i])) add(start + i, target[i])
        }
      }
    }
    for (const q of [...blanks.values()].sort((a, b) => a.before.length - b.before.length)) {
      if (!questions.has(q.key)) questions.set(q.key, q)
    }
  }
  return [...questions.values()]
}
