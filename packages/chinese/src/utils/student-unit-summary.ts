import type { ChineseBookSlug } from './chinese-books'
import type { ChineseUnitEntry } from './g1b/types'
import type { SummaryRow } from './unit-summary-types'

export type StudentItem = Pick<SummaryRow,
  'key' | 'section' | 'alsoIn' | 'lesson' | 'label' | 'pinyin' | 'detail' | 'examples'
> & { tag?: string }

export type StudentGroup = { title: string; rows: StudentItem[]; folded?: boolean }
type StudentSection = { name: string; groups: StudentGroup[] }

const isIn = (row: SummaryRow, section: string) => row.section === section || row.alsoIn?.includes(section)
const dictation = ['会写词', '清单听写', '清单补充词', '老师补充词']
const phrases = ['一字组多词', '词语搭配', '表示动作的词语', '量词', '四字词语', '描写颜色的词语', '拟声词', '词语理解', '读一读，记一记']
const garden = ['背诵范围', '课文背诵', '古诗词', '日积月累 · 古诗词', '积累主题', '日积月累', '课后积累', '书写提示', '语文园地与拓展', '快乐读书吧']

function groupReadings(rows: SummaryRow[]): StudentItem[] {
  const grouped = new Map<string, StudentItem>()
  for (const row of rows) {
    const match = row.label.match(/^(\S)\s+(.+)$/)
    if (!match) {
      grouped.set(row.key, row)
      continue
    }
    const [, char, reading] = match
    const previous = grouped.get(char)
    if (previous) previous.detail = [previous.detail, reading].join('\n')
    else grouped.set(char, { ...row, label: char, detail: reading })
  }
  return [...grouped.values()]
}

// 课文理解、仿写有不带标题的续行。审核暂停造成断行时，不把后文拼到上一题。
function follows(previous: SummaryRow | undefined, row: SummaryRow) {
  if (!previous) return false
  const [page, index] = previous.key.split(/:(?=\d+$)/)
  return row.key === page + ':' + (Number(index) + 1)
}

function sentenceGroups(rows: SummaryRow[]): StudentGroup[] {
  const groups: StudentGroup[] = []
  let title = ''
  let current: StudentItem | undefined
  rows.forEach((row, i) => {
    if (!follows(rows[i - 1], row)) {
      current = undefined
      title = ''
    }
    if (/^(仿照例句|把事物写得|仿写语言)/.test(row.label)) {
      title = row.label
      current = undefined
      groups.push({ title, rows: [] })
      return
    }
    if (!current || row.label.includes('例句：')) {
      current = { ...row }
      if (groups.at(-1)?.title !== title) groups.push({ title, rows: [] })
      groups.at(-1)!.rows.push(current)
    } else {
      current.detail = [current.detail, row.label].filter(Boolean).join('\n')
    }
  })
  return groups
}

function lessonGroups(rows: SummaryRow[], unit: ChineseUnitEntry): StudentGroup[] {
  const groups = new Map<string, StudentItem[]>(unit.lessons.map(l => [l.title, []]))
  let title = ''
  rows.forEach((row, i) => {
    const text = row.label.match(/^《([^》]+)》/)?.[1]
    if (row.lesson) title = row.lesson
    else if (text) title = unit.lessons.find(l => l.subPoems?.includes(text))?.title ?? text
    else if (!follows(rows[i - 1], row)) title = '课文理解'
    const list = groups.get(title) ?? []
    list.push({ ...row, lesson: undefined })
    groups.set(title, list)
  })
  return Array.from(groups, ([title, rows]) => ({ title, rows }))
}

// 「一字组多词」没有课名。只合并能对应到同一课的词，保留课名和原栏目供搜索。
function mergeWordSets(vocabulary: Map<string, SummaryRow[]>) {
  const recall = vocabulary.get('读一读，记一记')!
  const covered = new Set<string>()
  const sets = vocabulary.get('一字组多词')!.map(row => {
    const words = row.label.match(/（(.+)）$/)?.[1].split('、') ?? []
    const matches = recall.filter(item => words.includes(item.label))
    if (!matches.length || new Set(matches.map(item => item.lesson)).size !== 1) return row
    matches.forEach(item => covered.add(item.key))
    return { ...row, lesson: matches[0].lesson, alsoIn: [...(row.alsoIn ?? []), '读一读，记一记'] }
  })
  vocabulary.set('一字组多词', sets)
  vocabulary.set('读一读，记一记', recall.filter(row => !covered.has(row.key)))
}

/** 仅整理学生接口已经放行的内容，不改原始条目和审核键。 */
export function studentSummary(items: SummaryRow[], unit: ChineseUnitEntry, book: ChineseBookSlug): StudentSection[] {
  const bySection = (section: string) => items.filter(row => row.section === section)
  const recognize = bySection('会认字')
  const write = bySection('会写字')
  const words = items.filter(row => dictation.some(name => isIn(row, name)))
    .sort((a, b) => (a.dictationOrder ?? Number.MAX_SAFE_INTEGER) - (b.dictationOrder ?? Number.MAX_SAFE_INTEGER))
    .map(row => ({
      ...row, tag: row.section === '会写词' ? (book === 'g1b' ? '课内' : '教材') : '补充',
    }))

  // 同课同词在接口中共用一条记录，alsoIn 只表示来源。保留课次和已经核音的字卡例词。
  const examples = new Set([...recognize, ...write].flatMap(row =>
    (row.examples ?? []).map(word => 'text:' + row.key.split(':')[1] + ':' + word)))
  const assigned = new Set(words.map(row => row.key))
  const vocabulary = new Map<string, SummaryRow[]>(phrases.map(name => [name, []]))
  const extra: SummaryRow[] = []
  for (const row of items) {
    if (assigned.has(row.key) || garden.includes(row.section)) continue
    const name = phrases.find(name => isIn(row, name))
    if (name) vocabulary.get(name)!.push(row)
    else if (row.section === '拓展词语' ||
      (['组词', '清单组词'].includes(row.section) && !examples.has(row.key))) extra.push(row)
  }

  mergeWordSets(vocabulary)
  // 动作词保留园地的成对比较要求。园地仅列举已展示搭配时，省去重复列表。
  const activities = bySection('语文园地与拓展')
  const actions = vocabulary.get('表示动作的词语')!
  const comparison = actions.length && activities.find(row =>
    row.lesson === '字词句运用' && actions.every(action => row.label.includes(action.label)))
  if (comparison) {
    vocabulary.set('表示动作的词语', [comparison])
    assigned.add(comparison.key)
  }
  const pairs = new Set(vocabulary.get('词语搭配')!.map(row => row.label))
  for (const row of activities) {
    if (row.lesson !== '识字加油站') continue
    const words = row.label.replace(/。$/, '').split('、')
    if (words.length > 1 && words.every(word => pairs.has(word))) assigned.add(row.key)
  }

  return [
    { name: '会认字', groups: [{ title: '', rows: recognize }] },
    { name: '会写字', groups: [{ title: '', rows: write }] },
    { name: '听写词语', groups: [{ title: '', rows: words }] },
    { name: '易错字', groups: [
      { title: '多音字', rows: groupReadings(bySection('多音字')) },
      ...['形近字', '同音字', '归类识字', '清单补充字'].map(title => ({ title, rows: bySection(title) })),
    ] },
    { name: '词语积累', groups: [
      ...Array.from(vocabulary, ([title, rows]) => ({ title, rows })),
      { title: '拓展词语', rows: extra, folded: true },
    ] },
    { name: '句式仿写', groups: sentenceGroups(bySection('重点句式')) },
    { name: '课文复习', groups: lessonGroups([...bySection('课后学习要求'), ...bySection('课文理解')], unit) },
    { name: '园地与背诵', groups: garden.map(title => ({
      title, rows: bySection(title).filter(row => !assigned.has(row.key)),
    })) },
  ]
}

export function searchStudentSummary(sections: StudentSection[], query: string) {
  return sections.flatMap(({ name, groups }) => {
    const visible = groups.flatMap(group => {
      const rows = group.rows.filter(row => !query || [
        name, group.title, row.section, ...(row.alsoIn ?? []), row.tag, row.lesson, row.label,
        row.pinyin, row.detail, ...(row.examples ?? []),
      ].join(' ').toLowerCase().includes(query))
      return rows.length ? [{ ...group, rows, folded: group.folded && !query }] : []
    })
    const count = name === '课文复习' ? visible.length : visible.reduce((n, group) => n + group.rows.length, 0)
    return count ? [{ name, count, groups: visible }] : []
  })
}
