import { useEffect, useState } from 'react'
import { useAuth } from '@rosie/core'
import { subscribePracticeGains, type GainChannel, type PracticeGain } from '@rosie/rewards/practice-gains'
import { usePracticePulse } from '@rosie/ui'
import type { SpiritSubject } from './personal'

export function usePracticeGains(subject: SpiritSubject, track?: GainChannel | readonly GainChannel[]) {
  const { user } = useAuth()
  const { pulse, respond, reset } = usePracticePulse()
  const [total, setTotal] = useState(0)
  const [last, setLast] = useState<PracticeGain>()
  const owner = user?.id
  const channels = typeof track === 'string' ? track : track?.join(',')
  const scope = [owner, subject, channels].join(':')
  const [previousScope, setPreviousScope] = useState(scope)
  if (previousScope !== scope) {
    setPreviousScope(scope)
    setTotal(0)
    setLast(undefined)
    reset()
  }
  useEffect(() => {
    if (!owner || !channels || (subject !== 'chinese' && subject !== 'math')) return
    const seen = new Set<string>()
    let timer: ReturnType<typeof setTimeout>
    const unsubscribe = subscribePracticeGains({
      owner, subject, channels: channels.split(',') as GainChannel[],
      receive(credit) {
        if (seen.has(credit.id)) return
        seen.add(credit.id)
        setTotal(current => Math.round((current + credit.gain) * 10000) / 10000)
        setLast(credit)
        respond(true)
        clearTimeout(timer)
        timer = setTimeout(() => setLast(undefined), 2400)
      },
    })
    return () => { unsubscribe(); clearTimeout(timer) }
  }, [owner, subject, channels, respond])
  return { pulse, total, last }
}
