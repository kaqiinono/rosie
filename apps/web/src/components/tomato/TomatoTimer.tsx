'use client'

import { useLayoutEffect, useEffect, useRef, useState } from 'react'
import { useImmersive } from '@rosie/core'
import { FocusPanel, RewardsPanel, StatsPanel, TimerHeader, TimerOverlays, TomatoDecorations } from './TomatoMarkup'
import type { TomatoRewardList, TomatoStatsList, TomatoTaskList } from './TomatoLists'
import { mountTimer } from './timerController'
import type { TomatoState } from './timerTypes'
import './tomato.css'

type Props = {
  preview?: boolean
  initialState?: unknown
  onSave?: (state: TomatoState) => void
}

export default function TomatoTimer({ preview = false, initialState, onSave }: Props) {
  const root = useRef<HTMLDivElement>(null)
  const { setIsImmersive } = useImmersive()
  const [tasks, setTasks] = useState<TomatoTaskList>()
  const [rewards, setRewards] = useState<TomatoRewardList>()
  const [stats, setStats] = useState<TomatoStatsList>()

  useEffect(() => {
    setIsImmersive(true)
    return () => setIsImmersive(false)
  }, [setIsImmersive])

  useLayoutEffect(() => {
    if (!root.current) return
    return mountTimer(root.current, {
      initialState,
      isDemo: preview,
      onSave,
      renderTasks: setTasks,
      renderRewards: setRewards,
      renderStats: setStats,
      async requestNotification() {
        if (preview || !('Notification' in window)) return false
        try { return await Notification.requestPermission() === 'granted' } catch { return false }
      },
      notify(title, body) {
        if (preview || !('Notification' in window) || Notification.permission !== 'granted') return
        try { new Notification(title, { body }) } catch { /* System notifications unavailable on this platform. */ }
      },
    })
  }, [initialState, onSave, preview])

  return (
    <div ref={root} className="tomato-app" data-theme="focus" data-layout={preview ? 'demo' : undefined}>
      <TomatoDecorations />
      <div className="app-shell">
        <TimerHeader />
        <FocusPanel tasks={tasks} />
        <RewardsPanel rewards={rewards} />
        <StatsPanel stats={stats} />
      </div>
      <TimerOverlays />
    </div>
  )
}
