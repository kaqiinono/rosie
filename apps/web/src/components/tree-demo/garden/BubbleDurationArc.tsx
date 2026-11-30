import { memo } from 'react'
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

export const BubbleDurationArc = memo(function BubbleDurationArc({ minutes, color }: { minutes: number; color: string }) {
  return (
    <svg aria-hidden="true" className="pointer-events-none absolute inset-0 z-1 size-full" viewBox="0 0 96 96" fill="none">
      {Array.from({ length: segmentCount }, (_, index) => {
        const startAngle = -90 + index * degreesPerSegment + capDegrees
        const fraction = Math.min(1, Math.max(0, minutes / minutesPerSegment - index))
        const filledDegrees = Math.max(0, fraction * segmentDegrees - 2 * capDegrees)
        return (
          <g key={index} transform={`rotate(${startAngle} 48 48)`} strokeWidth={arcWidth} strokeLinecap="round">
            <circle cx="48" cy="48" r={arcRadius} pathLength="360" stroke="white" strokeOpacity="0.18"
              strokeDasharray={`${trackDegrees} ${360 - trackDegrees}`} />
            {fraction > 0 && <circle cx="48" cy="48" r={arcRadius} pathLength="360" stroke={color}
              strokeDasharray={`${filledDegrees} ${360 - filledDegrees}`} />}
          </g>
        )
      })}
    </svg>
  )
})
