import { useThree } from '@react-three/fiber'
import { useEffect, useRef, type RefObject } from 'react'
import { type Group, MathUtils, type Object3D, type Ray, Raycaster, Vector2 } from 'three'
import type { DragonFamily, Posture } from './dragonDesign'

type Target = 'head' | 'chest' | 'wing' | 'tail'
export type Landmark = { group: RefObject<Group | null>; activate: () => void }
type Gesture = Target | 'stroke' | 'cheer'
type Reaction = { kind: Gesture; age: number; look: number; held: boolean; strokeX: number; strokeY: number }

function begin(kind: Gesture, look = 0): Reaction {
  return { kind, age: 0, look, held: kind === 'stroke', strokeX: 0, strokeY: 0 }
}

function targetOf(object: Object3D): Target | null {
  for (let node: Object3D | null = object; node; node = node.parent) {
    const name = node.name
    if (name === 'head' || name === 'chest' || name === 'wing' || name === 'tail') return name
  }
  return null
}

export function useDragonTouch(root: RefObject<Group | null>, enabled: boolean, family: DragonFamily,
  posture: Posture, cheer: number, capture: RefObject<AbortController | null>, onGroundTap?: (ray: Ray) => void,
  landmarks?: readonly Landmark[]) {
  const canvas = useThree(state => state.gl.domElement)
  const camera = useThree(state => state.camera)
  const reaction = useRef<Reaction | null>(null)
  const previousCheer = useRef(cheer)
  useEffect(() => {
    if (!enabled) return
    const ray = new Raycaster()
    const pointers = new Set<number>()
    let press: { id: number; x: number; y: number; target: Target | 'ground' | Landmark } | null = null
    let hold: number | undefined
    const release = () => {
      window.clearTimeout(hold)
      press = null
      if (reaction.current?.held) {
        reaction.current.held = false
        reaction.current.age = Math.min(reaction.current.age, 1.04)
      }
    }
    const cancel = () => {
      pointers.clear()
      release()
    }
    const start = (kind: Gesture) => {
      const { x, z } = onGroundTap && root.current ? root.current.worldToLocal(camera.position.clone()) : camera.position
      const look = MathUtils.clamp(Math.atan2(x, z), -0.62, 0.62)
      reaction.current = begin(kind, look)
    }
    const down = (e: PointerEvent) => {
      pointers.add(e.pointerId)
      if (pointers.size !== 1 || !e.isPrimary || e.button !== 0 || !root.current || capture.current) {
        release()
        return
      }
      const rect = canvas.getBoundingClientRect()
      ray.setFromCamera(new Vector2(2 * (e.clientX - rect.left) / rect.width - 1,
        1 - 2 * (e.clientY - rect.top) / rect.height), camera)
      const hit = ray.intersectObject(root.current, true).find(h => h.object.visible)
      // Resolve depth at press time, even if a hovering target moves
      // slightly before the finger lifts. Drags still cancel the tap.
      let nearest = hit?.distance ?? Infinity
      let picked: Landmark | undefined
      for (const landmark of landmarks ?? []) {
        const group = landmark.group.current
        if (!group) continue
        const contact = ray.intersectObject(group, true).find(h => h.object.visible)
        if (contact && contact.distance < nearest) {
          picked = landmark
          nearest = contact.distance
        }
      }
      if (picked) {
        press = { id: e.pointerId, x: e.clientX, y: e.clientY, target: picked }
        return
      }
      // Only a miss can become a ground tap. A paw or other unlabelled
      // dragon mesh still blocks the grass behind it.
      const target = hit ? targetOf(hit.object) : onGroundTap ? 'ground' : null
      if (!target) return
      press = { id: e.pointerId, x: e.clientX, y: e.clientY, target }
      if (target !== 'head' || !hit) return
      const head = root.current.getObjectByName('head')
      if (head && head.worldToLocal(hit.point).y > (family === 'sky' ? 0.82 : 0.18)) {
        hold = window.setTimeout(() => {
          if (press && !capture.current) start('stroke')
        }, 280)
      }
    }
    const move = (e: PointerEvent) => {
      if (!press || press.id !== e.pointerId) return
      // Only a deliberate hold owns the stroke. OrbitControls still receives
      // down/up, ordinary drags, and every move of a two-finger gesture.
      if (reaction.current?.held) {
        reaction.current.strokeX = MathUtils.clamp((e.clientX - press.x) / 55, -1, 1)
        reaction.current.strokeY = MathUtils.clamp((e.clientY - press.y) / 40, -1, 1)
        e.stopImmediatePropagation()
        return
      }
      if (Math.hypot(e.clientX - press.x, e.clientY - press.y) > 8) release()
    }
    const up = (e: PointerEvent) => {
      pointers.delete(e.pointerId)
      if (!press || press.id !== e.pointerId) return
      if (e.type === 'pointerup' && !reaction.current?.held && !capture.current &&
        Math.hypot(e.clientX - press.x, e.clientY - press.y) <= 8) {
        if (press.target === 'ground') onGroundTap?.(ray.ray)
        else if (typeof press.target !== 'string') press.target.activate()
        else start(press.target)
      }
      release()
    }
    canvas.addEventListener('pointerdown', down, true)
    canvas.addEventListener('pointermove', move, true)
    window.addEventListener('pointerup', up, true)
    window.addEventListener('pointercancel', up, true)
    window.addEventListener('blur', cancel)
    return () => {
      cancel()
      reaction.current = null
      canvas.removeEventListener('pointerdown', down, true)
      canvas.removeEventListener('pointermove', move, true)
      window.removeEventListener('pointerup', up, true)
      window.removeEventListener('pointercancel', up, true)
      window.removeEventListener('blur', cancel)
    }
  }, [canvas, camera, enabled, root, family, posture, capture, onGroundTap, landmarks])
  useEffect(() => {
    if (enabled && cheer !== previousCheer.current) {
      reaction.current = begin('cheer')
    }
    previousCheer.current = cheer
  }, [enabled, cheer])
  return reaction
}

export const resting = {
  roll: 0, pitch: 0, yaw: 0, bounce: 0, wiggle: 0, flap: 0, wag: 0, squint: 0, happy: 0,
  curious: 0, pet: 0, cheer: 0,
}

// Keep the timing independent of frame rate. A second touch can interrupt
// the first one without snapping the head or wings back to neutral.
export function updateReaction(m: typeof resting, action: Reaction | null, family: DragonFamily, dt: number) {
  const sky = family === 'sky'
  const next = { ...resting }
  if (action) {
    const { kind, look, held } = action
    action.age += dt * (sky ? 1 : 0.79)
    const t = action.age
    const duration = kind === 'cheer' ? 2 : kind === 'wing' ? 1.16 : 1.65
    const p = Math.min(1, t / duration)
    const fade = MathUtils.smoothstep(p, 0, 0.16) * (held ? 1 : 1 - MathUtils.smoothstep(p, 0.63, 1))
    const wave = Math.sin(t * 7.6) * fade
    switch (kind) {
      case 'head':
        next.curious = (look < 0 ? -1 : 1) * fade
        next.happy = 0.32 * fade
        next.yaw = (look + (sky ? 0.12 : 0)) * fade
        next.roll = (look < 0 ? -1 : 1) * (sky ? 0.21 : 0.16) * fade
        next.pitch = -0.07 * fade
        next.squint = 1 - MathUtils.smoothstep(t, 0.05, 0.21)
        break
      case 'stroke':
        next.pet = fade
        next.happy = 0.26 * fade
        next.squint = Math.min(1, 1.4 * fade)
        next.roll = 0.09 * wave - 0.09 * action.strokeX * fade
        next.pitch = (-0.1 + 0.065 * action.strokeY) * fade
        next.yaw = 0.12 * wave + 0.15 * action.strokeX * fade
        next.bounce = 0.03 * fade
        break
      case 'chest':
        next.wiggle = 0.065 * wave
        next.roll = -0.09 * wave
        next.happy = fade
        next.squint = 0.55 * fade
        break
      case 'wing':
        next.flap = Math.sin(2 * Math.PI * p) ** 2
        next.happy = fade * 0.8
        break
      case 'tail':
        next.yaw = (sky ? 0.82 : 0.67) * fade
        next.pitch = 0.11 * fade
        next.wag = wave
        break
      case 'cheer':
        next.cheer = fade
        next.happy = fade
        next.flap = Math.sin(3 * Math.PI * p) ** 2
        next.bounce = 0.064 * next.flap
        next.pitch = -0.12 * fade
        next.wag = wave
        break
    }
  }
  const speed = sky ? 22 : 17
  for (const key of Object.keys(resting) as (keyof typeof resting)[]) {
    m[key] = MathUtils.damp(m[key], next[key], key === 'squint' ? 42 : speed, dt)
  }
}
