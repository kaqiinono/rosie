'use client'

import { useEffect, useRef, useState, type RefObject } from 'react'
import { AppDialog, StickerCard } from '@rosie/ui'
import { Button } from '@rosie/ui/themes'
import { playWalletView } from '@/lib/time-tree/playTime'
import type { PlayWallet } from '@/lib/time-tree/types'
import { useScreenWakeLock } from './useScreenWakeLock'
import styles from './PlayBubble.module.css'

function clock(ms: number, countingDown = false) {
  const seconds = countingDown ? Math.ceil(ms / 1000) : Math.floor(ms / 1000)
  return `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`
}

function durationLabel(ms: number) {
  const seconds = Math.floor(ms / 1000)
  const minutes = Math.floor(seconds / 60)
  if (!seconds) return '0 分钟'
  if (!minutes) return `${seconds} 秒`
  return seconds % 60 ? `${minutes} 分 ${seconds % 60} 秒` : `${minutes} 分钟`
}

function playChime(context: AudioContext | null) {
  if (context?.state !== 'running') return
  const start = context.currentTime
  for (const [index, frequency] of [784, 1047].entries()) {
    const at = start + index * 0.18
    const note = context.createOscillator()
    const volume = context.createGain()
    note.frequency.value = frequency
    volume.gain.setValueAtTime(0.001, at)
    volume.gain.exponentialRampToValueAtTime(0.18, at + 0.025)
    volume.gain.exponentialRampToValueAtTime(0.001, at + 0.23)
    note.connect(volume)
    volume.connect(context.destination)
    note.start(at)
    note.stop(at + 0.24)
    note.onended = () => {
      note.disconnect()
      volume.disconnect()
    }
  }
}

export type PlayBubbleRow = { id: string; name: string; milliseconds: number; received: boolean }

export type PlayBubbleFaceProps = {
  balance: number
  left: number | null
  fraction: number | null
  ended: boolean
  open: boolean
  addTime: () => void
  openDetails: () => void
  labelRef: RefObject<HTMLButtonElement | null>
  homeworkMinutes?: number
  compact?: boolean
  floating?: boolean
}

export function usePlayClock(wallet: PlayWallet | undefined, clockOffsetMs = 0) {
  const [now, setNow] = useState(Date.now)
  const audio = useRef<AudioContext | null>(null)
  const lastChime = useRef<number | null>(null)
  const view = playWalletView(wallet, now + clockOffsetMs)
  const deadline = view.endsAt === undefined ? null : view.endsAt - clockOffsetMs
  useScreenWakeLock(view.running ? deadline : null)

  useEffect(() => {
    if (deadline === null) return
    const sync = () => setNow(Date.now())
    const delay = Math.max(0, deadline - Date.now())
    const timeout = window.setTimeout(sync, delay)
    const interval = delay > 0 ? window.setInterval(() => {
      sync()
      if (Date.now() >= deadline) window.clearInterval(interval)
    }, 250) : undefined
    document.addEventListener('visibilitychange', sync)
    return () => {
      window.clearTimeout(timeout)
      window.clearInterval(interval)
      document.removeEventListener('visibilitychange', sync)
    }
  }, [deadline])

  useEffect(() => {
    if (view.endedAt === undefined || lastChime.current === view.endedAt) return
    lastChime.current = view.endedAt
    playChime(audio.current)
  }, [view.endedAt])

  useEffect(() => () => {
    if (audio.current) void audio.current.close().catch(() => {})
    audio.current = null
  }, [])

  function activateSound() {
    try {
      if (typeof AudioContext !== 'undefined') audio.current ??= new AudioContext()
      if (audio.current && audio.current.state !== 'running') void audio.current.resume().catch(() => {})
    } catch {
      // The visual alert is independent of audio.
    }
    setNow(Date.now())
  }

  return { ...view, activateSound }
}

function BlueWings() {
  const wing = (
    <>
      <path d="M51 34C39 33 35 17 20 9 14 6 8 5 4 8c0 12 7 19 15 23C9 29 6 34 9 40c4 7 13 9 21 7-1 5 2 8 8 7 8-1 15-10 13-20Z"
        fill="#8ed8ff" />
      <path d="M45 42c-10-1-18-9-24-17m17 24c-7 0-13-3-18-7" fill="none" />
    </>
  )
  return (
    <svg aria-hidden="true" viewBox="0 0 152 58" className="pointer-events-none absolute top-1/2 left-1/2 w-[185%] -translate-x-1/2 -translate-y-1/2 overflow-visible"
      stroke="#2563a6" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      <g className={styles.wing}>{wing}</g>
      <g transform="translate(152 0) scale(-1 1)">
        <g className={styles.wing}>{wing}</g>
      </g>
    </svg>
  )
}

export function PlayBubbleFace({ balance, left, fraction, ended, open, addTime, openDetails, labelRef, homeworkMinutes, compact = false, floating = false }: PlayBubbleFaceProps) {
  const status = ended ? '玩耍时间到啦！' : left !== null && left === balance && balance > 0 ? '已加到全部余额' : ''
  const time = clock(left ?? balance, left !== null)
  const hours = Math.floor((homeworkMinutes ?? 0) / 60)
  const remainder = (homeworkMinutes ?? 0) % 60
  const homeworkLabel = homeworkMinutes === undefined ? '—' :
    [hours && `${hours} 小时`, remainder && `${remainder} 分`].filter(Boolean).join(' ') || '0 分'

  return (
    <div className={`${styles.bubble} ${compact ? styles.compact : ''} ${floating ? styles.float : ''} relative grid place-items-center select-none`}>
      <BlueWings />
      <div aria-hidden="true" className={`tg-bubble ${styles.globe}`} />
      {/* native-ok: 圆形泡泡和计时弧共用一个命中区。 */}
      <button type="button" className="pointer-events-auto relative grid size-full cursor-pointer touch-manipulation place-content-center justify-items-center rounded-full text-sky-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-700 disabled:cursor-default"
        aria-label={left === null ? `开始玩耍，余额 ${durationLabel(balance)}` : `给本轮加五分钟，剩余 ${time}`}
        onClick={addTime} disabled={balance <= 0}>
        {fraction !== null && (
          <svg aria-hidden="true" viewBox="0 0 86 86" className="pointer-events-none absolute inset-0 size-full text-sky-700">
            <circle cx="43" cy="43" r="39" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round"
              pathLength="100" strokeDasharray={`${fraction * 100} 100`} transform="rotate(-90 43 43)" />
          </svg>
        )}
        <span className={`leading-tight font-bold ${compact ? 'text-xs' : 'text-sm'}`}>玩耍泡泡</span>
        <span className={`leading-tight font-extrabold tabular-nums ${compact ? 'text-2xl' : 'text-3xl'}`}>{time}</span>
      </button>
      <span role="status" className="pointer-events-none absolute bottom-full mb-1 text-center text-xs font-bold whitespace-nowrap text-sky-950">
        {status}
      </span>
      <div className="pointer-events-none absolute top-full left-1/2 mt-1 -translate-x-1/2">
        <Button ref={labelRef} type="button" color="sky" variant="surface" size="1"
          className={`pointer-events-auto whitespace-nowrap ${compact ? 'min-h-8' : 'min-h-11'}`} aria-haspopup="dialog" aria-expanded={open} onClick={openDetails}>
          今日作业空档 {homeworkLabel}
        </Button>
      </div>
    </div>
  )
}

export function PlayBubbleDetails({ face, rows, setOpen, running, pause, resume, stop, simulateCompletion, error }: {
  face: PlayBubbleFaceProps
  rows: PlayBubbleRow[]
  setOpen: (open: boolean) => void
  running: boolean
  pause: () => void
  resume: () => void
  stop: () => void
  simulateCompletion?: (id: string) => void
  error?: string
}) {
  const earned = rows.reduce((total, row) => row.received ? total + row.milliseconds : total, 0)
  const forecast = rows.reduce((total, row) => row.received ? total : total + row.milliseconds, 0)
  const projected = earned + forecast

  return (
    <AppDialog title="玩耍泡泡" presentation="bottom-drawer" centerBottomDrawerOnDesktop compactBottomDrawer
      open={face.open} onOpenChange={setOpen} returnFocusRef={face.labelRef}
      footer={face.left !== null && (
        <div className="flex flex-wrap justify-center gap-2">
          <Button type="button" color="sky" variant="soft" onClick={running ? pause : resume}>
            {running ? '暂停' : '继续玩'}
          </Button>
          <Button type="button" color="gray" variant="soft" onClick={stop}>结束这轮</Button>
        </div>
      )}>
      <div className="grid gap-4">
        <StickerCard tone="sky" variant="soft" className="grid justify-items-center gap-1 text-center text-sky-950">
          <p className="text-sm font-bold">可玩余额</p>
          <p className="text-5xl leading-none font-extrabold tabular-nums" aria-label={durationLabel(face.balance)}>{clock(face.balance)}</p>
          {face.ended && <p role="status" className="text-sm font-bold">玩耍时间到啦！</p>}
          {face.left !== null && (
            <p role="timer" className="text-sm font-bold tabular-nums">{running ? '本轮还剩' : '已暂停'} {clock(face.left, true)}</p>
          )}
        </StickerCard>

        <section aria-labelledby="play-today" className="grid gap-2">
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 font-bold">
            <h3 id="play-today">{forecast ? '今天全做完预计攒' : '今天一共攒到'}</h3>
            <p className="text-lg text-sky-950 tabular-nums">{durationLabel(projected)}</p>
          </div>
          <div aria-hidden="true" className="flex h-3 overflow-hidden rounded-full bg-sky-200">
            <span className="h-full rounded-full bg-sky-700" style={{ width: `${projected ? earned / projected * 100 : 0}%` }} />
          </div>
          <div className="flex flex-wrap justify-between gap-x-3 gap-y-1 text-sm font-bold">
            <p className="flex items-center gap-1.5"><span aria-hidden="true" className="size-2.5 rounded-full bg-sky-700" />已攒 {durationLabel(earned)}</p>
            {forecast > 0 && <p className="flex items-center gap-1.5"><span aria-hidden="true" className="size-2.5 rounded-full bg-sky-200" />预计再攒 {durationLabel(forecast)}</p>}
          </div>
        </section>

        {error && <p role="alert" className="text-sm font-bold text-red-800">{error}</p>}
        {rows.length > 0 && <details className="border-t border-kid-line pt-3">
          <summary className="cursor-pointer py-1 text-sm font-bold text-sky-950">查看作业明细</summary>
          <ul className="mt-2 grid gap-2">
            {rows.map(task => {
              const done = task.received
              return (
                <li key={task.id} className="flex min-h-8 flex-wrap items-center justify-between gap-x-3 gap-y-1 text-sm">
                  <span>{task.name}</span>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold">{done ? '已攒 ' : '预计 +'}{durationLabel(task.milliseconds)}</span>
                    {simulateCompletion && !task.received && (
                      <Button type="button" color="sky" size="1" variant="soft"
                        onClick={() => simulateCompletion(task.id)} aria-label={`模拟完成${task.name}`}>
                        模拟完成
                      </Button>
                    )}
                  </div>
                </li>
              )
            })}
          </ul>
        </details>}
      </div>
    </AppDialog>
  )
}

