import { accumulationPassages } from '../../../../packages/chinese/src/special/recitation'
import {
  ACCUMULATION_KIND_LABEL,
  accumulationItemId,
  accumulationLessonKey,
  availableAccumulationItems,
} from '../../../../packages/chinese/src/utils/chinese-accumulation-helpers'
import {
  getBookAccumulation,
  getBookPoems,
} from '../../../../packages/chinese/src/utils/chinese-book-content'
import { poemAttribution } from '../../../../packages/chinese/src/utils/chinese-lesson-display'
import { chiLeReading } from '../../../../packages/chinese/src/utils/g2a/poems'
import { firstUnits } from '../../../../packages/chinese/src/utils/g2a/summary-first'
import { lastUnits } from '../../../../packages/chinese/src/utils/g2a/summary-last'

// 与单元总结一致，只借用本册本单元原句完全相符的句意，不收录清单中的异文。
function accumulationMeaning(unit: number, original: string) {
  const pages = firstUnits[unit] ?? lastUnits[unit] ?? []
  for (const page of pages) {
    if (page.section !== '日积月累') continue
    for (const row of page.items) {
      const [label, meaning] = row.split('句意：')
      if (meaning && label.includes(original)) return meaning
    }
  }
}

export type LiteratureItem = {
  sourceRef: string
  kind: 'poem' | 'accumulation'
  title: string
  bookSlug: string
  unit: number
  attribution?: string
  lines: string[]
  hint?: string
  href: string
  garden?: boolean
}

export function literatureCatalog(holds: Record<string, string[]>): LiteratureItem[] {
  const catalog: LiteratureItem[] = []
  for (const bookSlug of ['g1b', 'g2a', 'g2b'] as const) {
    for (const poem of getBookPoems(bookSlug, holds[bookSlug])) {
      catalog.push({
        sourceRef: `chinese:poem:${bookSlug}:${poem.id}`,
        kind: 'poem',
        title: poem.title,
        bookSlug,
        unit: poem.unit,
        attribution: poemAttribution(poem) || undefined,
        lines: [...poem.lines],
        hint: bookSlug === 'g2a' && poem.lines.some((line) => line.includes(chiLeReading.phrase))
          ? `“${chiLeReading.phrase}”的“${chiLeReading.char}”读 ${chiLeReading.pinyin}，同“${chiLeReading.modern}”。`
          : undefined,
        href: `/chinese/${bookSlug}/poems/${poem.id}`,
        garden: poem.source === 'garden',
      })
    }

    const passages = new Map(accumulationPassages(bookSlug).map((p) => [p.accumulationId, p] as const))
    for (const block of getBookAccumulation(bookSlug)) {
      const available = new Set(availableAccumulationItems(block, holds[bookSlug]))
      const lesson = accumulationLessonKey(block)
      // 暂停条目不改变教材原序，也不改变其余条目的引用。
      for (const [index, item] of block.items.entries()) {
        if (!available.has(item)) continue
        const id = accumulationItemId(block, index)
        const passage = passages.get(id)
        let title = ACCUMULATION_KIND_LABEL[block.kind]
        if (block.lessonTitle) title = '课后积累'
        else if (block.kind === 'idiom_4') title = '成语'
        else if (!item.source && passage && passage.title !== '日积月累') {
          title = passage.title.replace(/^《(.+)》$/, '$1')
        }
        const lines = item.answer
          ? [item.text, item.answer]
          : title === '十二生肖' && passage?.targets.length
            ? passage.targets
            : item.text.split(/(?<=[，。！？；])/)
        catalog.push({
          sourceRef: `chinese:accumulation:${bookSlug}:${id}`,
          kind: 'accumulation',
          title,
          bookSlug,
          unit: block.unit,
          attribution: item.source ?? (block.lessonTitle ? `《${block.lessonTitle}》` : undefined),
          lines,
          hint: passage?.idiom?.meaning ?? passage?.hint ??
            (bookSlug === 'g2a' ? accumulationMeaning(block.unit, item.text) : undefined),
          href: `/chinese/${bookSlug}/accumulation?unit=${block.unit}&lesson=${encodeURIComponent(lesson)}`,
          garden: !block.lessonKey,
        })
      }
    }
  }
  return catalog
}
