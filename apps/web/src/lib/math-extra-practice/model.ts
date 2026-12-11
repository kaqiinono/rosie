import type { VerticalDigitPuzzleSpec } from '@rosie/core'
import { listPuzzleBlanks } from '@rosie/math-kit/utils/vertical-digit-puzzle'
import { readSettings, type LessonMenu, type WorksheetFigure, type WorksheetSettings } from '@rosie/math-content/utils/g2/worksheets/model'

export const EXTRA_PRACTICE_API = '/api/math/extra-practice'
export const EXTRA_PRACTICE_LIMIT = 600
export const EXTRA_PRACTICE_HISTORY_PAGE = 30
export const EXTRA_ANSWER_MAX_LENGTH = 1000

export type ExtraMode = WorksheetSettings['mode']
export type ExtraGroupSelection = WorksheetSettings['groups']
export type ExtraLessonSelection = { grade?: number; seq: number; groups?: ExtraGroupSelection }
export type ExtraAnswers = Record<string, string[]>
export type ExtraResult = { correct: number; graded: number; checks: Record<string, boolean> }

export type ExtraQuestionView = {
  id: string
  text: string
  type: string
  variant?: string
  sharedStem?: string
  figure?: WorksheetFigure
  verticalPuzzle?: Omit<VerticalDigitPuzzleSpec, 'solutionFills'>
  fields: { label: string; kind: 'number' | 'choice' | 'set' | 'sequence' }[]
  answer?: string
  answerFigure?: WorksheetFigure
}

/** An editable grid saves one digit per blank in b0, b1, … order. */
export function extraAnswerSlotCount({ fields, verticalPuzzle }: Pick<ExtraQuestionView, 'fields' | 'verticalPuzzle'>) {
  return verticalPuzzle && !verticalPuzzle.readonly ? listPuzzleBlanks(verticalPuzzle).length : fields.length
}

export type ExtraSectionView = {
  grade?: number
  seq: number
  title: string
  instruction?: string
  questions: ExtraQuestionView[]
}

export type ExtraPaperSummary = {
  id: string
  title: string
  questionCount: number
  createdAt: string
  submittedAt: string | null
}

export type ExtraPaper = ExtraPaperSummary & {
  sections: ExtraSectionView[]
  answers: ExtraAnswers
  result: ExtraResult | null
  revision: number
}

export const standardModes = [
  { value: 'groups', label: '普通卷', description: '每个所选大类随机出一道' },
  { value: 'variants', label: '全变式卷', description: '每个所选变式出一道' },
  { value: 'custom', label: '自选卷', description: '自定每个大类的题量' },
] as const

type ExtraModeOption = { value: ExtraMode; label: string; description: string }

export function extraModeOptions(menu: LessonMenu): ExtraModeOption[] {
  const modes: ExtraModeOption[] = [...standardModes]
  if (menu.groups.some(group => group.variants.some(variant => variant.classic))) {
    modes.push({ value: 'classic', label: '经典 24 型', description: '经典题型各出一道' })
  }
  if (menu.groupingPractice?.length) {
    modes.push({ value: 'grouping-practice', label: '分组练习', description: '根据头数或腿数关系配成最小的一组，按题目要求画图。' })
  }
  if (menu.supplementPractice?.count) {
    modes.push({ value: 'supplement-practice', label: '补充条件专项', description: '每个小问使用所在题组的共同条件，分别求鸡和兔的只数。' })
  }
  return [...modes, ...(menu.practices ?? []).map(practice => ({ value: practice.mode, label: practice.title, description: practice.description }))]
}

export function isConfigurableExtraMode(mode: ExtraMode) {
  return mode === 'groups' || mode === 'variants' || mode === 'custom'
}

export function extraWorksheetSettings(menu: LessonMenu, mode: ExtraMode, groups?: ExtraGroupSelection) {
  if (!extraModeOptions(menu).some(item => item.value === mode)) throw new Error('有讲次不支持所选组卷方式。')
  const query = new URLSearchParams({ mode })
  if (groups && isConfigurableExtraMode(mode)) {
    const groupIds = new Set(menu.groups.map(group => group.id))
    if (Object.keys(groups).some(id => !groupIds.has(id))) throw new Error('有未识别的题型，请重新选择。')
    query.set('fixed', '1')
    for (const [id, selection] of Object.entries(groups)) {
      query.set(`g-${id}`, `${mode === 'custom' && selection.variants.length ? selection.count : 1}:${selection.variants.join(',')}`)
    }
  }
  return readSettings(menu, query)
}
