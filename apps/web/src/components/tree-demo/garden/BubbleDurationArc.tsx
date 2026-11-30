import { memo, useId } from 'react'
import type { Bud } from './model'

export const BUBBLE_COLORS: Record<Bud['priority'], { arc: string; reflection: string }> = {
  P0: { arc: '#EF4444', reflection: '#FEE2E2' },
  P1: { arc: '#F97316', reflection: '#FFEDD5' },
  P2: { arc: '#2563EB', reflection: '#DBEAFE' },
  P3: { arc: '#10B981', reflection: '#D1FAE5' },
  P4: { arc: '#8B5CF6', reflection: '#EDE9FE' },
}

export const minutesPerCircle = 180
export const minutesPerSegment = 10
const segmentCount = minutesPerCircle / minutesPerSegment
const degreesPerSegment = 360 / segmentCount
const segmentGap = 1.5
const segmentDegrees = degreesPerSegment - segmentGap
const arcRadius = 41
const arcWidth = 3
// Each round cap extends half a stroke beyond the SVG dash.
const capDegrees = Math.asin(arcWidth / (2 * arcRadius)) * 180 / Math.PI
const trackDegrees = segmentDegrees - 2 * capDegrees
const elapsedOpacity = 0.32

export const BubbleDurationArc = memo(function BubbleDurationArc({ minutes, elapsedMs, color }: {
  minutes: number
  elapsedMs: number
  color: string
}) {
  const maskId = useId()
  const progress = minutes > 0 ? Math.min(1, Math.max(0, elapsedMs / (minutes * 60000))) : 0
  const elapsedDegrees = progress * Math.min(minutes, minutesPerCircle) / minutesPerCircle * 360
  const partial = progress > 0 && progress < 1
  return (
    <svg aria-hidden="true" className="pointer-events-none absolute inset-0 z-1 size-full" viewBox="0 0 96 96" fill="none">
      {partial && <defs>
        <mask id={maskId} maskUnits="userSpaceOnUse" x="0" y="0" width="96" height="96">
          <rect width="96" height="96" fill="white" />
          <circle cx="48" cy="48" r={arcRadius} pathLength="360" stroke="black" strokeOpacity={1 - elapsedOpacity}
            strokeWidth={arcWidth + 2} strokeDasharray={`${elapsedDegrees} 360`} transform="rotate(-90 48 48)" />
        </mask>
      </defs>}
      <circle cx="48" cy="48" r={arcRadius} pathLength="360" stroke="white" strokeOpacity="0.18"
        strokeWidth={arcWidth} strokeLinecap="round" transform={`rotate(${-90 + capDegrees} 48 48)`}
        strokeDasharray={`${trackDegrees} ${degreesPerSegment - trackDegrees}`} />
      <g stroke={color} strokeWidth={arcWidth} strokeLinecap="round" opacity={progress === 1 ? elapsedOpacity : 1}
        mask={partial ? `url(#${maskId})` : undefined}>
        {Array.from({ length: segmentCount }, (_, index) => {
          const fraction = Math.min(1, minutes / minutesPerSegment - index)
          if (fraction <= 0) return null
          const startAngle = -90 + index * degreesPerSegment + capDegrees
          const filledDegrees = Math.max(0, fraction * segmentDegrees - 2 * capDegrees)
          return <circle key={index} cx="48" cy="48" r={arcRadius} pathLength="360"
            transform={`rotate(${startAngle} 48 48)`} strokeDasharray={`${filledDegrees} ${360 - filledDegrees}`} />
        })}
      </g>
    </svg>
  )
})
