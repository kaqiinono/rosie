'use client'

import { useEffect, useId, useRef, useState } from 'react'
import type { WorkshopCommand, WorkshopResponse, WorkshopSnapshot } from '@rosie/rewards'
import { mountWheel } from './wheelController'
import type { WheelCatalogView } from './WheelCatalog'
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
  const titleId = useId()
  const root = useRef<HTMLDivElement>(null)
  const callbacks = useRef(props)
  const [catalog, setCatalog] = useState<WheelCatalogView | null>(null)

  useEffect(() => { callbacks.current = props }, [props])
  useEffect(() => {
    if (!root.current) return
    return mountWheel(root.current, {
      variant,
      request: command => callbacks.current.request(command),
      confirmAction: (action, name) => callbacks.current.confirmAction?.(action, name) ?? Promise.resolve(false),
      onHome: () => callbacks.current.onHome?.(),
      onReady: snapshot => callbacks.current.onReady?.(snapshot),
      onError: message => callbacks.current.onError?.(message),
      onSpinFinished: ticket => callbacks.current.onSpinFinished?.(ticket),
      onCatalog: setCatalog,
    })
  }, [variant])

  const compact = variant === 'tree'
  return (
    <div ref={root} className="draw-wheel" data-mode="reward" data-embed={compact ? 'tree' : undefined}
      style={{ visibility: 'hidden' }} tabIndex={-1}>
      <div className="ambient-layer" data-wheel-part="ambient-layer" aria-hidden="true" hidden={compact} />
      <canvas data-wheel-part="confetti-canvas" aria-hidden="true" />
      <div className="app-shell">
        <WheelHeader />
        <div className="main-grid">
          <WheelStage compact={compact} />
          <WheelWorkshop catalog={catalog} />
        </div>
      </div>
      <WheelResult titleId={titleId} />
      <WheelToast />
      <WheelStatus />
    </div>
  )
}
