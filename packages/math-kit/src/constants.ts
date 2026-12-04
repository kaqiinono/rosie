import { lessonByKey, lessonKeyFromProblemId, routeForLesson } from './utils/lesson-registry'
import { COURSES } from './utils/courses-data'
import { GRADE_LABEL } from './utils/lesson-grade'

/** Supabase Storage bucket for uploaded math problem images. */
export const MATH_IMAGES_BUCKET = 'math'

export type MathImageKind = 'analysis' | 'figure' | 'summary'

export const MATH_IMAGE_KIND_LABEL: Record<MathImageKind, string> = {
  analysis: '题解图',
  figure: '题面图',
  summary: '内容总结',
}

/** localStorage key for admin upload / PDF-slice default kind */
export const MATH_IMAGE_DEFAULT_KIND_KEY = 'rosie.math.imageDefaultKind'

export function readPersistedImageKind(): MathImageKind {
  if (typeof window === 'undefined') return 'analysis'
  const v = window.localStorage.getItem(MATH_IMAGE_DEFAULT_KIND_KEY)
  return v === 'figure' ? 'figure' : 'analysis'
}

export function persistImageKind(kind: MathImageKind): void {
  if (typeof window === 'undefined') return
  window.localStorage.setItem(MATH_IMAGE_DEFAULT_KIND_KEY, kind)
}

/** 素材分片类型：题解/题面走 `math_problem_images`，笔记/总结走富文本，草稿走练习记录。 */
export type PdfSliceKind = 'analysis' | 'figure' | 'note' | 'summary' | 'draft'

export const PDF_SLICE_KINDS: PdfSliceKind[] = [
  'analysis',
  'figure',
  'note',
  'summary',
  'draft',
]

export const PDF_SLICE_KIND_LABEL: Record<PdfSliceKind, string> = {
  analysis: '题解图',
  figure: '题面图',
  note: '笔记',
  summary: '总结',
  draft: '草稿',
}

export const PDF_SLICE_KIND_HINT: Record<PdfSliceKind, string> = {
  analysis: '显示在「查看题解」解析面板内',
  figure: '显示在题目文字下方（题干区）',
  note: '插入到题目笔记（富文本插图）',
  summary: '插入到本讲内容总结（富文本插图）',
  draft: '补录纸上练习草稿；匹配题目后须标记做对/做错，再提交',
}

export function readPersistedPdfSliceKind(): PdfSliceKind {
  if (typeof window === 'undefined') return 'analysis'
  const v = window.localStorage.getItem(MATH_IMAGE_DEFAULT_KIND_KEY)
  if (v === 'figure' || v === 'note' || v === 'summary' || v === 'draft') return v
  return 'analysis'
}

export function persistPdfSliceKind(kind: PdfSliceKind): void {
  if (typeof window === 'undefined') return
  window.localStorage.setItem(MATH_IMAGE_DEFAULT_KIND_KEY, kind)
}

export function isProblemBoundSliceKind(kind: PdfSliceKind): boolean {
  return kind === 'analysis' || kind === 'figure' || kind === 'note' || kind === 'draft'
}

export const MATH_IMAGE_KIND_HINT: Record<MathImageKind, string> = {
  analysis: '显示在「查看题解」解析面板内',
  figure: '显示在题目文字下方（题干区）',
  summary: '显示在本讲首页（标题区下方），支持加粗与列表',
}

/** Sentinel problem id for per-lesson summary rows in `math_problem_notes`. */
export function lessonSummaryProblemId(lessonId: string): string {
  return `${lessonId}__SUMMARY`
}

export function isLessonSummaryProblemId(problemId: string): boolean {
  return problemId.endsWith('__SUMMARY')
}

const mathProblemSections: Readonly<Record<string, string>> = {
  P: '课前测', L: '课堂', H: '课后巩固', W: '练习册', S: '附加题',
}

function mathProblemSection(lessonId: string, problemId: string) {
  return mathProblemSections[problemId.charAt(lessonId.length + 1)] ?? '其他'
}

function readablePathPart(value: string) {
  return Array.from(value.normalize('NFC').replace(/[/\\:*?"<>|\u0000-\u001f\u007f]/g, ' ').trim())
    .slice(0, 50).join('').trim().replace(/[. ]+$/, '')
}

function validMathProblemId(lessonId: string, problemId: string) {
  return /^\d+-\d+$/.test(lessonId) && problemId.startsWith(`${lessonId}-`)
    && /^[A-Za-z0-9]+(?:-[A-Za-z0-9]+)*$/.test(problemId.slice(lessonId.length + 1))
}

export function isMathLessonImagePath(segments: readonly string[]) {
  if (segments.length !== 4 || segments[0] !== 'lessons') return false
  const [, lessonFolder, section, filename] = segments
  if ([lessonFolder, filename].some(part => /[:*?"<>|]/.test(part))) return false
  const lessonId = lessonFolder.split('_', 1)[0]
  const problemId = filename.split('_', 1)[0]
  return lessonFolder.startsWith(`${lessonId}_`)
    && validMathProblemId(lessonId, problemId)
    && section === mathProblemSection(lessonId, problemId)
    && /_(题面|题解)(\.[a-f0-9-]{36})?\.(png|jpe?g|webp|gif|avif)$/.test(filename)
}

/** New topic illustrations use lesson folders. Summaries and legacy IDs retain their paths. */
export function mathImageStoragePath(
  kind: MathImageKind,
  lessonId: string,
  problemId: string,
  ext: string,
  problemTitle?: string,
): string {
  if (kind === 'summary') {
    return `summaries/${lessonId}/summary.${ext}`
  }
  if (!validMathProblemId(lessonId, problemId)) {
    const folder = kind === 'analysis' ? 'analysis' : 'figures'
    return `${folder}/${lessonId}/${problemId}.${ext}`
  }
  const lesson = lessonByKey(lessonId)
  const course = lesson && COURSES.find(card => card.href === routeForLesson(lesson))
  const lessonLabel = lesson && readablePathPart(`${GRADE_LABEL[lesson.grade] ?? `${lesson.grade}年级`}第${lesson.seq}讲`)
  const courseTitle = readablePathPart(course?.title ?? '')
  const folder = [lessonId, lessonLabel || '讲次', courseTitle].filter(Boolean).join('_')
  const title = readablePathPart(problemTitle?.replace(/^.*?\s+[·｜|]\s+/, '') ?? '')
  const role = kind === 'analysis' ? '题解' : '题面'
  const filename = [problemId, title, role].filter(Boolean).join('_')
  return `lessons/${folder}/${mathProblemSection(lessonId, problemId)}/${filename}.${ext}`
}

/** Inline image embedded in a lesson summary rich-text body. */
export function lessonSummaryContentImagePath(
  lessonId: string,
  imageId: string,
  ext: string,
): string {
  return `summaries/${lessonId}/content/${imageId}.${ext}`
}

/** Inline image embedded in a problem note rich-text body. */
export function problemNoteContentImagePath(
  lessonId: string,
  problemId: string,
  imageId: string,
  ext: string,
): string {
  return `notes/${lessonId}/${problemId}/${imageId}.${ext}`
}

/** Archived scratch draft image (paper practice photos). */
export function scratchDraftImagePath(
  lessonId: string,
  problemId: string,
  imageId: string,
  ext: string,
): string {
  return `drafts/${lessonId}/${problemId}/${imageId}.${ext}`
}

/** Parse lessonKey from problem id like `2-1-L1` → `2-1`. */
export function lessonIdFromProblemId(problemId: string): string {
  const key = lessonKeyFromProblemId(problemId)
  if (key) return key
  if (isLessonSummaryProblemId(problemId)) {
    return problemId.slice(0, -'__SUMMARY'.length)
  }
  const parts = problemId.split('-')
  if (parts.length >= 3 && /^\d+$/.test(parts[0]!) && /^\d+$/.test(parts[1]!)) {
    return `${parts[0]}-${parts[1]}`
  }
  return parts[0] ?? problemId
}
