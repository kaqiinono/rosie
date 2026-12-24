'use client'

import { useEffect, useRef, useState } from 'react'
import { useImmersive } from '@rosie/core'
import { SpiritEntry } from '@/components/spirit-pets/SpiritEntry'
import { Button } from '@rosie/ui/themes'
import { FocusPanel, RewardsPanel, StatsPanel, TimerHeader } from './TomatoMarkup'
import { TomatoDecorations } from './TomatoDecorations'
import { TimerDialogs } from './TimerDialogs'
import { ZenClock } from './TimerClock'
import { useTomatoTimer, type TimerProps } from './useTomatoTimer'
import './tomato.css'

export default function TomatoTimer(props: TimerProps) {
  const root = useRef<HTMLDivElement>(null)
  const { setIsImmersive } = useImmersive()
  const timer = useTomatoTimer(props)
  const [zen, setZen] = useState(false)

  useEffect(() => {
    setIsImmersive(true)
    const element = root.current
    function fullscreenChanged() {
      if (!document.fullscreenElement) setZen(false)
    }
    document.addEventListener('fullscreenchange', fullscreenChanged)
    return () => {
      document.removeEventListener('fullscreenchange', fullscreenChanged)
      if (element && document.fullscreenElement === element) void document.exitFullscreen().catch(() => {})
      setIsImmersive(false)
    }
  }, [setIsImmersive])

  function toggleZen() {
    timer.pop(zen ? 460 : 620)
    setZen(!zen)
    if (!zen) void root.current?.requestFullscreen?.().catch(() => {})
    else if (root.current && document.fullscreenElement === root.current) void document.exitFullscreen().catch(() => {})
  }

  useEffect(() => {
    function keydown(event: KeyboardEvent) {
      if (event.defaultPrevented || event.repeat || timer.homework?.detail) return
      const target = event.target
      if (target instanceof Element && target !== document.body && !root.current?.contains(target)) return
      if (timer.modal || timer.guard || timer.parent || timer.completion) {
        if (event.key === 'Escape') timer.close()
        return
      }
      if (target instanceof Element && target.closest('input, textarea, select, [contenteditable]')) return
      if (event.code === 'Space') {
        if (target instanceof Element && target.closest('button, a, [role=button]')) return
        event.preventDefault()
        if (timer.homework?.active) timer.homework.toggle()
        else timer.toggle()
      } else if (!timer.homework?.active && event.key.toLowerCase() === 'r') timer.reset(true)
      else if (!timer.homework?.active && event.key.toLowerCase() === 's') timer.skip()
      else if (event.key.toLowerCase() === 'f' || (event.key === 'Escape' && zen)) toggleZen()
    }
    window.addEventListener('keydown', keydown)
    return () => window.removeEventListener('keydown', keydown)
  })

  return (
    <div ref={root} className="tomato-app" data-theme={timer.homework?.active ? 'focus' : timer.state.timer.mode} data-layout={timer.preview ? 'demo' : undefined}>
      <TomatoDecorations burst={timer.burst} toasts={timer.toasts} />
      <div className="app-shell">
        <TimerHeader timer={timer} />
        {!timer.preview && timer.tab === 'timer' && <>
          <SpiritEntry fox paused={timer.state.timer.status === 'running' || !!timer.homework?.active} />
          {timer.focusNotice && <div role="status">{timer.focusNotice}
            {timer.focusNotice.includes('待同步') &&
              <Button size="1" variant="soft" onClick={() => void timer.retryFocus()}>重试</Button>}
          </div>}
        </>}
        <FocusPanel timer={timer} toggleZen={toggleZen} zen={zen} />
        {timer.tab === 'rewards' && <RewardsPanel timer={timer} />}
        {timer.tab === 'stats' && <StatsPanel timer={timer} />}
      </div>
      {zen && !timer.homework?.active && <ZenClock timer={timer} toggleZen={toggleZen} />}
      <TimerDialogs timer={timer} />
    </div>
  )
}
