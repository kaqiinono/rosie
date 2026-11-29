export type WorksheetFigure =
  | { kind: 'text'; lines: string[] }
  | { kind: 'svg'; viewBox: string; paths: { d: string; fill?: string; stroke?: string; dash?: string }[]; labels?: { x: number; y: number; text: string }[] }
  | { kind: 'images'; images: { src: string; alt: string }[] }

export type QuestionContent = { text: string; answer: string; figure?: WorksheetFigure; answerFigure?: WorksheetFigure }
export type WorksheetRandom = { int(min: number, max: number): number; pick<T>(items: readonly T[]): T }
export type Original = string | { id: string; answer: string }
type Generator = (random: WorksheetRandom) => QuestionContent

export function variant(id: string, label: string, generate: Generator, originals: readonly Original[] = []) {
  return { id, label, generate, originals }
}

export function group(id: string, label: string, variants: ReturnType<typeof variant>[]) {
  return { id, label, variants }
}

export type WorksheetLesson = { seq: number; title: string; groups: ReturnType<typeof group>[] }
export type LessonMenu = { seq: number; title: string; groups: { id: string; label: string; variants: { id: string; label: string }[] }[] }

export type WorksheetQuestion = QuestionContent & {
  type: string
  variant?: string
  source?: '生成新题' | '题库原题'
  originalId?: string
  // Stored once on the first question so existing JSON snapshots and the list API remain compatible.
  settings?: string
}

export type WorksheetSettings = {
  mode: 'groups' | 'variants' | 'custom'
  source: 'generated' | 'bank'
  groups: Record<string, { variants: string[]; count: number }>
}

export function lessonMenu({ seq, title, groups }: WorksheetLesson): LessonMenu {
  return { seq, title, groups: groups.map(({ id, label, variants }) => ({
    id, label, variants: variants.map(({ id, label }) => ({ id, label })),
  })) }
}

// Only overrides travel in the URL. Group and variant IDs stay stable when the catalog is reordered.
export function readSettings(lesson: LessonMenu, search: URLSearchParams): WorksheetSettings {
  const mode = search.get('mode')
  if (mode && !['groups', 'variants', 'custom'].includes(mode)) throw new Error('组卷方式无效')
  const source = search.get('source')
  if (source && source !== 'bank' && source !== 'generated') throw new Error('题目来源无效')
  const groups: WorksheetSettings['groups'] = {}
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
  return { mode: mode === 'variants' || mode === 'custom' ? mode : 'groups', source: source === 'bank' ? 'bank' : 'generated', groups }
}

export function settingsQuery(lesson: LessonMenu, options: WorksheetSettings, freeze = false): string {
  const search = new URLSearchParams()
  // A saved selection keeps its exact membership even if a lesson later gains new question types.
  if (freeze) search.set('fixed', '1')
  if (options.mode !== 'groups') search.set('mode', options.mode)
  if (options.source !== 'generated') search.set('source', options.source)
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
  return mode === 'variants' ? selection.variants.length : mode === 'custom' ? selection.count : 1
}

export function questionCount(settings: WorksheetSettings) {
  return Object.values(settings.groups).reduce((sum, group) => sum + groupCount(settings.mode, group), 0)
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
    (value.source === undefined || value.source === '生成新题' || value.source === '题库原题') &&
    (value.settings === undefined || typeof value.settings === 'string') &&
    (value.figure === undefined || validFigure(value.figure)) &&
    (value.answerFigure === undefined || validFigure(value.answerFigure))
}
