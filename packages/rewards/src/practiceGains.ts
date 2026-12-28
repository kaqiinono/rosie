import { supabase } from '@rosie/core'

export type GainChannel = 'math' | 'characters' | 'special' | 'review' | 'favorite' | 'parent' | 'workbook'
export type PracticeGain = { id: string; gain: number; amount: number }
type Listener = {
  owner: string
  subject: 'math' | 'chinese'
  channels: readonly GainChannel[]
  receive: (credit: PracticeGain) => void
}
const listeners = new Set<Listener>()

export function subscribePracticeGains(listener: Listener) {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

// Capture only the runs mounted at submission. A late save cannot credit the next run.
export function capturePracticeGain(owner: string, subject: Listener['subject'], channel: GainChannel) {
  // A practice drawer/portal may cover another session in the same subject.
  const target = [...listeners].reverse().find(l => l.owner === owner && l.subject === subject && l.channels.includes(channel))
  return (operation: string, startedAt?: string) => {
    if (!target || !listeners.has(target)) return
    async function read() {
      const {data,error} = await supabase.rpc('read_practice_gain', {
        p_subject: subject, p_operation: operation, p_started_at: startedAt ?? null,
      })
      if (error) throw error
      if (!data || typeof data.id !== 'string' || !Number.isFinite(data.gain) ||
          data.gain < 0 || !Number.isSafeInteger(data.amount) || data.amount < 1) return
      if (target && listeners.has(target)) target.receive(data)
    }
    // Receipt display must never retry the underlying write.
    void read().catch(() => read()).catch(() => undefined)
  }
}
