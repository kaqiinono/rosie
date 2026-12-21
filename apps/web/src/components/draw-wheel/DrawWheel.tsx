'use client'

import { useEffect, useRef, useState } from 'react'
import type { WorkshopCommand, WorkshopResponse, WorkshopSnapshot } from '@rosie/rewards'
import { createWheelSession, initialView, type WheelSession } from './wheelSession'
import { WheelDecor } from './WheelMascot'
import { WheelResult, WheelStatus, WheelToast } from './WheelOverlays'
import { WheelStage } from './WheelStage'
import { WheelHeader, WheelWorkshop } from './WheelWorkshop'
import './draw-wheel.css'

export type DrawWheelCommand = WorkshopCommand | { action: 'read'; refresh?: boolean }
export type DrawWheelResponse = WorkshopResponse & { startSpin?: boolean }
export type DrawWheelConfirmation = 'delete' | 'reset' | 'clearHistory'

export interface DrawWheelProps {
  variant: 'workshop' | 'tree'
  request: (command: DrawWheelCommand) => Promise<DrawWheelResponse>
  confirmAction?: (action: DrawWheelConfirmation, name?: string) => Promise<boolean>
  onHome?: () => void
  onSpinFinished?: (ticket: string) => void
  onReady?: (snapshot: WorkshopSnapshot) => void
  onError?: (message: string) => void
}

export default function DrawWheel(props: DrawWheelProps) {
  const { variant } = props
  const root = useRef<HTMLDivElement>(null)
  const callbacks = useRef(props)
  const stage = useRef<HTMLDivElement>(null)
  const wheel = useRef<HTMLCanvasElement>(null)
  const confetti = useRef<HTMLCanvasElement>(null)
  const [session, setSession] = useState<WheelSession | null>(null)
  const [view, setView] = useState(initialView)
  const compact = variant === 'tree'

  useEffect(() => { callbacks.current = props }, [props])
  useEffect(() => {
    if (!root.current || !stage.current || !wheel.current || !confetti.current) return
    const mounted = createWheelSession({
      root: root.current, wheelStage: stage.current, wheelCanvas: wheel.current, confettiCanvas: confetti.current,
    }, {
      variant,
      request: command => callbacks.current.request(command),
      confirmAction: (action, name) => callbacks.current.confirmAction?.(action, name) ?? Promise.resolve(false),
      onHome: () => callbacks.current.onHome?.(),
      onReady: snapshot => callbacks.current.onReady?.(snapshot),
      onError: message => callbacks.current.onError?.(message),
      onSpinFinished: ticket => callbacks.current.onSpinFinished?.(ticket),
    }, setView)
    setSession(mounted)
    return () => mounted?.dispose()
  }, [variant])

  useEffect(() => {
    if (compact || !session || view.result) return
    function keyDown(event: KeyboardEvent) {
      if (event.target !== document.body && event.target !== root.current) return
      if (event.code !== 'Space' || event.isComposing || event.defaultPrevented) return
      event.preventDefault()
      if (!event.repeat) void session?.launch(0.2)
    }
    window.addEventListener('keydown', keyDown)
    return () => window.removeEventListener('keydown', keyDown)
  }, [compact, session, view.result])

  const hadResult = useRef(false)
  useEffect(() => {
    if (hadResult.current && !view.result && !view.busy) stage.current?.focus()
    hadResult.current = Boolean(view.result)
  }, [view.result, view.busy])

  return (
    <div ref={root} className="draw-wheel" data-mode={view.preferences.mode} data-embed={compact ? 'tree' : undefined}
      style={{ visibility: view.catalog ? undefined : 'hidden' }} tabIndex={-1}>
      {!compact && <WheelDecor reward={view.preferences.mode === 'reward'} />}
      <canvas ref={confetti} data-wheel-part="confetti-canvas" aria-hidden="true" />
      <div className="app-shell" inert={Boolean(view.busy || view.result)} aria-busy={Boolean(view.busy)}>
        {!compact && session && <WheelHeader preferences={view.preferences} session={session} onHome={props.onHome} />}
        <div className="main-grid">
          <WheelStage compact={compact} stage={stage} canvas={wheel} view={view} session={session} />
          {!compact && session && view.catalog && (
            <WheelWorkshop mode={view.preferences.mode} catalog={view.catalog} session={session} />
          )}
        </div>
      </div>
      {view.result && session && <WheelResult result={view.result} busy={Boolean(view.busy)} session={session} />}
      <WheelToast toast={view.toast} />
      <WheelStatus busy={view.busy} error={view.error} onReload={session?.refresh} />
    </div>
  )
}
