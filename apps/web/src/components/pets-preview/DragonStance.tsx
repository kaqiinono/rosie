import { useFrame } from '@react-three/fiber'
import { createContext, useContext, useLayoutEffect, useRef, type ReactNode, type RefObject } from 'react'
import { type Group, MathUtils } from 'three'
import { footprints, type DragonFamily } from './dragonDesign'
import type { Point } from './dragonGeometry'
import { applyWalk } from './dragonWalk'

// The plate shader uses this order for its four contact points.
export const pawIds = ['frontLeft', 'frontRight', 'hindLeft', 'hindRight'] as const
export type PawId = typeof pawIds[number]

// Each pair leaves and lands diagonally, with the forepaw just ahead.
// The same timeline runs backwards, including halfway through a step.
const steps = [
  ['frontRight', 0.045, 0.405, 0.092],
  ['hindLeft', 0.125, 0.47, 0.069],
  ['frontLeft', 0.51, 0.785, 0.047],
  ['hindRight', 0.565, 0.935, 0.082],
] as const
type Foot = { x: number; y: number; z: number; pitch: number }
const foot = (): Foot => ({ x: 0, y: 0, z: 0, pitch: 0 })

export type StanceFrame = {
  family: DragonFamily
  progress: number
  walk: number
  phase: number
  body: number
  head: number
  wings: number
  tail: number
  dip: number
  shift: number
  gesture: number
  feet: Record<PawId, Foot>
}

export const Stance = createContext<RefObject<StanceFrame> | null>(null)
export const useStance = () => useContext(Stance)

const { smoothstep, lerp } = MathUtils
const pulse = (t: number) => 16 * t * t * (1 - t) * (1 - t)

function sample(frame: StanceFrame, family: DragonFamily, t: number) {
  const { stand, ready } = footprints[family]
  frame.family = family
  frame.progress = t
  frame.body = smoothstep(t, 0.065, 0.92)
  frame.head = smoothstep(t, 0, 0.845)
  frame.wings = smoothstep(t, 0.08, 0.88)
  frame.tail = smoothstep(t, 0.15, 1)
  const first = pulse(smoothstep(t, 0, 0.5))
  const second = pulse(smoothstep(t, 0.46, 1))
  frame.dip = -0.035 * first - 0.029 * second
  frame.shift = 0.024 * (first - second)
  // Set a raised greeting paw down to support the first step.
  frame.gesture = 1 - smoothstep(t, 0, 0.12) + smoothstep(t, 0.88, 1)
  for (const [id, start, end, clearance] of steps) {
    const paw = frame.feet[id]
    const front = id === 'frontLeft' || id === 'frontRight'
    const side = id === 'frontLeft' || id === 'hindLeft' ? 1 : -1
    const lift = smoothstep(t, start, end)
    const advance = smoothstep(lift, 0.06, 0.94)
    const stagger = side * ready.stagger
    paw.x = side * (front ? lerp(stand.frontX, ready.frontX, advance) : lerp(stand.rearX, ready.rearX, advance))
    paw.y = clearance * pulse(lift)
    paw.pitch = 0
    paw.z = front ? lerp(stand.frontZ, ready.frontZ - stagger, advance)
      : lerp(stand.rearZ, ready.rearZ + 0.45 * stagger, advance)
  }
}

// No state updates or extra render loop. The pose is sampled before the
// expression clock (-1), the bones (0) and the studio render pass (1).
export function useStanceTimeline(family: DragonFamily, target: 'stand' | 'ready' | null,
  walking: boolean, capture: RefObject<AbortController | null>, travel?: (frame: StanceFrame, dt: number) => void) {
  const frame = useRef<StanceFrame>({
    family, progress: 0, walk: 0, phase: 0, body: 0, head: 0, wings: 0, tail: 0, dip: 0, shift: 0, gesture: 1,
    feet: { frontRight: foot(), frontLeft: foot(), hindRight: foot(), hindLeft: foot() },
  })
  const active = useRef(false)
  const speed = useRef(0)
  const drive = useRef(0)
  const goal = target === 'ready' ? 1 : 0
  useLayoutEffect(() => {
    if (target && (!active.current || frame.current.family !== family)) {
      if (!active.current || !walking) {
        drive.current = 0
        frame.current.walk = frame.current.phase = 0
      }
      sample(frame.current, family, goal)
      speed.current = 0
    }
    active.current = target !== null
  }, [target, family, goal, walking])
  useFrame((_, delta) => {
    const t = frame.current.progress
    if (!target || capture.current) return
    const dt = Math.min(delta, 0.067)
    if (travel) {
      sample(frame.current, family, 0)
      travel(frame.current, dt)
      return
    }
    // Finish the stance change before stepping out. When stopping, put
    // the paws down before accepting the next crouch on the same clock.
    if (drive.current > 0 || (walking && t === 0)) {
      drive.current = MathUtils.clamp(drive.current + (walking ? dt / 0.38 : -dt / 0.32), 0, 1)
      sample(frame.current, family, 0)
      applyWalk(frame.current, drive.current, dt)
      return
    }
    if (t === goal) return
    // On a second tap brake briefly before reversing, without restarting
    // the step or snapping the lifted paw to either endpoint.
    const direction = goal ? 1 : -1
    const v = t === 0 || t === 1 ? direction : speed.current
    speed.current = v + MathUtils.clamp(direction - v, -24 * dt, 24 * dt)
    const next = MathUtils.clamp(t + (v + speed.current) * 0.5 * dt / 0.9, 0, 1)
    sample(frame.current, family, next)
  }, -2)
  return target ? frame : null
}

// Drive the attachment points in plate space. Breathing, flapping and
// expressions stay on the inner groups so they never overwrite the stride.
export function StanceMount({ part, position, target, rotation, turn, side = 1, scale, children }: {
  part: 'head' | 'collar' | 'wing' | 'tail' | 'ornament'
  position: Point; target?: Point; rotation?: Point; turn?: Point; side?: number
  scale?: number | Point; children: ReactNode
}) {
  const stance = useStance()
  const ref = useRef<Group>(null)
  useFrame(() => {
    if (!stance || !target) return
    const group = ref.current!
    const f = stance.current
    const t = part === 'head' ? f.head : part === 'collar' ? f.body : part === 'wing' ? f.wings : f.tail
    const local = part === 'ornament'
    group.position.set(
      lerp(position[0], target[0], t) + (local ? 0 : f.shift * side),
      lerp(position[1], target[1], t) + (local ? 0 : f.dip),
      lerp(position[2], target[2], t),
    )
    // The eyes stay relatively steady while the chest bobs under the head.
    const beat = 2 * Math.PI * f.phase
    if (part === 'head') {
      group.position.y += f.walk * (0.012 + 0.006 * Math.cos(2 * beat + 2.55))
      group.rotation.x = 0.055 * pulse(f.head) + f.walk * 0.024 * Math.sin(2 * beat - 0.6)
      group.rotation.z = f.walk * 0.022 * Math.sin(beat)
    }
    if (part === 'wing') {
      group.rotation.z = (rotation?.[2] ?? 0) + Math.PI / 12 * t + 0.092 * pulse(t)
        + f.walk * (0.075 + 0.036 * Math.sin(2 * beat - 0.85) + side * 0.023 * Math.cos(beat))
    }
    if (rotation && turn) group.rotation.set(
      lerp(rotation[0], turn[0], t), lerp(rotation[1], turn[1], t), lerp(rotation[2], turn[2], t),
    )
  })
  return (
    <group ref={ref} position={position} rotation={rotation} scale={scale}
      name={part === 'head' || part === 'tail' ? part : undefined}>
      {children}
    </group>
  )
}
