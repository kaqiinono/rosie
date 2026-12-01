'use client'

import { memo, useEffect, useMemo, useState } from 'react'
import { homeworkAvailabilityWindows } from '@rosie/tasks'
import { dayOf, shift } from '@/lib/time-tree/types'
import styles from './PlayBubble.module.css'

type CountdownDisplay = { seconds: number; active: boolean; previousSeconds?: number }

function formatMinutes(minutes: number) {
  const hours = Math.floor(minutes / 60)
  const remainder = minutes % 60
  if (!hours) return `${remainder}分`
  return remainder ? `${hours}小时${remainder}分` : `${hours}小时`
}

function formatCountdown(seconds: number) {
  const hours = Math.floor(seconds / 3600)
  const minutes = String(Math.floor(seconds / 60) % 60).padStart(2, '0')
  const remainder = String(seconds % 60).padStart(2, '0')
  return hours ? `${hours}:${minutes}:${remainder}` : `${minutes}:${remainder}`
}

export const PlayAvailabilityCountdown = memo(function PlayAvailabilityCountdown({ timetable, clockOffsetMs }: {
  timetable: Parameters<typeof homeworkAvailabilityWindows>[0]
  clockOffsetMs: number
}) {
  const [day, setDay] = useState(() => dayOf(new Date(Date.now() + clockOffsetMs)))
  const [display, setDisplay] = useState<CountdownDisplay | null>(null)
  const windows = useMemo(() => homeworkAvailabilityWindows(timetable, day), [timetable, day])

  useEffect(() => {
    const midnight = Date.parse(`${day}T00:00:00+08:00`)
    const nextMidnight = Date.parse(`${shift(day, 1)}T00:00:00+08:00`)
    let timer: number | undefined

    const update = (animate: boolean) => {
      window.clearTimeout(timer)
      if (document.hidden) return

      const now = Date.now() + clockOffsetMs
      if (now < midnight || now >= nextMidnight) {
        setDay(dayOf(new Date(now)))
        return
      }

      let remainingMs = 0
      let activeEnd: number | undefined
      let nextUpdate = nextMidnight
      for (const { from, to } of windows) {
        if (to <= now) continue
        remainingMs += to - Math.max(now, from)
        if (from <= now) activeEnd = to
        else nextUpdate = Math.min(nextUpdate, from)
      }

      const active = activeEnd !== undefined
      const seconds = active ? Math.ceil(remainingMs / 1000) : Math.floor(remainingMs / 1000)
      setDisplay(previous => {
        if (previous?.seconds === seconds && previous.active === active) return previous
        const previousSeconds = animate && active && previous?.active && previous.seconds === seconds + 1
          ? previous.seconds : undefined
        return { seconds, active, previousSeconds }
      })

      if (activeEnd !== undefined) {
        // Wake when the displayed second changes or this gap ends, whichever comes first.
        nextUpdate = Math.min(activeEnd, now + (remainingMs % 1000 || 1000))
      }
      timer = window.setTimeout(() => update(true), Math.max(1, nextUpdate - Date.now() - clockOffsetMs))
    }

    const sync = () => update(false)
    sync()
    window.addEventListener('focus', sync)
    document.addEventListener('visibilitychange', sync)
    return () => {
      window.clearTimeout(timer)
      window.removeEventListener('focus', sync)
      document.removeEventListener('visibilitychange', sync)
    }
  }, [clockOffsetMs, day, windows])

  if (!display) return '—'
  const minutes = formatMinutes(Math.floor(display.seconds / 60))
  if (!display.active) return minutes

  const time = formatCountdown(display.seconds)
  const previousTime = display.previousSeconds === undefined ? undefined : formatCountdown(display.previousSeconds)
  return (
    <>
      <span className="sr-only">{minutes}{display.seconds % 60}秒</span>
      <span aria-hidden="true" className={styles.flipClock}>
        {time.split('').map((digit, index) => {
          const position = time.length - index
          if (digit === ':') return <span key={position}>:</span>
          const previousDigit = previousTime?.at(-position)
          return (
            <span key={position} className={styles.flipDigit}>
              {digit}
              {previousDigit && previousDigit !== digit && (
                <span key={digit} className={styles.flipPages}>
                  <span className={styles.flipOutgoing}>{previousDigit}</span>
                  <span className={styles.flipIncoming}>{digit}</span>
                </span>
              )}
            </span>
          )
        })}
      </span>
    </>
  )
})
