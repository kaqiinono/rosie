import { projectMediaUrl } from '@rosie/core/project-media-url'

/**
 * Grammar module data contract — the "framework" side of content-driven rendering.
 *
 * Content is jsonb blocks discriminated by `type`; the render layer is a
 * type → component registry (see LessonView/ExerciseView). Unknown block types
 * are normalized to `unsupported` so pages degrade gracefully instead of
 * crashing when future units introduce new shapes.
 *
 * Extending the framework (new content shape) is a four-step flow — see
 * docs/superpowers/specs/2026-08-18-grammar-framework-design.md §5.
 */

// ── Book identity ─────────────────────────────────────────────────────────────

/** 已知语法书 ID（对应 DB grammar_units.book 列） */
export type GrammarBookId = 'essential' | 'intermediate' | 'advanced'

export interface GrammarBookMeta {
  id: GrammarBookId
  label: string
  labelZh: string
  maxUnits: number
}

/**
 * 已知语法书注册表。新增一本书时在此追加条目，DB 无需 migration
 * （book 列已为 TEXT）。
 */
export const GRAMMAR_BOOKS: Record<GrammarBookId, GrammarBookMeta> = {
  essential: { id: 'essential', label: 'Essential Grammar in Use', labelZh: '剑桥初级英语语法', maxUnits: 115 },
  intermediate: { id: 'intermediate', label: 'English Grammar in Use', labelZh: '剑桥中级英语语法', maxUnits: 145 },
  advanced: { id: 'advanced', label: 'Advanced Grammar in Use', labelZh: '剑桥高级英语语法', maxUnits: 100 },
}

/** URL 参数校验用：任意字符串 → GrammarBookId 判定 */
export function isGrammarBookId(value: string): value is GrammarBookId {
  return value in GRAMMAR_BOOKS
}

// ── Storage ────────────────────────────────────────────────────────────────────

/** Supabase Storage bucket for grammar page images */
export const GRAMMAR_PAGES_BUCKET = 'grammar-pages'

/**
 * 教学内容区域包围盒（提取时由 Vision LLM 输出）。
 * 坐标归一化到 0-1000（图像左上角 (0,0)，右下角 (1000,1000)），
 * 渲染时按图片自然分辨率换算即可裁出无白边的内容区。
 */
export interface GrammarPageCrop {
  x1: number
  y1: number
  x2: number
  y2: number
}

export interface GrammarPageImage {
  /** 书内印刷页码 */
  page: number
  /** Supabase Storage path: {book}/unit{NNN}/page-{NNNN}.png */
  path: string
  /** 页面类型：讲解页 / 练习页 */
  type: 'lesson' | 'exercise'
  /** 内容区域坐标；旧提取数据无此字段，缺省时展示整页 */
  crop?: GrammarPageCrop
}

export function grammarPageImageUrl(path: string): string {
  return projectMediaUrl(GRAMMAR_PAGES_BUCKET, path)
}

// ── Lesson content blocks ─────────────────────────────────────────────────────

export interface GrammarExample {
  en: string
  zh: string
  bold?: string[]
  note?: string | null
  /** 英文/中文/注释的非破坏性局部样式。 */
  textMarks?: Partial<Record<'en' | 'zh' | 'note', GrammarTableTextMark[]>>
}

export interface ExampleSetBlock {
  type: 'example_set'
  /** 同一组内容的展示方式；旧数据可按 context/items 特征兼容识别。 */
  displayType?: ExampleSetDisplayType
  /** 情境描述，如「Lisa 自我介绍」 */
  context: string
  contextMarks?: GrammarTableTextMark[]
  items: GrammarExample[]
}

export type ExampleSetDisplayType = 'cards' | 'paragraph'

export interface GrammarTableBlock {
  type: 'grammar_table'
  /** 展示方式；旧数据未设置时由内容特征兼容识别。 */
  displayType?: GrammarTableDisplayType
  title: string
  headers: string[]
  rows: string[][]
  /** 标题/表头/单元格的非破坏性行内样式；key 为 title、header:N 或 body:R:C。 */
  textMarks?: Record<string, GrammarTableTextMark[]>
  /** 管理员显式设置的正文合并区域；存在（含空数组）时不再使用旧版自动合并推断。 */
  merges?: GrammarTableMerge[]
}

export type GrammarTableDisplayType = 'standard' | 'timeline'

export type GrammarTableTextStyle =
  | 'bold'
  | 'italic'
  | 'underline'
  | 'text-blue'
  | 'text-red'
  | 'text-green'
  | 'highlight'

export interface GrammarTableTextMark {
  start: number
  end: number
  styles: GrammarTableTextStyle[]
}

export interface GrammarTableMerge {
  row: number
  column: number
  rowSpan: number
  colSpan: number
}

export interface ContractionNoteBlock {
  type: 'contraction_note'
  items: { full: string; short: string }[]
}

export interface ExamplesBlock {
  type: 'examples'
  items: GrammarExample[]
}

/** 紧凑词汇清单；与例句共用 items 形状，可无损切换展示类型。 */
export interface VocabularyListBlock {
  type: 'vocabulary_list'
  items: GrammarExample[]
}

export interface RuleTextBlock {
  type: 'rule_text'
  text: string
  /** 可选语义状态；旧数据未设置时默认为 info。 */
  tone?: RuleTextTone
  /** 与正文分离的局部文字样式。 */
  textMarks?: GrammarTableTextMark[]
}

export type RuleTextTone = 'success' | 'info' | 'warning' | 'error'

export interface TipBlock {
  type: 'tip'
  text: string
  textMarks?: GrammarTableTextMark[]
}

export interface SpellingRuleBlock {
  type: 'spelling_rule'
  /** 规则说明文字（可含换行） */
  text: string
  textMarks?: GrammarTableTextMark[]
  /** 拼写变化示例：base → form（如 come → coming） */
  examples: { base: string; form: string }[]
}

export interface ImageDescriptionBlock {
  type: 'image_description'
  /** 教学内容插图的逐字描述（可含换行） */
  text: string
  textMarks?: GrammarTableTextMark[]
}

/** 未知 block 类型的兜底形态：保留原始信息，渲染层降级展示 */
export interface UnsupportedBlock {
  type: 'unsupported'
  originalType: string
  text: string
}

export type GrammarBlock =
  | ExampleSetBlock
  | GrammarTableBlock
  | ContractionNoteBlock
  | ExamplesBlock
  | VocabularyListBlock
  | RuleTextBlock
  | SpellingRuleBlock
  | ImageDescriptionBlock
  | TipBlock
  | UnsupportedBlock

export interface GrammarSection {
  label: string | null
  title: string | null
  /** 原书印刷页码（逐页提取时注入） */
  bookPage?: number
  /** Section 级插图（admin 从原书页图裁切插入，按插入顺序渲染） */
  figures?: GrammarFigure[]
  blocks: GrammarBlock[]
}

export interface CrossReference {
  text: string
  targetUnit: number | null
}

export interface GrammarLesson {
  sections: GrammarSection[]
  crossReferences: CrossReference[]
}

// ── Exercises ─────────────────────────────────────────────────────────────────

export type GrammarExerciseType =
  | 'fill_blank'
  | 'sentence_completion'
  | 'short_answer'
  | 'transformation'
  | 'multiple_choice'
  | 'matching'

const KNOWN_EXERCISE_TYPES: readonly string[] = [
  'fill_blank',
  'sentence_completion',
  'short_answer',
  'transformation',
  'multiple_choice',
  'matching',
]

export interface GrammarExerciseItem {
  number: number
  type: GrammarExerciseType
  /** 题干；填空处用 6 个下划线 ______ 表示 */
  prompt: string
  /** 未提供 acceptedAnswerSets 时，空字符串表示开放题；单空题每行一个可接受答案。 */
  answer: string
  /** 每组答案按空格顺序完整匹配。旧题仅使用 answer。 */
  acceptedAnswerSets?: string[][]
  options?: string[] | null
  /** 整组短语作为选项时，保留题干中原有的多个空位。 */
  preserveChoiceBlanks?: boolean
  /** 作答后展示的简短解析；旧剑桥数据未设置时不显示。 */
  explanation?: string
  /** 学习指导题目右侧标注的相关学习单元（可多个） */
  studyUnits?: number[]
}

/** 插图：从原书页图裁切后上传 Storage 的独立图片（讲解 Section / 练习组共用） */
export interface GrammarFigure {
  /** Storage path: {book}/unit{NNN}/figures/fig-{timestamp}.png（grammar-pages bucket） */
  path: string
  /** 裁剪来源的书内印刷页码（追溯用） */
  page: number
}

export interface GrammarExerciseGroup {
  section: string
  instruction: string
  /** 原书印刷页码（逐页提取时注入） */
  bookPage?: number
  /** 组级插图（admin 从原书页图裁切插入） */
  figure?: GrammarFigure
  items: GrammarExerciseItem[]
}

// ── Unit aggregate & DB shapes ────────────────────────────────────────────────

export interface GrammarUnitDetail {
  book: GrammarBookId
  unitNumber: number
  title: string
  titleZh: string
  category: string
  categoryZh: string
  difficulty: number
  /** 原书印刷页码，如 [21, 22] */
  bookPages: number[]
  /** 原文图片（Storage 路径） */
  pageImages: GrammarPageImage[]
  lesson: GrammarLesson
  exercises: GrammarExerciseGroup[]
  /** 补充练习条目对应的正文单元（练习表第三列，仅补充练习条目有） */
  units?: number[]
  /** 锚定到本单元的补充练习延展位（仅正文单元有，迁移 0028 后回写） */
  suppEntries?: number[]
  /** studyUnits 含本单元的学习指导条目延展位（仅正文单元有） */
  studyGuideUnits?: number[]
}

export interface GrammarUnitSummary {
  book: GrammarBookId
  unitNumber: number
  title: string
  titleZh: string
  category: string
  categoryZh: string
  difficulty: number
  bookPages: number[]
  units?: number[]
  suppEntries?: number[]
  studyGuideUnits?: number[]
}

/** 首页高级检索索引条目（search_text 懒加载缓存） */
export interface GrammarSearchIndexEntry {
  book: GrammarBookId
  unitNumber: number
  searchText: string
}

export type GrammarMasteryMap = Record<
  string,
  { correct: number; total: number; mastered: boolean; lastPracticedAt: string }
>

/** 静态索引条目（Phase 2 由 grammar:extract --toc 生成） */
export interface GrammarIndexEntry {
  book: GrammarBookId
  unitNumber: number
  title: string
  titleZh: string
  category: string
  categoryZh: string
  bookPages: [number, number]
}

export interface GrammarUnitRow {
  book: string
  unit_number: number
  title: string
  title_zh: string | null
  category: string | null
  category_zh: string | null
  difficulty: number | null
  book_pages: number[] | null
  page_images: unknown
  lesson: unknown
  exercises: unknown
  /** 迁移 0028 新增列（未应用时为 undefined） */
  units?: unknown
  supp_entries?: unknown
  study_guide_units?: unknown
  /** 迁移 0029 新增列（未应用时为 undefined） */
  search_text?: string | null
}

// ── Normalizers (jsonb → typed, crash-proof) ──────────────────────────────────

function asRecord(v: unknown): Record<string, unknown> | null {
  return v !== null && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null
}

function asString(v: unknown, fallback = ''): string {
  return typeof v === 'string' ? v : fallback
}

function asNumber(v: unknown, fallback = 0): number {
  return typeof v === 'number' && Number.isFinite(v) ? v : fallback
}

/** 解析 crop：4 个 0-1000 坐标且 x1<x2、y1<y2 才有效，否则 undefined（crash-proof） */
function normalizePageCrop(raw: unknown): GrammarPageCrop | undefined {
  const rec = asRecord(raw)
  if (!rec) return undefined
  const x1 = asNumber(rec.x1, -1)
  const y1 = asNumber(rec.y1, -1)
  const x2 = asNumber(rec.x2, -1)
  const y2 = asNumber(rec.y2, -1)
  const inRange = (n: number) => n >= 0 && n <= 1000
  if (![x1, y1, x2, y2].every(inRange) || x2 <= x1 || y2 <= y1) return undefined
  return { x1, y1, x2, y2 }
}

function normalizeExampleItems(raw: unknown): GrammarExample[] {
  if (!Array.isArray(raw)) return []
  const out: GrammarExample[] = []
  for (const item of raw) {
    const rec = asRecord(item)
    if (!rec) continue
    out.push({
      en: asString(rec.en),
      zh: asString(rec.zh),
      bold: Array.isArray(rec.bold) ? rec.bold.map(String) : undefined,
      note: typeof rec.note === 'string' ? rec.note : null,
      textMarks: normalizeTextMarkMap(rec.textMarks, ['en', 'zh', 'note']),
    })
  }
  return out
}

const GRAMMAR_TEXT_STYLES: GrammarTableTextStyle[] = [
  'bold', 'italic', 'underline', 'text-blue', 'text-red', 'text-green', 'highlight',
]

function normalizeTextMarkList(raw: unknown): GrammarTableTextMark[] | undefined {
  if (!Array.isArray(raw)) return undefined
  const marks = raw.flatMap((mark) => {
    const value = asRecord(mark)
    const start = Number(value?.start)
    const end = Number(value?.end)
    const styles = Array.isArray(value?.styles)
      ? value.styles.filter((style): style is GrammarTableTextStyle =>
          GRAMMAR_TEXT_STYLES.includes(style as GrammarTableTextStyle))
      : []
    return Number.isInteger(start) && Number.isInteger(end) && start >= 0 && end > start && styles.length > 0
      ? [{ start, end, styles }]
      : []
  })
  return marks.length > 0 ? marks : undefined
}

function normalizeTextMarkMap<K extends string>(raw: unknown, allowedKeys: K[]): Partial<Record<K, GrammarTableTextMark[]>> | undefined {
  const record = asRecord(raw)
  if (!record) return undefined
  const entries = allowedKeys.flatMap((key) => {
    const marks = normalizeTextMarkList(record[key])
    return marks ? [[key, marks] as const] : []
  })
  return entries.length > 0 ? Object.fromEntries(entries) as Partial<Record<K, GrammarTableTextMark[]>> : undefined
}

export function normalizeBlocks(raw: unknown): GrammarBlock[] {
  if (!Array.isArray(raw)) return []
  const out: GrammarBlock[] = []
  for (const item of raw) {
    const rec = asRecord(item)
    if (!rec) continue
    const type = asString(rec.type)
    switch (type) {
      case 'example_set':
        const context = asString(rec.context)
        const items = normalizeExampleItems(rec.items)
        const repeatedContext = context.trim() !== '' && context.trim() === items.map((item) => item.en.trim()).join(' ')
        out.push({
          type,
          displayType: rec.displayType === 'paragraph' || rec.displayType === 'cards'
            ? rec.displayType
            : repeatedContext ? 'paragraph' : 'cards',
          context,
          contextMarks: normalizeTextMarkList(rec.contextMarks),
          items,
        })
        break
      case 'examples':
        const exampleItems = normalizeExampleItems(rec.items)
        const looksLikeVocabulary =
          exampleItems.length >= 6 &&
          exampleItems.every((example) => /^[A-Za-z]+(?:['-][A-Za-z]+)*$/.test(example.en.trim()))
        out.push({ type: looksLikeVocabulary ? 'vocabulary_list' : type, items: exampleItems })
        break
      case 'vocabulary_list':
        out.push({ type, items: normalizeExampleItems(rec.items) })
        break
      case 'grammar_table':
        const headers = Array.isArray(rec.headers) ? rec.headers.map(String) : []
        const rows = Array.isArray(rec.rows)
          ? (rec.rows as unknown[]).map((r) => (Array.isArray(r) ? r.map(String) : []))
          : []
        const legacyTimeline =
          headers.length === 3 &&
          headers[0] === '过去' &&
          headers[1] === '现在' &&
          headers[2] === '将来' &&
          rows.every((row) => row.every((cell) => cell.trim() === ''))
        const textMarks = asRecord(rec.textMarks)
        out.push({
          type,
          displayType: rec.displayType === 'timeline' || rec.displayType === 'standard'
            ? rec.displayType
            : legacyTimeline ? 'timeline' : 'standard',
          title: asString(rec.title),
          headers,
          rows,
          textMarks: textMarks
            ? Object.fromEntries(Object.entries(textMarks).flatMap(([key, marks]) => {
                if (!Array.isArray(marks)) return []
                const normalized = marks.flatMap((mark) => {
                  const value = asRecord(mark)
                  const start = Number(value?.start)
                  const end = Number(value?.end)
                  const allowedStyles: GrammarTableTextStyle[] = [
                    'bold', 'italic', 'underline', 'text-blue', 'text-red', 'text-green', 'highlight',
                  ]
                  const styles = Array.isArray(value?.styles)
                    ? value.styles.filter((style): style is GrammarTableTextStyle =>
                        allowedStyles.includes(style as GrammarTableTextStyle))
                    : []
                  return Number.isInteger(start) && Number.isInteger(end) && start >= 0 && end > start && styles.length > 0
                    ? [{ start, end, styles }]
                    : []
                })
                return normalized.length > 0 ? [[key, normalized]] : []
              }))
            : undefined,
          merges: Array.isArray(rec.merges)
            ? rec.merges.flatMap((merge) => {
                const mr = asRecord(merge)
                const row = Number(mr?.row)
                const column = Number(mr?.column)
                const rowSpan = Number(mr?.rowSpan)
                const colSpan = Number(mr?.colSpan)
                return Number.isInteger(row) && Number.isInteger(column) && row >= 0 && column >= 0 &&
                  Number.isInteger(rowSpan) && Number.isInteger(colSpan) && rowSpan >= 1 && colSpan >= 1
                  ? [{ row, column, rowSpan, colSpan }]
                  : []
              })
            : undefined,
        })
        break
      case 'contraction_note':
        out.push({
          type,
          items: Array.isArray(rec.items)
            ? (rec.items as unknown[]).map((c) => {
                const cr = asRecord(c)
                return { full: asString(cr?.full), short: asString(cr?.short) }
              })
            : [],
        })
        break
      case 'rule_text': {
        const tone = rec.tone === 'success' || rec.tone === 'info' || rec.tone === 'warning' || rec.tone === 'error'
          ? rec.tone
          : 'info'
        const textMarks = Array.isArray(rec.textMarks)
          ? rec.textMarks.flatMap((mark) => {
              const value = asRecord(mark)
              const start = Number(value?.start)
              const end = Number(value?.end)
              const allowedStyles: GrammarTableTextStyle[] = [
                'bold', 'italic', 'underline', 'text-blue', 'text-red', 'text-green', 'highlight',
              ]
              const styles = Array.isArray(value?.styles)
                ? value.styles.filter((style): style is GrammarTableTextStyle =>
                    allowedStyles.includes(style as GrammarTableTextStyle))
                : []
              return Number.isInteger(start) && Number.isInteger(end) && start >= 0 && end > start && styles.length > 0
                ? [{ start, end, styles }]
                : []
            })
          : undefined
        out.push({ type, text: asString(rec.text), tone, textMarks })
        break
      }
      case 'tip':
        out.push({ type, text: asString(rec.text), textMarks: normalizeTextMarkList(rec.textMarks) })
        break
      case 'spelling_rule':
        out.push({
          type,
          text: asString(rec.text),
          textMarks: normalizeTextMarkList(rec.textMarks),
          examples: Array.isArray(rec.examples)
            ? (rec.examples as unknown[]).map((e) => {
                const er = asRecord(e)
                return { base: asString(er?.base), form: asString(er?.form) }
              })
            : [],
        })
        break
      case 'image_description':
        out.push({ type, text: asString(rec.text), textMarks: normalizeTextMarkList(rec.textMarks) })
        break
      case 'cross_reference':
        // 误放入 blocks 的交叉引用：降级为 tip 展示，不丢失信息
        out.push({ type: 'tip', text: `→ ${asString(rec.text)}` })
        break
      default:
        out.push({ type: 'unsupported', originalType: type || 'unknown', text: JSON.stringify(item) })
    }
  }
  return out
}

export function normalizeLesson(raw: unknown): GrammarLesson {
  const rec = asRecord(raw) ?? {}
  const sections: GrammarSection[] = []
  if (Array.isArray(rec.sections)) {
    for (const s of rec.sections) {
      const sr = asRecord(s)
      if (!sr) continue
      sections.push({
        label: typeof sr.label === 'string' ? sr.label : null,
        title: typeof sr.title === 'string' ? sr.title : null,
        bookPage: typeof sr.bookPage === 'number' ? sr.bookPage : undefined,
        figures: Array.isArray(sr.figures)
          ? sr.figures
              .map(normalizeFigure)
              .filter((f): f is GrammarFigure => f !== undefined)
          : undefined,
        blocks: normalizeBlocks(sr.blocks),
      })
    }
  }
  const crossReferences: CrossReference[] = []
  if (Array.isArray(rec.crossReferences)) {
    for (const c of rec.crossReferences) {
      const cr = asRecord(c)
      if (!cr) continue
      crossReferences.push({
        text: asString(cr.text),
        targetUnit: typeof cr.targetUnit === 'number' ? cr.targetUnit : null,
      })
    }
  }
  return { sections, crossReferences }
}

function normalizeFigure(raw: unknown): GrammarFigure | undefined {
  const rec = asRecord(raw)
  if (!rec) return undefined
  const path = asString(rec.path)
  if (!path) return undefined
  return { path, page: asNumber(rec.page) }
}

export function normalizeExercises(raw: unknown): GrammarExerciseGroup[] {
  if (!Array.isArray(raw)) return []
  const groups: GrammarExerciseGroup[] = []
  for (const g of raw) {
    const rec = asRecord(g)
    if (!rec) continue
    const items: GrammarExerciseItem[] = []
    if (Array.isArray(rec.items)) {
      for (const it of rec.items) {
        const ir = asRecord(it)
        if (!ir) continue
        const t = asString(ir.type)
        const answerSets = ir.acceptedAnswerSets
        const acceptedAnswerSets = Array.isArray(answerSets)
          ? answerSets.filter(
              (set): set is string[] =>
                Array.isArray(set) && set.length > 0 &&
                set.every((answer) => typeof answer === 'string' && answer.trim() !== ''),
            )
          : undefined
        items.push({
          number: asNumber(ir.number, items.length + 1),
          // 未知题型归一为 short_answer：展示不判分，永不崩溃
          type: (KNOWN_EXERCISE_TYPES.includes(t) ? t : 'short_answer') as GrammarExerciseType,
          prompt: asString(ir.prompt),
          answer: asString(ir.answer),
          ...(acceptedAnswerSets ? { acceptedAnswerSets } : {}),
          options: Array.isArray(ir.options) ? ir.options.map(String) : null,
          ...(() => {
            const studyUnits = Array.isArray(ir.studyUnits)
              ? ir.studyUnits.map((n) => asNumber(n, NaN)).filter((n) => Number.isFinite(n))
              : undefined
            return studyUnits && studyUnits.length > 0 ? { studyUnits } : {}
          })(),
        })
      }
    }
    groups.push({
      section: asString(rec.section),
      instruction: asString(rec.instruction),
      bookPage: typeof rec.bookPage === 'number' ? rec.bookPage : undefined,
      figure: normalizeFigure(rec.figure),
      items,
    })
  }
  return groups
}

/** 数字数组列归一（units / supp_entries / study_guide_units）；非法/缺失返回 undefined */
function normalizeNumberArray(raw: unknown): number[] | undefined {
  if (!Array.isArray(raw)) return undefined
  const out = raw.map((n) => asNumber(n, NaN)).filter((n) => Number.isFinite(n))
  return out.length > 0 ? out : undefined
}

export function parseGrammarUnitRow(row: GrammarUnitRow): GrammarUnitDetail {
  const lesson = normalizeLesson(row.lesson)
  // 中高级转录表逐格保存。空白和重复值都有含义，只有初级旧表需要推断合并。
  if (row.book === 'intermediate' || row.book === 'advanced') {
    for (const section of lesson.sections) {
      for (const block of section.blocks) {
        if (block.type === 'grammar_table') block.merges ??= []
      }
    }
  }
  const pageImages: GrammarPageImage[] = []
  if (Array.isArray(row.page_images)) {
    for (const item of row.page_images) {
      const rec = asRecord(item)
      if (!rec) continue
      const page = asNumber(rec.page, 0)
      const path = asString(rec.path)
      const type = rec.type === 'exercise' ? 'exercise' as const : 'lesson' as const
      const crop = normalizePageCrop(rec.crop)
      if (path) pageImages.push({ page, path, type, ...(crop ? { crop } : {}) })
    }
  }
  return {
    book: (row.book || 'essential') as GrammarBookId,
    unitNumber: row.unit_number,
    title: row.title,
    titleZh: row.title_zh ?? '',
    category: row.category ?? '',
    categoryZh: row.category_zh ?? '',
    difficulty: row.difficulty ?? 1,
    bookPages: Array.isArray(row.book_pages) ? row.book_pages : [],
    pageImages,
    lesson,
    exercises: normalizeExercises(row.exercises),
    ...(normalizeNumberArray(row.units) ? { units: normalizeNumberArray(row.units) } : {}),
    ...(normalizeNumberArray(row.supp_entries) ? { suppEntries: normalizeNumberArray(row.supp_entries) } : {}),
    ...(normalizeNumberArray(row.study_guide_units) ? { studyGuideUnits: normalizeNumberArray(row.study_guide_units) } : {}),
  }
}

export function toSummary(d: GrammarUnitDetail): GrammarUnitSummary {
  return {
    book: d.book,
    unitNumber: d.unitNumber,
    title: d.title,
    titleZh: d.titleZh,
    category: d.category,
    categoryZh: d.categoryZh,
    difficulty: d.difficulty,
    bookPages: d.bookPages,
    ...(d.units ? { units: d.units } : {}),
    ...(d.suppEntries ? { suppEntries: d.suppEntries } : {}),
    ...(d.studyGuideUnits ? { studyGuideUnits: d.studyGuideUnits } : {}),
  }
}
