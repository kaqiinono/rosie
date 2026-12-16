'use client'

import { useEffect, useId, useRef } from 'react'

// Start the brush one radius before the median so even a short dot unfolds
// in the direction of writing. The stroke outline clips the moving brush.
function brushPath(median: number[][]) {
  const [x, y] = median[0]
  const [a, b] = median.find(([u, v]) => u !== x || v !== y) ?? [x + 1, y]
  const factor = 100 / Math.hypot(a - x, b - y)
  return `M${x - (a - x) * factor} ${y - (b - y) * factor} L${median.map(p => p.join(' ')).join(' ')}`
}

export default function MovingStroke({ path, median, paused, slow, drawWithinMs, onEnd }: {
  path: string
  median: number[][]
  paused: boolean
  slow: boolean
  drawWithinMs?: number
  onEnd: () => void
}) {
  const clip = useId()
  const brush = useRef<SVGPathElement>(null)
  const tip = useRef<SVGCircleElement>(null)
  const elapsed = useRef(0)

  useEffect(() => {
    const line = brush.current
    const dot = tip.current
    if (!line || !dot || paused) return
    const length = line.getTotalLength()
    const duration = Math.min(1600, Math.max(460, (length - 100) * 1.4))
    const speed = Math.max(slow ? 0.5 : 1, drawWithinMs ? (duration + 130) / drawWithinMs : 0)
    let last = performance.now()
    let frame: number
    const draw = (now: number) => {
      elapsed.current += Math.min(80, Math.max(0, now - last)) * speed
      last = now
      const progress = Math.min(1, Math.max(0, (elapsed.current - 130) / duration))
      line.setAttribute('stroke-dashoffset', String(1 - progress))
      const point = line.getPointAtLength(100 + (length - 100) * progress)
      dot.setAttribute('cx', String(point.x))
      dot.setAttribute('cy', String(point.y))
      if (elapsed.current >= duration + 360) onEnd()
      else frame = requestAnimationFrame(draw)
    }
    frame = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(frame)
  }, [paused, slow, drawWithinMs, onEnd])

  return <>
    <defs><clipPath id={clip}><path d={path} /></clipPath></defs>
    <path ref={brush} d={brushPath(median)} clipPath={`url(#${clip})`}
      stroke="currentColor" className="text-orange-600" strokeWidth="200" fill="none"
      strokeLinecap="round" strokeLinejoin="round" pathLength="1" strokeDasharray="1 2" strokeDashoffset="1" />
    <circle ref={tip} cx={median[0][0]} cy={median[0][1]} r="19"
      fill="currentColor" className="text-emerald-600" stroke="white" strokeWidth="6" />
  </>
}
