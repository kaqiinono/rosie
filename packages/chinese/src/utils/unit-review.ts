import type { BookReviewRow, SummaryRow } from './unit-summary-types'

export const reviewFilters = ['待审核', '家长已核对', '需修订', '已归档', '待处理', '来源差异', '全部内容'] as const
export type ReviewFilter = typeof reviewFilters[number]

const issueOrder = ['需修订', '内容变更', '读音待核', '来源冲突']
const reviewOrder = [
  '整单元查漏',
  '会认字', '会写字', '会写词', '清单听写', '清单补充词', '老师补充词', '多音字', '形近字', '同音字', '归类识字',
  '读一读，记一记', '课后积累', '古诗词', '日积月累 · 古诗词', '日积月累', '积累主题', '背诵范围',
  '语文园地与拓展', '书写提示', '快乐读书吧', '课后学习要求', '课文理解', '重点句式',
  '清单组词', '一字组多词', '词语搭配', '量词', '四字词语', '描写颜色的词语', '拟声词', '词语理解',
  '表示动作的词语', '组词', '拓展词语', '教材版次补充', '清单补充字', '课次核对',
]

export function reviewStatus(row: SummaryRow) {
  if (row.archived || (row.review?.decision === 'archived' && !row.review.changed)) return '已移出听写'
  if (row.blocked) return '需修订'
  if (row.review?.changed) return '内容变更'
  if (row.review?.decision === 'revise') return '需修订'
  if (row.review?.decision === 'approved') return '家长已核对'
  if (row.check?.kind === 'reading') return '读音待核'
  if (row.check?.kind === 'source') return '来源冲突'
  if (row.check?.kind === 'matched') return '自动核对一致'
  return '可查阅'
}

export const reviewKey = (row: BookReviewRow) => row.unit + '/' + row.key

// 自动核对结果只是提示。只有人工决定且内容未变才计入完成进度。
export function reviewStage(row: SummaryRow) {
  if (row.archived) return '已归档'
  if (!row.review || row.review.changed) return '待审核'
  if (row.review.decision === 'archived') return '已归档'
  if (row.review.decision === 'revise') return '需修订'
  return row.blocked ? '待审核' : '家长已核对'
}

export function canBatchApprove(row: SummaryRow) {
  return reviewStage(row) === '待审核' && !row.blocked && (!row.review || row.review.decision === 'approved')
}

export function canArchive(row: SummaryRow) {
  return !!row.canArchive && reviewStage(row) !== '已归档'
}

export function reviewCounts(items: SummaryRow[]) {
  const counts = { 待审核: 0, 家长已核对: 0, 需修订: 0, 已归档: 0, 待处理: 0, 来源差异: 0, 全部内容: items.length }
  for (const row of items) {
    counts[reviewStage(row)]++
    if (issueOrder.includes(reviewStatus(row))) counts.待处理++
    if (row.difference || row.check?.kind === 'source') counts.来源差异++
  }
  return counts
}

export function unitReview<T extends SummaryRow>(items: T[], filter: ReviewFilter, query: string) {
  const sections = new Map<string, T[]>()
  let pending = 0
  for (const row of items) {
    const state = reviewStatus(row)
    const issue = issueOrder.includes(state)
    if (issue) pending++
    if (filter === '待处理' && !issue) continue
    if (filter === '来源差异' && !row.difference && row.check?.kind !== 'source') continue
    if (filter !== '待处理' && filter !== '来源差异' && filter !== '全部内容' && reviewStage(row) !== filter) continue
    if (query && ![row.label, row.lesson, row.section, ...(row.alsoIn ?? []), row.pinyin, row.detail,
      ...(row.examples ?? []), ...row.sources, row.review?.note, row.difference, row.blocked, row.check?.detail, state]
      .join(' ').toLowerCase().includes(query)) continue
    // 待处理按问题归组，每个审核键只出现一次。查看原表时保留同词的不同栏目和清单顺序。
    const names = filter === '待处理' ? [state] : [row.section, ...(row.alsoIn ?? [])]
    for (const name of names) {
      const list = sections.get(name) ?? []
      list.push(row)
      sections.set(name, list)
    }
  }
  sections.get('清单听写')?.sort((a, b) => (a.unit ?? 0) - (b.unit ?? 0) || (a.dictationOrder ?? 0) - (b.dictationOrder ?? 0))
  const order = filter === '待处理' ? issueOrder : reviewOrder
  const names = [...new Set([...order, ...sections.keys()])].filter(name => sections.has(name))
  return { pending, sections: names.map(name => ({ name, count: sections.get(name)!.length, rows: sections.get(name)! })) }
}

export function reviewList(items: BookReviewRow[], filter: ReviewFilter, query: string, section: string) {
  const { sections } = unitReview(items, filter, query.trim().toLowerCase())
  // 一个词可以出现在多个栏目里。跨栏目全选、进度、提交都只按单元和审核键计一次。
  const rows = section ? sections.find(group => group.name === section)?.rows ?? []
    : [...new Map(sections.flatMap(group => group.rows.map(row => [reviewKey(row), row] as const))).values()]
  if (!section && filter === '待审核') {
    const priority = (row: SummaryRow) => Number(issueOrder.includes(reviewStatus(row)))
    rows.sort((a, b) => priority(b) - priority(a))
  }
  return { rows, sections }
}
