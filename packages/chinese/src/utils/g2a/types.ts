// Draft types for 一年级下册 Chinese module data

export type ChineseSemester = '上' | '下'
export type UnitType = 'literacy' | 'reading'
export type LessonKind = 'lesson' | 'garden' | 'happy_reading'
export type CharTier = 'recognize' | 'write'
export type AccumulationKind = 'poem' | 'idiom_4' | 'xiehouyu' | 'proverb' | 'quote'

export interface ChineseUnitEntry {
  unit: number
  title: string
  unitType: UnitType
  lessons: ChineseLessonMeta[]
}

export interface ChineseLessonMeta {
  lesson: number
  title: string
  kind?: LessonKind
  requiresRecite?: boolean
  /** 背诵指定自然段时使用教材段号，从 1 开始。 */
  reciteParagraphs?: number[]
  isPoem?: boolean
  subPoems?: string[]
}

/** 打标组词：{ text, source }；source='teacher' 表示来自教师材料（如课课贴） */
export interface TaggedPhrase {
  text: string
  source: 'teacher'
}

export interface CharEntry {
  char: string
  pinyin: string
  pinyinInitial: string
  grade: number
  semester: ChineseSemester
  unit: number
  lesson: number
  lessonTitle: string
  lessonKind: LessonKind
  tier: CharTier
  charKey: string
  radical: string
  radicalName: string
  structure: string
  phrases: Array<string | TaggedPhrase>
  strokeCount: number
}

export interface PhraseEntry {
  grade: number
  semester: ChineseSemester
  unit: number
  lesson: number
  lessonKey: string
  phrase: string
}

export interface PoemEntry {
  id: string
  title: string
  author: string
  dynasty: string
  source: 'lesson' | 'garden'
  unit: number
  lesson?: number
  lines: string[]
  requiresRecite: boolean
}

export interface AccumulationItem {
  text: string
  answer?: string
  source?: string
}

export interface AccumulationUnit {
  unit: number
  /** 课后积累填写册内课次键。未指定时归本单元语文园地。 */
  lessonKey?: string
  lessonTitle?: string
  kind: AccumulationKind
  items: AccumulationItem[]
}

export interface RadicalEntry {
  radical: string
  name: string
  examples: string[]
}

export interface StrokeRuleEntry {
  unit: number
  rule: string
  examples: string[]
}

export interface LessonCharGroup {
  lessonKey: string
  unit: number
  lesson: number
  lessonTitle: string
  lessonKind: LessonKind
  recognize: string[]
  recognizePinyin: string[]
  write: string[]
  writePinyin: string[]
}

export interface LessonPassageEntry {
  lessonKey: string
  paragraphs: string[]
}
