'use client'

import { useEffect, useState } from 'react'
import { CONFETTI_COLORS, subscribeConfetti } from '@rosie/core'

function makePieces(count: number) {
  return Array.from({ length: count }, (_, index) => ({
    size: 6 + Math.random() * 8,
    color: CONFETTI_COLORS[index % CONFETTI_COLORS.length],
    left: `${Math.random() * 100}vw`,
    animation: `fall ${1 + Math.random() * 2}s linear forwards`,
  }))
}

type Burst = { id: number; pieces: ReturnType<typeof makePieces> }

export function ConfettiLayer() {
  const [bursts, setBursts] = useState<Burst[]>([])
  useEffect(() => {
    const timers = new Set<number>()
    const unsubscribe = subscribeConfetti(count => {
      const id = window.setTimeout(() => {
        timers.delete(id)
        setBursts(current => current.filter(burst => burst.id !== id))
      }, 3000)
      timers.add(id)
      const burst = { id, pieces: makePieces(count) }
      setBursts(current => [...current, burst])
    })
    return () => {
      unsubscribe()
      timers.forEach(id => window.clearTimeout(id))
    }
  }, [])

  return bursts.map(({ id, pieces }) => (
    <div key={id} aria-hidden className="pointer-events-none">
      {pieces.map(({ size, color, left, animation }, i) => (
        <span key={i} style={{ position: 'fixed', top: -10, left, width: size, height: size,
          borderRadius: 2, background: color, zIndex: 9999, animation }} />
      ))}
    </div>
  ))
}
