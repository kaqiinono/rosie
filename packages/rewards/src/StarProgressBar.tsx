'use client'

import { useEffect, useState } from 'react'
import { useStarHud } from './StarHudProvider'
import { STAR_COLOR_HEX, type StarColor } from './star-types'

interface Props {
  /** Which color of star this page rewards. */
  color: StarColor
  /** Target number of stars for the progress bar to fill. */
  target: number
  /** Optional total from this exercise, independent of earlier sessions. */
  value?: number
  /** Optional label override. Default uses 中文 label by color. */
  label?: string
  /** Show milestone tick marks at each 25% of target. */
  milestones?: boolean
  /** Compact layout for mobile. */
  compact?: boolean
  /** 'light' = designed for pale cards (default, existing callers); 'dark' = translucent dark card. */
  appearance?: 'light' | 'dark'
  /** 'stacked' = label row over full-width track (default); 'inline' = one row (badge+label | track | value) on wide screens, wrapping to two compact rows on narrow screens. */
  layout?: 'stacked' | 'inline'
}

/** Animated star progress for the current page/session. */
export default function StarProgressBar({
  color,
  target,
  value: roundValue,
  label,
  milestones = true,
  compact = false,
  appearance = 'light',
  layout = 'stacked',
}: Props) {
  const hud = useStarHud()
  const value = roundValue ?? hud.session[color]
  const hex = STAR_COLOR_HEX[color]
  const pct = target > 0 ? Math.min(100, (value / target) * 100) : 0

  // Pulse effect when value increases
  const [pulse, setPulse] = useState(false)
  const [prev, setPrev] = useState(value)
  if (value !== prev) {
    if (value > prev) setPulse(true)
    setPrev(value)
  }
  useEffect(() => {
    if (!pulse) return
    const t = window.setTimeout(() => setPulse(false), 600)
    return () => window.clearTimeout(t)
  }, [pulse])

  const ticks = milestones && target > 0 ? [0.25, 0.5, 0.75].map((f) => Math.round(f * target)) : []

  const textColor = appearance === 'dark' ? hex.soft : hex.outline
  const shapeGlyph = { star: '⭐', moon: '🌙', sun: '☀️', cloud: '☁️' }[hex.shape]
  const badge = (
    <span
      className="font-fredoka inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] leading-none font-black"
      style={{
        background: hex.primary,
        color: '#fff',
        boxShadow: `0 2px 0 ${hex.outline}`,
        border: `1.5px solid ${hex.outline}`,
      }}
      aria-label={hex.cnLabel}
    >
      {hex.badge}
    </span>
  )
  const labelNode = (
    <span
      className={`font-fredoka text-[12px] font-black ${pulse ? 'animate-pulse' : ''}`}
      style={{ color: textColor }}
    >
      {label ?? `${hex.cnLabel}${hex.shapeLabel}`}
    </span>
  )
  const valueNode = (
    <span
      className="font-fredoka text-[12px] font-black tabular-nums"
      style={{ color: textColor }}
    >
      <span className={pulse ? 'inline-block animate-bounce' : 'inline-block'}>{value}</span>
      <span className="text-[10px] opacity-60">/{target}</span>
      <span className="ml-0.5 text-[11px]" aria-hidden>
        {shapeGlyph}
      </span>
    </span>
  )

  const track = (
    <div
      role="progressbar"
      aria-label={label ?? `${hex.cnLabel}${hex.shapeLabel}`}
      aria-valuemin={0}
      aria-valuemax={target}
      aria-valuenow={Math.min(value, target)}
      aria-valuetext={`${value} / ${target} ${hex.shapeLabel}`}
      className="relative h-3 w-full overflow-hidden rounded-full"
      style={
        appearance === 'dark'
          ? {
              background: 'rgba(255,255,255,0.09)',
              boxShadow: 'inset 0 3px 0 rgba(0,0,0,.4)',
            }
          : {
              background: 'rgba(0,0,0,0.06)',
              boxShadow: 'inset 0 3px 0 rgba(0,0,0,.3)',
            }
      }
    >
      {/* Filled portion */}
      <div
        className="absolute inset-y-0 left-0 rounded-full transition-[width] duration-500 ease-out"
        style={{
          width: `${pct}%`,
          background: hex.primary,
        }}
      />
      {/* Milestone ticks */}
      {ticks.map((t, index) => (
        <div
          key={index}
          className="absolute top-1/2 h-2 w-0.5 -translate-y-1/2 rounded-full"
          style={{
            left: `${(t / target) * 100}%`,
            background:
              value >= t
                ? '#ffffff'
                : appearance === 'dark'
                  ? 'rgba(255,255,255,0.18)'
                  : 'rgba(0,0,0,0.18)',
            boxShadow: value >= t ? `0 0 4px ${hex.glow}` : 'none',
          }}
          aria-hidden
        />
      ))}
      {/* Goal flag */}
      <div
        className="absolute top-1/2 right-0.5 -translate-y-1/2 text-[10px] leading-none"
        style={{
          filter: value >= target ? `drop-shadow(0 0 4px ${hex.glow})` : 'grayscale(40%)',
          opacity: value >= target ? 1 : 0.5,
        }}
        aria-hidden
      >
        🏁
      </div>
    </div>
  )

  // Inline: one row on wide screens (label | flex track | value); on narrow
  // screens the track drops to a full-width second row (label + value on row 1).
  if (layout === 'inline') {
    return (
      <div className={`flex flex-wrap items-center gap-x-3 gap-y-1.5 ${compact ? '' : 'p-1'}`}>
        <div className="flex shrink-0 items-center gap-1.5">
          {badge}
          {labelNode}
        </div>
        <div className="order-3 w-full sm:order-2 sm:w-auto sm:min-w-24 sm:flex-1">{track}</div>
        <div className="order-2 ml-auto shrink-0 sm:order-3 sm:ml-0">{valueNode}</div>
      </div>
    )
  }

  return (
    <div className={`flex flex-col gap-1.5 ${compact ? '' : 'p-1'}`}>
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-1.5">
          {badge}
          {labelNode}
        </div>
        {valueNode}
      </div>
      {track}
    </div>
  )
}
