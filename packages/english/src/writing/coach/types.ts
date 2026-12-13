// Aligned by printed weekly timetable. Today's task is the only completion target.
export type CoachWeek = [
  goal: string,
  strategy: string,
  prompts: [string, string, string, string, string],
]

export interface CoachFeedback {
  quote: string
  evidence?: string
  praise: string
  question: string | null
}

// Only keep the latest response per day. The full draft already lives in the
// manuscript and must not be duplicated for every help request.
export interface CoachRecord {
  hints: number
  reviews: number
  feedback?: CoachFeedback
  changed?: boolean
}

export interface LessonHelp {
  material?: boolean
  hints: number
  reviews: number
  model: boolean
}
