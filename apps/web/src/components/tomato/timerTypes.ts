type TimerMode = 'focus' | 'shortBreak' | 'longBreak'

type TomatoCoupon = { id: string; icon: string; title: string; cost: number }

export type TomatoState = {
  version: 1
  settings: {
    focusMinutes: number
    shortBreakMinutes: number
    longBreakMinutes: number
    longBreakInterval: number
    chimeStyle: 'marimba' | 'musicbox' | 'twinkle' | 'bell'
    voiceEnabled: boolean
    uiSoundEnabled: boolean
    ambientFocusOnly: boolean
    autoStartBreak: boolean
    strictGuard: boolean
    parentLock: boolean
    ambientMasterVol: number
  }
  timer: {
    mode: TimerMode
    status: 'idle' | 'running' | 'paused'
    roundIndex: number
    focusRound?: string
    totalMs: number
    remainingMs: number
    endTimestamp: number | null
    activeTaskId: string | null
    activePresetId: string | null
  }
  stars: number
  totalTasksDone: number
  unlockedBadges: string[]
  tasks: { id: string; title: string; icon: string; est: number; doneTomatoes: number; completed: boolean }[]
  history: { id: string; mode: string; minutes: number; taskTitle: string; starsEarned: number; dateKey: string; timeLabel: string; varietyEmoji?: string }[]
  dailyStats: Record<string, { tomatoes: number; minutes: number }>
  coupons: TomatoCoupon[]
  redeemedCoupons: (TomatoCoupon & { redeemedAt: string; fulfilled: boolean })[]
  ambientActive: Record<string, boolean>
}
