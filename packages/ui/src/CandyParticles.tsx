'use client'

import { createContext, useCallback, useEffect, useRef, useState, type ReactNode } from 'react'

interface Particle {
  x: number
  y: number
  vx: number
  vy: number
  ay: number
  color: string
  shape: 'circle' | 'rect' | 'pill'
  size: number
  rot: number
  rotV: number
  life: number
  decay: number
}

const PARTICLE_COLORS = [
  '#f7679a',
  '#f5a623',
  '#7ed321',
  '#4a90e2',
  '#bd10e0',
  '#ffd93d',
  '#ff6b6b',
  '#6bcb77',
]

type ParticleSourceRect = Pick<DOMRect, 'left' | 'top' | 'width' | 'height'>

function spawnParticles(rect: ParticleSourceRect, particles: Particle[]) {
  const { left: rx, top: ry, width: rw, height: rh } = rect
  for (let i = 0; i < 28; i++) {
    const side = Math.floor(Math.random() * 4)
    let sx: number, sy: number, vx: number, vy: number
    if (side === 0) {
      sx = rx + Math.random() * rw
      sy = ry
      vx = (Math.random() - 0.5) * 80
      vy = -(35 + Math.random() * 90)
    } else if (side === 1) {
      sx = rx + Math.random() * rw
      sy = ry + rh
      vx = (Math.random() - 0.5) * 80
      vy = 35 + Math.random() * 90
    } else if (side === 2) {
      sx = rx
      sy = ry + Math.random() * rh
      vx = -(35 + Math.random() * 75)
      vy = (Math.random() - 0.5) * 80
    } else {
      sx = rx + rw
      sy = ry + Math.random() * rh
      vx = 35 + Math.random() * 75
      vy = (Math.random() - 0.5) * 80
    }
    particles.push({
      x: sx,
      y: sy,
      vx,
      vy,
      ay: 95,
      color: PARTICLE_COLORS[Math.floor(Math.random() * PARTICLE_COLORS.length)],
      shape: (['circle', 'rect', 'pill'] as const)[Math.floor(Math.random() * 3)],
      size: 3 + Math.random() * 4,
      rot: Math.random() * 360,
      rotV: (Math.random() - 0.5) * 420,
      life: 1,
      decay: 1.1 + Math.random() * 0.65,
    })
  }
}

function advanceAndDrawParticles(
  ctx: CanvasRenderingContext2D,
  particles: Particle[],
  dt: number,
) {
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i]
    p.vy += p.ay * dt
    p.x += p.vx * dt
    p.y += p.vy * dt
    p.rot += p.rotV * dt
    p.life -= p.decay * dt
    if (p.life <= 0) {
      particles.splice(i, 1)
      continue
    }

    ctx.save()
    ctx.globalAlpha = Math.max(0, p.life)
    ctx.translate(p.x, p.y)
    ctx.rotate((p.rot * Math.PI) / 180)
    ctx.fillStyle = p.color
    const s = p.size
    if (p.shape === 'circle') {
      ctx.beginPath()
      ctx.arc(0, 0, s / 2, 0, Math.PI * 2)
      ctx.fill()
    } else if (p.shape === 'rect') {
      ctx.fillRect(-s / 2, -s * 0.4, s, s * 0.8)
    } else {
      ctx.beginPath()
      // roundRect 兼容写法
      const rx2 = s * 0.3,
        w = s * 1.4,
        h = s * 0.6,
        x = -s * 0.7,
        y = -s * 0.3
      ctx.moveTo(x + rx2, y)
      ctx.lineTo(x + w - rx2, y)
      ctx.arcTo(x + w, y, x + w, y + h, rx2)
      ctx.lineTo(x + w, y + h - rx2)
      ctx.arcTo(x + w, y + h, x + w - rx2, y + h, rx2)
      ctx.lineTo(x + rx2, y + h)
      ctx.arcTo(x, y + h, x, y + h - rx2, rx2)
      ctx.lineTo(x, y + rx2)
      ctx.arcTo(x, y, x + rx2, y, rx2)
      ctx.closePath()
      ctx.fill()
    }
    ctx.restore()
  }
}

const MARGIN = 180
type Burst = { id: number; rect: DOMRect }

export const CandyParticles = createContext<(rect: DOMRect, local: boolean) => void>(() => {})

function animate(canvas: HTMLCanvasElement, particles: Particle[], done: () => void) {
  const ctx = canvas.getContext('2d')
  let previous: number | undefined
  function draw(ts: number) {
    if (!ctx) return done()
    const dt = Math.min((ts - (previous ?? ts)) / 1000, 0.05)
    previous = ts
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    advanceAndDrawParticles(ctx, particles, dt)
    if (particles.length) frame = requestAnimationFrame(draw)
    else done()
  }
  let frame = requestAnimationFrame(draw)
  return () => cancelAnimationFrame(frame)
}

function LocalBurst({ burst: { id, rect }, finish }: { burst: Burst; finish: (id: number) => void }) {
  const ref = useRef<HTMLCanvasElement>(null)
  // Strict size containment needs an explicit display size as well as a drawing buffer.
  const width = Math.ceil(rect.width + MARGIN * 2)
  const height = Math.ceil(rect.height + MARGIN * 2)
  useEffect(() => {
    if (!ref.current) return
    const particles: Particle[] = []
    spawnParticles({ left: MARGIN, top: MARGIN, width: rect.width, height: rect.height }, particles)
    return animate(ref.current, particles, () => finish(id))
  }, [id, rect, finish])
  return (
    <canvas ref={ref} aria-hidden data-candy-particle-canvas="local"
      width={width} height={height}
      style={{ position: 'fixed', width, height, pointerEvents: 'none', zIndex: 9999, contain: 'strict',
        left: Math.floor(rect.left - MARGIN), top: Math.floor(rect.top - MARGIN) }} />
  )
}

// Keep effects alive across navigation, even if the pressed button unmounts.
export function CandyParticleProvider({ children }: { children: ReactNode }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const particles = useRef<Particle[]>([])
  const [globalActive, setGlobalActive] = useState(false)
  const nextId = useRef(0)
  const [localBursts, setLocalBursts] = useState<Burst[]>([])
  const finish = useCallback((id: number) => {
    setLocalBursts(current => current.filter(burst => burst.id !== id))
  }, [])

  const burst = useCallback((rect: DOMRect, local: boolean) => {
    if (local) {
      const id = nextId.current++
      setLocalBursts(current => [...current, { id, rect }])
      return
    }
    spawnParticles(rect, particles.current)
    setGlobalActive(true)
  }, [])

  useEffect(() => {
    const surface = canvas.current
    if (!globalActive || !surface) return
    const pool = particles.current
    const resize = () => {
      surface.width = window.innerWidth
      surface.height = window.innerHeight
    }
    resize()
    window.addEventListener('resize', resize)
    const cancel = animate(surface, pool, () => {
      pool.length = 0
      setGlobalActive(false)
    })
    return () => {
      cancel()
      window.removeEventListener('resize', resize)
    }
  }, [globalActive])

  return (
    <CandyParticles.Provider value={burst}>
      {children}
      {globalActive && <canvas ref={canvas} aria-hidden data-candy-particle-canvas="global"
        style={{ position: 'fixed', inset: 0, width: '100%', height: '100%', pointerEvents: 'none', zIndex: 9999 }} />}
      {localBursts.map(item => <LocalBurst key={item.id} burst={item} finish={finish} />)}
    </CandyParticles.Provider>
  )
}
