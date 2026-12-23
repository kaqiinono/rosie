import { WRITING_AIDS } from '../types/chineseCharData'
import type { SpecialQuestion } from './bank'
import { isG2aDictation, isOptionalWriting, type SpecialCell } from './types'

export type LessonProgress = { strokes: SpecialCell['strokes']; mistakes: number; complete: boolean }
export type WritingState = {
  cells: SpecialCell[]
  mode: 'independent' | 'animate' | 'trace'
  trace: SpecialCell
  lessons: (LessonProgress | null)[]
}
export type WritingDraft = WritingState & { version: string }

export function emptyWriting(question: SpecialQuestion, autoSkip = true): WritingState {
  const skipNew = autoSkip && isG2aDictation(question)
  return {
    mode: 'independent', trace: { strokes: [], recognized: null },
    lessons: Array.from(question.answer, () => null),
    cells: Array.from(question.answer, (_, index): SpecialCell => {
      const optional = isOptionalWriting(question, index)
      const cell: SpecialCell = { strokes: [], recognized: null }
      if (question.kind === 'character' || optional) cell.writingAids = []
      if (optional && skipNew) {
        cell.skipped = true
        // 跳过的字格直接显示范字。重新开始练写也要保留看过范字的记录。
        cell.writingAids = ['outline']
      }
      return cell
    }),
  }
}

function record(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value)
}

function coordinate(value: unknown): value is number {
  return typeof value === 'number' && value >= 0 && value <= 1000
}

// Shared by the server and the browser. Never hydrate scores, selections or recognition
// results from an unsubmitted draft. Empty required cells are valid until submission.
export function parseWritingDraft(question: SpecialQuestion, value: unknown, restore?: { autoSkip: boolean }): WritingDraft | null {
  if (!record(value) || typeof value.version !== 'string' ||
    !/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(value.version)) return null
  // 保留原来的手动练写选择，仅在恢复旧二上快照时纠正失效的字位。
  const state = emptyWriting(question, false)
  const g2a = isG2aDictation(question)
  // A choice checkpoint records the reservation only. A selection is a submission.
  if (question.choice || question.choicePool || question.kind === 'radical' || question.kind === 'stroke-order') {
    return { ...state, version: value.version }
  }
  const { mode, cells, trace, lessons } = value
  const single = question.kind === 'character'
  if (mode !== 'independent' && !(single && (mode === 'trace' || mode === 'animate'))) return null
  if (!Array.isArray(cells) || cells.length !== state.cells.length ||
      !Array.isArray(lessons) || lessons.length !== cells.length) return null

  let points = 0
  function readInk(ink: unknown) {
    if (!Array.isArray(ink) || ink.length > 64) return null
    const strokes: SpecialCell['strokes'] = []
    for (const stroke of ink) {
      if (!Array.isArray(stroke) || !stroke.length || stroke.length > 192) return null
      points += stroke.length
      if (points > 96000) return null
      const line = []
      for (const point of stroke) {
        if (!record(point) || !coordinate(point.x) || !coordinate(point.y)) return null
        line.push({ x: point.x, y: point.y })
      }
      strokes.push(line)
    }
    return strokes
  }

  function progress(item: unknown): LessonProgress | null {
    if (!record(item) || typeof item.complete !== 'boolean' || !Number.isSafeInteger(item.mistakes) ||
        Number(item.mistakes) < 0) return null
    const strokes = readInk(item.strokes)
    if (!strokes || (item.complete && !strokes.length)) return null
    return { strokes, mistakes: Number(item.mistakes), complete: item.complete }
  }

  for (const [i, cell] of cells.entries()) {
    if (!record(cell)) return null
    const strokes = readInk(cell.strokes)
    if (!strokes || (cell.skipped !== undefined && typeof cell.skipped !== 'boolean')) return null
    const optional = isOptionalWriting(question, i)
    // 恢复时题面可能已按新范围校正。只有旧稿能保留原选写格的辅助轨迹；
    // 新的暂存请求仍须按服务端原快照验证，不接受必写字的跳过标记。
    const oldOptional = g2a && !optional && (question.unlearned?.includes(i) ||
      (restore && (cell.skipped || cell.writingAids !== undefined || lessons[i] !== null)))
    if (cell.skipped && (strokes.length || (!optional && !(restore && oldOptional)))) return null
    const next = state.cells[i]
    next.strokes = strokes
    if (optional && cell.skipped) next.skipped = true
    if (next.writingAids || oldOptional) {
      // 旧词语题未记录写字辅助。只有原先没标选写、仍未作答的格子需要补给范字。
      const missing = g2a && cell.writingAids === undefined
      const aids = missing ? [] : cell.writingAids
      if (!Array.isArray(aids)) return null
      next.writingAids = WRITING_AIDS.filter(aid => aids.includes(aid))
      if (next.writingAids.length !== aids.length) return null
      if (restore && g2a) {
        if (optional && restore.autoSkip && missing && !strokes.length && lessons[i] === null) next.skipped = true
        if ((cell.skipped || next.skipped || lessons[i] !== null) && !next.writingAids.includes('outline')) {
          next.writingAids.push('outline')
        }
      }
    }
    if (lessons[i] !== null) {
      const saved = progress(lessons[i])
      if ((!optional && !oldOptional) || !saved) return null
      state.lessons[i] = saved
    }
  }
  if (single) {
    if (!record(trace)) return null
    const saved = progress({ strokes: trace.strokes, mistakes: trace.mistakes ?? 0, complete: trace.guided ?? false })
    if (!saved) return null
    state.trace = { strokes: saved.strokes, guided: saved.complete, mistakes: saved.mistakes,
      recognized: saved.complete ? question.answer : null }
  }
  return { ...state, mode, version: value.version }
}
