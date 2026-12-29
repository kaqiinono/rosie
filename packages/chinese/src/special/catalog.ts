import type { SupabaseClient } from '@supabase/supabase-js'
import type { ChineseBookSlug } from '../utils/chinese-books'
import type { SpecialBankData } from './bank'

export { writingResult } from '../practiceResults'
export { buildSpecialBank, specialProgress, specialQuestionHeld, specialWordKind, type SpecialQuestion, type SpecialKind } from './bank'
export type { SpecialAttempt, SpecialStartResult, SpecialNextPreview, SpecialSubmitResult, GradedCell, SpecialCell, PracticeOrder, RecitationTarget } from './types'
export { hasRecitationTarget } from './recitation'
export { workbookKey, retryKey, selectWorkbookQuestions } from './retryQuestions'
export { resolveCharacterChoice } from './characterChoices'
export { sharedReviewIds } from './sharedReview'
export { specialKinds, specialKindsForBook, currentWritingScope, isOptionalWriting, practiceOutcome } from './types'
export { specialLessonOptions, specialPracticeHref } from './selection'
export { WRITING_AIDS } from '../types/chineseCharData'
export type { ChineseBookSlug } from '../utils/chinese-books'

/** This catalog contains shared textbook content only. */
export async function readSpecialCatalog(db: SupabaseClient, book: ChineseBookSlug): Promise<SpecialBankData> {
  const grade = book === 'g1b' ? 1 : 2
  const semester = book === 'g2a' ? '上' : '下'
  const previous = semester === '下'
    ? `grade.lt.${grade},and(grade.eq.${grade},semester.eq.上)` : `grade.lt.${grade}`
  const [characters, lessons, taught] = await Promise.all([
    db.from('chinese_char_entries').select('char,pinyin,pinyin_alt,phrases,radical,stroke_count')
      .eq('grade', grade).eq('semester', semester).order('char_key'),
    db.from('chinese_lessons').select('lesson_key,unit,lesson_title,chinese_lesson_chars(char_key,sort_order,pinyin_in_lesson)')
      .eq('grade', grade).eq('semester', semester).eq('chinese_lesson_chars.track', 'write').order('sort_order'),
    db.from('chinese_char_entries').select('char').contains('tiers', ['write']).or(previous),
  ])
  if (characters.error || lessons.error || taught.error) throw new Error('无法读取教材内容')
  return {
    chars: characters.data.map(row => ({
      char: row.char, pinyin: row.pinyin, pinyinAlt: row.pinyin_alt ?? [], phrases: row.phrases ?? [],
      radical: row.radical, strokeCount: row.stroke_count,
    })),
    lessonGroups: lessons.data.map(row => {
      const placements = row.chinese_lesson_chars.sort((a, b) => a.sort_order - b.sort_order)
      return {
        lessonKey: row.lesson_key, unit: row.unit, lessonTitle: row.lesson_title,
        write: placements.map(item => String(item.char_key).split('::').pop()!),
        writePinyin: placements.map(item => item.pinyin_in_lesson),
      }
    }),
    previouslyTaught: taught.data.map(row => String(row.char)),
  }
}
export { decideInk, parseReading, type InkEvidence } from './inkPolicy'
export { parseWritingDraft, type WritingDraft } from './writingDraft'
export { specialKindLabels } from './types'
export { isCharHeld, isTextHeld } from '../utils/chinese-book-content'
export { textbookStrokeNames } from '../utils/strokeName'

export { buildWordReview } from '../final-review/wordBank'
