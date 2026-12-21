import { useMemo, useRef, useState } from 'react'
import type { Group } from 'three'
import { eggDuration, knocks, type EggMotion } from './dragonEggMotion'
import type { FlowerCode } from './useFlowerCode'

type Place = 'flowers' | 'answered' | 'nest'
type Action = 'idle' | 'listen' | 'warm' | 'carry'

// The egg belongs to the island, so visiting the lodge again or replaying
// a puzzle doesn't undo the trip home. No wallet or learning state is used.
export function useEggCare(code: FlowerCode, lodgeReady: boolean) {
  const [place, setPlace] = useState<Place>('flowers')
  const [action, setAction] = useState<Action>('idle')
  const shell = useRef<Group>(null)
  const time = useRef(0)
  const previous = useRef(0)
  const running = useRef(false)
  const home = place === 'nest'
  const busy = action !== 'idle'
  const canTap = !busy && (code.phase === 'egg' || (home && lodgeReady))
  const knock = code.knock
  const target = useMemo(() => ({
    group: shell,
    activate() {
      if (!canTap || running.current) return
      running.current = true
      previous.current = time.current = 0
      knock(0)
      setAction('listen')
    },
  }), [canTap, knock])

  function carry() {
    if (code.phase !== 'egg' || place === 'flowers' || running.current) return
    running.current = true
    time.current = 0
    setAction('carry')
  }
  function leave() {
    // Leaving during a requested transfer settles the egg in its cradle.
    if (action === 'carry') setPlace('nest')
    running.current = false
    setAction('idle')
    code.leave()
  }
  function advance() {
    if (!running.current || !busy) return
    const t = time.current
    if (action === 'carry') {
      if (t >= eggDuration.carry) leave()
      return
    }
    if (previous.current < knocks[0] && t >= knocks[0]) knock(1)
    if (previous.current < knocks[1] && t >= knocks[1]) {
      knock(2)
      if (!home) setPlace('answered')
      setAction('warm')
    }
    previous.current = t
    if (t >= eggDuration.reply) {
      running.current = false
      setAction('idle')
    }
  }
  const motion: EggMotion | undefined = busy ? { kind: action === 'carry' ? 'carry' : 'reply', time } : undefined
  function advanceMotion(dt: number) {
    if (!document.hidden) time.current += dt
  }
  return { action, motion, advanceMotion, home, answered: place !== 'flowers', busy, canTap, target, advance, carry, leave }
}

export type EggCare = ReturnType<typeof useEggCare>
