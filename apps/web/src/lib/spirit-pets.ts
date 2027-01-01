import type { CompanionPreferences } from '@rosie/core'
import type { EvolutionEvent } from '@rosie/spirit-pets'
import type { ElementId, Outfit, PetId } from '@rosie/spirit-pets'

export type SpiritPetId = PetId
export type Subject = 'calc' | 'math' | 'english' | 'chinese'
export type Mistake = {
  subject: Subject
  key: string
  wrong: string
  corrected: string | null
  mastered: string | null
  due: boolean
  title: string | null
}
export const subjectNames = { calc: '口算', math: '数学', english: '英语', chinese: '语文' }
export const questionCounts = { calc: 10, math: 2, english: 5, chinese: 5 }
export type Daily = {
  id: string
  subject: Subject
  position: number
  total: number
  finished: boolean
  score: number
  gain: number
}
export type Prompt = {
  subject: Subject
  prompt: string
  kind: 'number' | 'choice' | 'word'
  image?: { page: string; crop: [number,number,number,number]; box?: [number,number,number,number] }
  favorite?: boolean
  english?: { type: 'E' | 'F'; letters: string[]; clue?: string; hasVariants?: boolean }
  calc?: { signature: string; blockId?: string }
  math?: { title: string; finalQ: string; finalUnit: string }
  choices?: string[]
  label?: string
  hint?: string
  answer?: string
}
export type Activity = Omit<Daily, 'subject'> & {
  subject: Subject | 'all'
  mode: 'challenge' | 'practice' | 'review'
  day: string
  helped: boolean
  deck: Prompt[]
  results: Array<{
    ok: boolean
    helped: boolean
    gain?: number
    credit?: 'paid' | 'wrong' | 'help' | 'duplicate' | 'limit'
  }>
}

export function isChallengeChoice(mode: Activity['mode'], question: Prompt) {
  return mode !== 'review' && question.kind === 'choice' &&
    (question.subject === 'chinese' || question.subject === 'english')
}

// Spelling waits for a deliberate submission, then shares the same confirmation and correction flow.
export function hasAnswerFeedback(mode: Activity['mode'], question: Prompt) {
  return !!question.english || isChallengeChoice(mode, question)
}

export type SpiritAmounts = Record<ElementId, number>

type SpiritProfile = {
  points: number
  peak: number
  satiety: number
  rounds: number
  lost: number
  recovery: number
  energy: number
  zeroEnergyDays?: number
  dailyGain?: number
  outfit: Outfit
  nick: string | null
  xp: number
  stage: number | null
  adoptedAt: string
  bells: ElementId[]
}

export type SpiritState = {
  holiday: boolean
  preferences: CompanionPreferences
  pending: EvolutionEvent[]
  celebrated: boolean
  day: string
  tomatoes: number
  daily: Daily | null
  unfinished: string | null
  mistakes: Mistake[]
  guardian: SpiritPetId | null
  taught: number
  companion: SpiritPetId | null
  unlocked: SpiritPetId[]
  pets: Partial<Record<SpiritPetId, SpiritProfile>>
  history: Array<SpiritAmounts & {
    id: string
    pet: SpiritPetId
    at: string
    reason: 'practice' | 'restore' | 'feed' | 'correct' | 'master' | 'challenge' | 'tomato'
    tomatoes: number
    subject: Subject | null
    gain: number
    before: number
    after: number
  }>
}

export type SpiritAction =
  | { kind: 'guardian'; pet: PetId; active: boolean }
  | { kind: 'dress'; pet: PetId; outfit: Outfit }
  | { kind: 'photo'; pet: PetId; group: boolean; title: string; note: string; pose: 'line' | 'arc' }
  | { kind: 'adopt' | 'companion'; pet: SpiritPetId }
  | { kind: 'rename'; pet: SpiritPetId; nick: string }
  | { kind: 'shape'; pet: SpiritPetId; stage: number | null }
