import { accumulationTopics, type AccumulationScores, type Page, type RecordRow } from '@rosie/workbook'
import { questionsFor, reference, type Question } from '@rosie/workbook/accumulation'
import { today } from './attempt'

export type Item = {
  page: Page
  index: number
  q: Question
  score?: AccumulationScores[number]
  wrong: boolean
}
export function studyItems(pages: Page[], records: RecordRow[]): Item[] {
  const saved = new Map(records.map(r => [r.page_key, r.summary]))
  return pages.flatMap(page => {
    const summary = saved.get(page.key)
    return questionsFor(page.accumulation!).map((q, index) => ({
      page, index, q, score: summary?.accumulation?.[index],
      wrong: !!summary?.wrong.includes(index) && (page.accumulation?.kind !== 'exam' || summary.done),
    }))
  })
}

export function accuracy(items: Item[]) {
  const graded = items.filter(item => item.score)
  const correct = graded.filter(item => item.score?.first).length
  const count = graded.length
  const rate = count ? correct / count : 0
  return { count, rate, label: count ? Math.round(rate * 100) + '%（' + correct + '/' + count + '）' : '未练' }
}

// 同单元里还有多个考点。只看正确句和题干，避免把干扰项当成要复习的内容。
const cues = [
  [/王安石|作者/, /角|数枝/, /凌寒|严寒|寒冷/, /遥|远远/, /暗香|花香|香气/],
  [/一九二九|不出手|衣袖/, /三九四九|冰上/, /五九六九|看柳/, /七九|河开/, /八九|雁来/, /九九加|耕牛|春耕/],
  [/胡令能|作者/, /稚子|蓬头|垂纶/, /侧坐|莓苔|草映身/, /借问|招手/, /鱼惊|不应人|惊动/],
  [/图画|文章/, /白马|塞上|江南/, /清风|无价|近水/, /山头|水尾|锁雾/],
  [/黑发|白首|趁早/, /一日|十日|天天/, /书山|学海|为径|作舟/],
  [/有志者|竟成|后汉书/, /高远|诸葛亮/, /益坚|青云|王勃/],
  [/李白|作者/, /危楼|百尺|夸张/, /摘星|星辰/, /高声|恐惊|天上人/],
  [/己所不欲|勿施|替别人/, /朋友交|有信|守信/, /规矩|方圆|规则/],
]

function focus(q: Question) {
  const sentence = q.kind === 'fill'
    ? q.parts.map((s, i) => s + (q.blanks[i] ?? '')).join('')
    : reference(q) + q.prompt
  return cues[q.unit - 1].filter(pattern => pattern.test(sentence))
}

export function recommend(practice: Item[], source?: Question, day = today()) {
  const targets = source ? focus(source) : []
  function priority(item: Item) {
    const same = targets.some(pattern => focus(item.q).includes(pattern))
    const preferred = source?.kind === 'fill' ? item.q.kind === 'fill' : item.page.accumulation?.kind === 'use'
    return (same ? 0 : 2) + (preferred ? 0 : 1)
  }
  return practice.filter(item => item.q !== source && (item.score?.lastDay ?? -1) < day)
    .sort((a, b) => Number(!!a.score) - Number(!!b.score) || priority(a) - priority(b) ||
      (a.score?.lastDay ?? 0) - (b.score?.lastDay ?? 0)).at(0)
}

export function byUnit(items: Item[]) {
  const day = today()
  return accumulationTopics.map((title, i) => {
    const all = items.filter(item => item.q.unit === i + 1)
    const practice = all.filter(item => ['variant', 'use'].includes(item.page.accumulation!.kind))
    const stats = accuracy(practice)
    const wrong = all.filter(item => item.wrong)
    const source = all.filter(item => item.score?.wrongDay !== undefined)
      .sort((a, b) => b.score!.wrongDay! - a.score!.wrongDay!)[0]
    const since = source?.score?.wrongDay
    // 订正原错题不能抵消隔日复习。到期未练时合并为最近一次，不叠加补交。
    const interval = since === undefined ? undefined : [7, 3, 1].find(n => day >= since + n)
    const due = since !== undefined && interval && !practice.some(item =>
      item !== source && item.score && item.score.lastDay >= since + interval) ? interval : 0
    const weak = stats.count >= 3 && stats.rate < 0.8
    const label = !stats.count ? '未练新题' : stats.count < 3 ? '继续探索' : weak ? '重点加强'
      : stats.count >= 5 && stats.rate >= 0.9 && !wrong.length ? '已掌握' : '再巩固'
    return { title, all, wrong, stats, label, due, weak, suggestion: recommend(practice, source?.q, day) }
  })
}

export function itemHref(item: Item) {
  return '/workbook/' + item.page.key + '?q=' + item.index + (item.score ? '&mode=review' : '')
}
