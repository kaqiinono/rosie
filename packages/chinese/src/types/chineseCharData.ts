import type { CharTier, LessonCharGroup, LessonKind, UnitType } from '../utils/g1b/types'

export const WRITING_AIDS = ['outline', 'demo', 'strokeHint', 'trace'] as const
export type WritingAid = (typeof WRITING_AIDS)[number]

export interface ChineseCharProfile {
  charKey: string
  char: string
  grade: number
  semester: '上' | '下'
  pinyin: string
  pinyinAlt: string[]
  radical: string
  radicalName: string
  structure: string
  strokeCount: number
  phrases: string[]
  /** 组词来源标注：词 → 'teacher'（教师材料，如课课贴）；无标注的词为默认来源 */
  phraseSources: Record<string, string>
  tiers: CharTier[]
}

export interface ChineseLessonRow {
  reviewHolds?: string[]
  lessonKey: string
  grade: number
  semester: '上' | '下'
  unit: number
  lesson: number
  lessonTitle: string
  lessonKind: LessonKind
  unitType?: UnitType
  sortOrder: number
  recallPhrases: string[]
}

export interface ChineseLessonCharRow {
  lessonKey: string
  charKey: string
  char: string
  track: CharTier
  sortOrder: number
  pinyinInLesson: string
}

export type { LessonCharGroup }
