export type CompanionSubject = 'calc' | 'english' | 'math' | 'chinese'
export type CompanionSignal =
  | 'practice_started' | 'answer_correct' | 'answer_wrong' | 'streak_reached'
  | 'mistake_corrected' | 'practice_completed' | 'daily_plan_completed' | 'focus_completed'
export type PracticePulse = { signal: CompanionSignal; serial: number; streak: number }
export type CompanionPreferences = {
  mode: 'quiet' | 'lively' | 'off'
  follow: boolean
  actions: boolean
  speech: boolean
  streaks: boolean
  evolution: boolean
  daily: boolean
  reduce: boolean
}
export const companionDefaults: CompanionPreferences = {
  mode: 'quiet', follow: false, actions: true, speech: true, streaks: true, evolution: true, daily: true, reduce: false,
}

// Local to a mounted practice. No account, answers, scores or reward commands.
export function nextPulse(previous: PracticePulse, correct: boolean, retry: boolean): PracticePulse {
  const streak = correct && !retry ? previous.streak + 1 : 0
  const signal = !correct ? 'answer_wrong' : retry ? 'mistake_corrected' :
    streak === 3 || streak === 5 || streak === 10 || streak === 20 ? 'streak_reached' : 'answer_correct'
  return { signal, streak, serial: previous.serial + 1 }
}
