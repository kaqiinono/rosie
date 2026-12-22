import type {
  EnglishPlanAttempt, EnglishPlanPractice, EnglishPlanQuestionFormat, EnglishPlanQuizType, QuizType,
  WeekDayProgress, WeeklyPlanSessionStash,
} from '@rosie/core'

// Preserve the original storage contract for older clients, existing plans,
// pending backups and historical evidence. Only cross this boundary once.
type StoredQuizType = 'A' | 'B' | 'C' | 'D'
export function fromStoredQuizType(type: unknown): QuizType {
  if (type === 'D' || type === 'E') return 'E'
  if (type === 'A' || type === 'B' || type === 'C') return type
  throw new Error('未知的英语练习题型')
}
export function toStoredQuizType(type: QuizType): StoredQuizType {
  return type === 'E' ? 'D' : type
}

// Weekly/daily plans include both D and E. The same permutation is its own inverse.
export function exchangeType(type: EnglishPlanQuizType): EnglishPlanQuizType {
  return type === 'D' ? 'E' : type === 'E' ? 'D' : type
}

export function exchangePracticeCodes(practice: EnglishPlanPractice): EnglishPlanPractice {
  return {
    ...practice,
    consolidateTypes: practice.consolidateTypes.map(exchangeType),
    previewTypes: practice.previewTypes.map(exchangeType),
  }
}

function exchangeAttempt(attempt: EnglishPlanAttempt): EnglishPlanAttempt {
  return attempt?.task === 'D' || attempt?.task === 'E'
    ? { ...attempt, task: exchangeType(attempt.task) } : attempt
}

export function exchangeDayCodes(day: WeekDayProgress): WeekDayProgress {
  return Array.isArray(day?.wordAttempts)
    ? { ...day, wordAttempts: day.wordAttempts.map(exchangeAttempt) } : day
}

// The serialized slot payload is identical except for the discriminant. Leave
// the assignment fingerprint, answer indices, options and letter masks intact.
export function exchangeQuestionCodes<T extends EnglishPlanQuestionFormat>(questions: T[]): T[] {
  return questions.map(q => q?.type === 'D' || q?.type === 'E'
    ? { ...q, type: exchangeType(q.type) } : q) as T[]
}

export function exchangeSessionCodes(stash: WeeklyPlanSessionStash): WeeklyPlanSessionStash {
  return {
    ...stash,
    quizQs: exchangeQuestionCodes(stash.quizQs),
    quizResults: stash.quizResults.map(r => r?.planAttempt
      ? { ...r, planAttempt: exchangeAttempt(r.planAttempt) } : r),
  }
}
