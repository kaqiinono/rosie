'use client'

import { useHydrated } from '@rosie/core'
import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'

const FIGURE_SIZE = 'h-28 w-28 md:h-36 md:w-36 lg:h-44 lg:w-44'
const CAPTION_STYLE = 'text-sm font-semibold text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.3)]'

type LoadingPose = 'turn' | 'scurry' | 'calm' | 'quiet'

function LoadingFigure({ pose }: { pose: LoadingPose }) {
  const jumping = pose === 'turn' || pose === 'scurry'
  return (
    <div aria-hidden className={`rosieload-${pose} relative mt-2 shrink-0 ${FIGURE_SIZE}`}>
      {jumping && (
        <div className="rosieload-hop-shadow absolute bottom-0 left-1/4 h-[6%] w-1/2 rounded-[50%] bg-amber-800/20" />
      )}
      <div className={jumping ? 'rosieload-hop relative h-full' : 'h-full'}>
        <div className="rosieload-sprite h-full" />
      </div>
    </div>
  )
}

function ScurryLoading() {
  const [calm, setCalm] = useState(false)

  useEffect(() => {
    const timer = window.setTimeout(() => setCalm(true), 3000)
    return () => window.clearTimeout(timer)
  }, [])

  return (
    <>
      <LoadingFigure pose={calm ? 'calm' : 'scurry'} />
      <p className={CAPTION_STYLE}>{calm ? '别急，马上就好…' : '加载中...'}</p>
    </>
  )
}

function RoundSpinLoading({ quiet = false }: { quiet?: boolean }) {
  return (
    <>
      <LoadingFigure pose={quiet ? 'quiet' : 'turn'} />
      <p className={quiet ? 'text-text-secondary text-sm font-semibold' : CAPTION_STYLE}>
        加载中...
      </p>
    </>
  )
}

function ContentLoading() {
  return (
    <>
      <LoadingFigure pose="turn" />
      <p className="text-text-secondary flex items-center gap-2 text-base font-bold tracking-wide">
        加载中
        <span aria-hidden className="flex gap-1">
          <span className="motion-safe:animate-loading-dot size-1.5 rounded-full bg-rose-400" />
          <span className="motion-safe:animate-loading-dot size-1.5 rounded-full bg-amber-400 motion-safe:[animation-delay:140ms]" />
          <span className="motion-safe:animate-loading-dot size-1.5 rounded-full bg-sky-400 motion-safe:[animation-delay:280ms]" />
        </span>
      </p>
    </>
  )
}

type LoadingOverlayProps = { visible: boolean; placement?: 'overlay' | 'content'; appearance?: 'default' | 'quiet' }

export default function LoadingOverlay({ visible, placement = 'overlay', appearance = 'default' }: LoadingOverlayProps) {
  if (!visible) return null
  const quiet = appearance === 'quiet'
  if (placement === 'overlay') return <ScreenLoading quiet={quiet} />

  return (
    <div role="status" className="rosieload-content relative flex flex-1 flex-col items-center justify-center gap-3 overflow-hidden">
      {quiet ? <RoundSpinLoading quiet /> : <ContentLoading />}
    </div>
  )
}

function ScreenLoading({ quiet }: { quiet: boolean }) {
  const hydrated = useHydrated()
  const [scurry] = useState(() => Math.random() < 0.5)

  // 全屏实例挂到同一层，避免导航卡片的变换和裁剪影响遮罩。
  const screen = (
    <div
      role="status"
      aria-live="polite"
      className={`rosieload-screen fixed inset-0 z-[9999] flex flex-col items-center justify-center gap-3 ${quiet ? 'bg-surface-dim' : 'bg-amber-950/30'}`}
    >
      {!hydrated ? (
        <p className={quiet ? 'text-text-secondary' : CAPTION_STYLE}>加载中...</p>
      ) : scurry && !quiet ? <ScurryLoading /> : <RoundSpinLoading quiet={quiet} />}
    </div>
  )
  return hydrated ? createPortal(screen, document.body) : screen
}
