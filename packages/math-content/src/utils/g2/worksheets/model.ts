import type { VerticalDigitPuzzleSpec } from '@rosie/core'

export type WorksheetFigure =
  | { kind: 'text'; lines: string[] }
  | { kind: 'svg'; viewBox: string; paths: { d: string; fill?: string; stroke?: string; dash?: string }[]; labels?: { x: number; y: number; text: string }[] }
  | { kind: 'images'; images: { src: string; alt: string }[] }

export type QuestionContent = {
  text: string
  answer: string
  figure?: WorksheetFigure
  answerFigure?: WorksheetFigure
  gradingAnswer?: string
  verticalPuzzle?: VerticalDigitPuzzleSpec
}
export type WorksheetRandom = { int(min: number, max: number): number; pick<T>(items: readonly T[]): T }
export type Original = string | { id: string; answer: string }
type Generator = (random: WorksheetRandom) => QuestionContent

type WorksheetVariant = {
  id: string
  label: string
  generate: Generator
  originals: readonly Original[]
  classic?: boolean
}

export function variant(id: string, label: string, generate: Generator, originals: readonly Original[] = []): WorksheetVariant {
  return { id, label, generate, originals }
}

export function group(id: string, label: string, variants: ReturnType<typeof variant>[]) {
  return { id, label, variants }
}

type WorksheetGroup = ReturnType<typeof group>
type MenuGroup = { id: string; label: string; variants: Pick<WorksheetVariant, 'id' | 'label' | 'classic'>[] }
type SupplementPractice = { count: number; generate(random: WorksheetRandom): WorksheetQuestion[] }
type LessonPracticeMenu = {
  mode: 'balance-couplets' | 'balance-calculation' | 'relationship-diagram' | 'relationship-calculation'
  title: string
  description: string
  example: string
  count: number
}
export type LessonPractice = LessonPracticeMenu & SupplementPractice

export type WorksheetLesson = {
  grade?: number; seq: number; title: string; groups: WorksheetGroup[]; groupingPractice?: WorksheetGroup[]; supplementPractice?: SupplementPractice
  practices?: LessonPractice[]
}
export type LessonMenu = {
  grade?: number; seq: number; title: string; groups: MenuGroup[]; groupingPractice?: MenuGroup[]; supplementPractice?: Pick<SupplementPractice, 'count'>
  practices?: LessonPracticeMenu[]
}

export type WorksheetQuestion = QuestionContent & {
  type: string
  variant?: string
  source?: '生成新题' | '题库原题'
  originalId?: string
  sharedStem?: string
  // Stored once on the first question so existing JSON snapshots and the list API remain compatible.
  settings?: string
}

export type WorksheetSettings = {
  mode: 'groups' | 'variants' | 'custom' | 'classic' | 'grouping-practice' | 'supplement-practice' | LessonPracticeMenu['mode']
  source: 'generated' | 'bank'
  groups: Record<string, { variants: string[]; count: number }>
  fixedCount?: number
}

export function isGeneratedPractice(mode: WorksheetSettings['mode']) {
  return mode === 'grouping-practice' || mode === 'supplement-practice'
    || mode === 'balance-couplets' || mode === 'balance-calculation'
    || mode === 'relationship-diagram' || mode === 'relationship-calculation'
}

export function lessonMenu({ grade, seq, title, groups, groupingPractice, supplementPractice, practices }: WorksheetLesson): LessonMenu {
  const toMenuGroup = ({ id, label, variants }: WorksheetGroup): MenuGroup => ({
    id, label, variants: variants.map(({ id, label, classic }) => ({ id, label, classic })),
  })
  return {
    ...(grade !== undefined && { grade }), seq, title, groups: groups.map(toMenuGroup),
    ...(groupingPractice && { groupingPractice: groupingPractice.map(toMenuGroup) }),
    ...(supplementPractice && { supplementPractice: { count: supplementPractice.count } }),
    ...(practices && { practices: practices.map(({ mode, title, description, example, count }) => ({ mode, title, description, example, count })) }),
  }
}

// Only overrides travel in the URL. Group and variant IDs stay stable when the catalog is reordered.
export function readSettings(lesson: LessonMenu, search: URLSearchParams): WorksheetSettings {
  const mode = search.get('mode')
  const source = search.get('source')
  if (source && source !== 'bank' && source !== 'generated') throw new Error('题目来源无效')
  const selectedSource = source === 'bank' ? 'bank' : 'generated'
  const groups: WorksheetSettings['groups'] = {}
  const practice = lesson.practices?.find(practice => practice.mode === mode)
  if (practice) return { mode: practice.mode, source: 'generated', groups, fixedCount: practice.count }
  if (mode === 'supplement-practice') {
    if (!lesson.supplementPractice?.count) throw new Error('该讲不支持补充条件专项')
    return { mode, source: 'generated', groups, fixedCount: lesson.supplementPractice.count }
  }
  if (mode === 'grouping-practice') {
    if (!lesson.groupingPractice?.length) throw new Error('该讲不支持分组练习')
    for (const group of lesson.groupingPractice) {
      groups[group.id] = { count: 1, variants: group.variants.map(v => v.id) }
    }
    return { mode, source: 'generated', groups }
  }
  if (mode === 'classic') {
    for (const group of lesson.groups) {
      groups[group.id] = { count: 1, variants: group.variants.filter(v => v.classic).map(v => v.id) }
    }
    if (!Object.values(groups).some(group => group.variants.length)) throw new Error('该讲不支持经典题型组卷')
    return { mode, source: selectedSource, groups }
  }
  if (mode && mode !== 'groups' && mode !== 'variants' && mode !== 'custom') throw new Error('组卷方式无效')
  for (const group of lesson.groups) {
    const raw = search.get('g-' + group.id)
    const [quantity = '1', selection = search.get('fixed') === '1' ? '' : '*'] = raw === null ? [] : raw.split(':')
    const count = Number(quantity)
    const ids = group.variants.map(v => v.id)
    const selected = selection === '*' ? ids : selection.split(',').filter(Boolean)
    if (!/^\d+$/.test(quantity) || count < 1 || count > 200 || selected.some(id => !ids.includes(id))) {
      throw new Error('所选题型或题量无效，请重新选择。')
    }
    groups[group.id] = { count, variants: [...new Set(selected)] }
  }
  return { mode: mode === 'variants' || mode === 'custom' ? mode : 'groups', source: selectedSource, groups }
}

export function settingsQuery(lesson: LessonMenu, options: WorksheetSettings, freeze = false): string {
  const search = new URLSearchParams()
  const fixedMode = options.mode === 'classic' || isGeneratedPractice(options.mode)
  // Freeze editable selections. Fixed modes use their own templates.
  if (freeze && !fixedMode) search.set('fixed', '1')
  if (options.mode !== 'groups') search.set('mode', options.mode)
  if (options.source !== 'generated') search.set('source', options.source)
  if (fixedMode) return search.toString()
  for (const group of lesson.groups) {
    const selection = options.groups[group.id]
    const all = selection.variants.length === group.variants.length
    const count = options.mode === 'custom' && selection.variants.length ? selection.count : 1
    if (freeze || !all || count !== 1) {
      search.set('g-' + group.id, count + ':' + (all && !freeze ? '*' : selection.variants.join(',')))
    }
  }
  return search.toString()
}

export function groupCount(mode: WorksheetSettings['mode'], selection: WorksheetSettings['groups'][string]) {
  if (!selection.variants.length) return 0
  if (mode === 'groups') return 1
  return mode === 'custom' ? selection.count : selection.variants.length
}

export function questionCount(settings: WorksheetSettings) {
  return settings.fixedCount ?? Object.values(settings.groups).reduce((sum, group) => sum + groupCount(settings.mode, group), 0)
}

export function seededRandom(seed: number): WorksheetRandom {
  let state = seed >>> 0
  function int(min: number, max: number) {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0
    return min + Math.floor(state / 0x100000000 * (max - min + 1))
  }
  return { int, pick: items => items[int(0, items.length - 1)] }
}

export function shuffled<T>(items: readonly T[], random: WorksheetRandom): T[] {
  const result = [...items]
  for (let i = result.length - 1; i > 0; i--) {
    const j = random.int(0, i)
    ;[result[i], result[j]] = [result[j], result[i]]
  }
  return result
}

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function validFigure(value: unknown): boolean {
  if (!record(value)) return false
  if (value.kind === 'text') return Array.isArray(value.lines) && value.lines.every(line => typeof line === 'string')
  if (value.kind === 'images') return Array.isArray(value.images) && value.images.every(image =>
    record(image) && typeof image.alt === 'string' && typeof image.src === 'string' &&
    /^data:image\/(?:png|jpe?g|gif|webp|avif|svg\+xml);base64,/.test(image.src))
  if (value.kind !== 'svg' || typeof value.viewBox !== 'string' || !Array.isArray(value.paths)) return false
  const safePaint = (color: unknown) => color === undefined || (typeof color === 'string' && /^(?:[\w-]+|#[\da-fA-F]{3,8})$/.test(color))
  return value.paths.every(path => record(path) && typeof path.d === 'string' && safePaint(path.fill) &&
    safePaint(path.stroke) && (path.dash === undefined || typeof path.dash === 'string')) &&
    (value.labels === undefined || (Array.isArray(value.labels) && value.labels.every(label =>
      record(label) && typeof label.x === 'number' && typeof label.y === 'number' && typeof label.text === 'string')))
}

export function isWorksheetQuestion(value: unknown): value is WorksheetQuestion {
  return record(value) && typeof value.type === 'string' && typeof value.text === 'string' &&
    typeof value.answer === 'string' &&
    (value.variant === undefined || typeof value.variant === 'string') &&
    (value.originalId === undefined || typeof value.originalId === 'string') &&
    (value.sharedStem === undefined || typeof value.sharedStem === 'string') &&
    (value.source === undefined || value.source === '生成新题' || value.source === '题库原题') &&
    (value.settings === undefined || typeof value.settings === 'string') &&
    (value.figure === undefined || validFigure(value.figure)) &&
    (value.answerFigure === undefined || validFigure(value.answerFigure))
}
