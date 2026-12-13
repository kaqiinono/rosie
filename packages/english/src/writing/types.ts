import type { CourseJournal, CourseProject } from './course/types'
import type { LessonHelp } from './coach/types'

export const genres = {
  description: '描写',
  narrative: '记叙',
  explanation: '说明',
  persuasion: '说服',
  response: '阅读回应',
  creative: '创意',
  research: '研究报告',
} as const

export type Genre = keyof typeof genres
export type Grade = 1 | 2 | 3 | 4 | 5 | 6

export interface WritingLesson {
  id: string
  grade: Grade
  genre: Genre
  pages: string
  title: string
  prompt: string
  goal: string
  model: string
  notice: string
  plan: string[]
  words: string[]
  revise: string[]
  transfer: string
}

export const modes = {
  lesson: '跟着写',
  transfer: '换题写',
  baseline: '起点测评',
  daily: '每日练笔',
  free: '自由写作',
  diary: '英语日记',
  picture: '看图写话',
  houhai: '厚海',
} as const

export type Mode = keyof typeof modes

export function workLabel(key: string, mode: Mode) {
  if (key.startsWith('ws-v1-g')) return '每日课程'
  if (key.startsWith('ws-check-g')) return '阶段试写'
  if (key.startsWith('ws-later-')) return '隔几天换题写'
  if (key.startsWith('ws-focus-')) return '专项练习'
  if (key.startsWith('ws-material-')) return '素材练写'
  if (key.startsWith('ws-challenge-')) return '独立挑战'
  if (key.startsWith('skill-')) return '写作训练营'
  return modes[mode]
}

// Keep the assigned prompt and scaffolds with the work, including older textbook tasks.
export interface WritingTask extends Omit<WritingLesson, 'grade' | 'pages' | 'transfer' | 'genre'> {
  mode: Mode
  genre: Genre | null
  grade?: Grade
  pages?: string
  lessonId?: string
  readingKey?: string
  inspiration?: { text: string; source: string; note: string }
  course?: CourseProject
  assessment?: string
}

export const stages = {
  plan: '构思',
  draft: '起草',
  revise: '修改',
  edit: '校对',
  publish: '收录',
} as const
export type Stage = keyof typeof stages
export const supports = {
  model: '范文', plan: '构思问题', words: '词句提示', reader: '读者提问', idea: '创作灵感', material: '素材本',
}
export type Support = keyof typeof supports
export const traits = {
  ideas: '内容',
  organization: '结构',
  voice: '个人表达',
  words: '用词',
  fluency: '句子流畅',
  conventions: '语言规范',
}
export type Trait = keyof typeof traits
export type Placement = 'ideas' | 'sentences' | 'paragraph' | 'essay'

export const approaches = {
  1: '看范例跟写', 2: '跟着问题写', 3: '需要时看提示', 4: '先独立写', 5: '自己选题写',
} as const
export type Approach = keyof typeof approaches
export interface WritingChoices {
  approach?: Approach | null
  nextHelp?: 'more' | 'same' | 'less' | null
  practiceFocus?: Trait | null
}

export interface WritingContent extends WritingChoices {
  task: WritingTask
  title: string
  author: string
  notes: string[]
  body: string
  stage: Stage
  firstDraft: string | null
  revisedDraft: string | null
  support: Support[]
  checked: string[]
  traits: Trait[]
  reflection: string
  placement: Placement | null
  journal?: CourseJournal
  lessonDates?: string[]
  lessonHelp?: (LessonHelp | null)[]
}

export interface WorkSummary extends WritingChoices {
  task_grade?: Grade | null
  id: string
  task_key: string
  mode: Mode
  genre: Genre | null
  title: string
  finished: boolean
  updated_at: string
  stage: Stage
  support: Support[]
  placement: Placement | null
  traits: Trait[]
  lesson_dates?: string[] | null
  lesson_help?: (LessonHelp | null)[] | null
}

export function matchesTask(work: WorkSummary, task: WritingTask) {
  return work.task_key === task.id && work.mode === task.mode &&
    (task.grade == null || (work.task_grade === task.grade && work.genre === task.genre))
}

export interface WritingWork {
  id: string
  revision: number
  content: WritingContent
  finished: boolean
}
