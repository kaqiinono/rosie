'use client'

import { useEffect, useId, useRef, useState, type RefObject } from 'react'
import type { PetId, Stage } from './growth'
import { asset } from './media'
import { headRegion, type Outfit } from './Outfit'
import { SpiritSprite } from './SpiritSprite'

export type HeadMotion = {
  follow: (x: number, y: number) => void
  release: () => void
}

// 0.5 is neutral for feDisplacementMap. Red moves the face, green gives the
// forehead more travel than the chin, blue tilts the ears in opposite directions.
const range = 32
function displacement(dx: number, dy: number) {
  const x = dx / range, y = dy / range
  return `
    ${-.55 * x} ${-.75 * x} 0 0 .5
    ${.35 * x - y} 0 ${-.7 * x} 0 .5
    0 0 0 0 0
    0 0 0 0 1`
}

export function TouchPortrait({ id, stage, outfit, motionRef }: {
  id: PetId; stage: Stage; outfit?: Outfit; motionRef: RefObject<HeadMotion | null>
}) {
  const [failed, setFailed] = useState(false)
  const filterId = useId()
  const portrait = useRef<SVGImageElement>(null)
  const matrix = useRef<SVGFEColorMatrixElement>(null)
  const { x, y, width, height, softness } = headRegion(id, stage)

  useEffect(() => {
    const image = portrait.current, map = matrix.current
    if (!image || !map || failed) return
    let frame = 0, last = 0, holdUntil = 0
    let dx = 0, dy = 0, targetX = 0, targetY = 0
    let touching = false

    const animate = (now: number) => {
      frame = 0
      const active = touching || now < holdUntil
      const step = 1 - Math.exp(-Math.max(0, now - last) / (active ? 65 : 125))
      last = now
      const tx = active ? targetX : 0, ty = active ? targetY : 0
      dx += (tx - dx) * step
      dy += (ty - dy) * step
      const settled = Math.hypot(tx - dx, ty - dy) < .08
      if (settled && !active) {
        dx = dy = 0
        image.removeAttribute('filter')
        return
      }
      map.setAttribute('values', displacement(dx, dy))
      if (!settled || !touching) frame = requestAnimationFrame(animate)
    }

    const resume = () => {
      if (frame) return
      image.setAttribute('filter', 'url(#' + filterId + ')')
      last = performance.now()
      frame = requestAnimationFrame(animate)
    }

    motionRef.current = {
      follow(horizontal, vertical) {
        // Let even a very quick tap reach the pose before easing back.
        if (!touching) holdUntil = performance.now() + 185
        touching = true
        targetX = horizontal * 8
        targetY = -5 + vertical * 3
        resume()
      },
      release() {
        if (!touching) return
        touching = false
        resume()
      },
    }
    return () => {
      cancelAnimationFrame(frame)
      motionRef.current = null
      image.removeAttribute('filter')
    }
  }, [failed, filterId, motionRef])

  return (
    <SpiritSprite id={id} stage={stage} outfit={outfit} size={300} paused portrait={failed ? undefined : (
      <svg aria-hidden="true" className="absolute inset-0 size-full overflow-visible" viewBox="0 0 300 300">
        <defs>
          <filter id={filterId} filterUnits="userSpaceOnUse" x="-16" y="-16" width="332" height="332"
            colorInterpolationFilters="sRGB">
            <feFlood floodColor="black" result="rest" />
            <feFlood x={x} y={y} width={width} height={height} floodColor="red" />
            <feBlend in2="rest" mode="lighten" result="face" />
            <feFlood x={x} y={y} width={width} height={height * .67} floodColor="lime" />
            <feBlend in2="face" mode="lighten" result="brow" />
            <feFlood x={x + width / 2} y={y} width={width / 2} height={height} floodColor="blue" />
            <feBlend in2="brow" mode="lighten" />
            <feGaussianBlur stdDeviation={softness} />
            <feColorMatrix ref={matrix} values={displacement(0, 0)} result="pose" />
            <feDisplacementMap in="SourceGraphic" in2="pose" scale={range} xChannelSelector="R" yChannelSelector="G" />
          </filter>
        </defs>
        <image ref={portrait} href={asset(id, stage).art} width="300" height="300"
          preserveAspectRatio="xMidYMax meet" onError={() => setFailed(true)} />
      </svg>
    )} />
  )
}
