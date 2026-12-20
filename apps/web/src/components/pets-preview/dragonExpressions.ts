import { MathUtils, type Vector3 } from 'three'
import type { DragonFamily } from './dragonDesign'
import type { resting } from './useDragonTouch'

export const expressions = {
  idle: '自然待机', gentle: '温柔微笑', happy: '开心活泼', playful: '俏皮撒娇',
}
export type Expression = keyof typeof expressions

// Tilt is measured from level, including the sky dragon's original 6° tilt.
const poses = {
  idle:    { focus: 0.1, cheek: 0,    lids: 0,    corners: -0.75, skew: 0,    open: 0,    tilt: 1 },
  gentle:  { focus: 1,   cheek: 0.59, lids: 0.44, corners: -0.18, skew: 0.19, open: 0,    tilt: 5 },
  happy:   { focus: 0.7, cheek: 1,    lids: 1,    corners: 0.57,  skew: 0.12, open: 0.43, tilt: 1 },
  playful: { focus: 0.8, cheek: 0.57, lids: 0.48, corners: -0.22, skew: 1,    open: 0,    tilt: -10 },
}

export const stillFace = {
  gazeX: 0, gazeY: 0, focus: 0, cheek: 0, lids: 0, corners: 0, skew: 0, open: 0,
  tilt: 0, ear: 0, droop: 0, lean: 0, paw: 0, flutter: 0,
}

// Use the studio clock for every channel. Lead with the eyes, then let
// the smile, ears and body settle at different rates, even after a tap.
export function updateExpression(m: typeof stillFace & typeof resting, expression: Expression,
  family: DragonFamily, camera: Vector3, elapsed: number, dt: number, walking = false) {
  const pose = poses[expression]
  const sky = family === 'sky'
  const happy = expression === 'happy' ? 1 : 0
  const playful = expression === 'playful' ? 1 : 0
  const joy = Math.max(happy, m.happy)
  const step = dt * (sky ? 1 : 0.83)
  const damp = (from: number, to: number, speed: number) => MathUtils.damp(from, to, speed, step)
  const view = Math.atan2(camera.x, camera.z) + (sky ? 0.142 : 0) - m.yaw
  m.focus = damp(m.focus, pose.focus, 18)
  m.gazeX = damp(m.gazeX, MathUtils.clamp(view * 0.28, -0.135, 0.135) * m.focus, 18)
  m.gazeY = damp(m.gazeY, 0.13 * playful + 0.016 * m.focus, 17)
  m.cheek = damp(m.cheek, Math.max(pose.cheek, m.happy), 13)
  m.lids = damp(m.lids, Math.max(pose.lids, m.happy * 0.95), 11)
  m.corners = damp(m.corners, MathUtils.lerp(pose.corners, 0.35, m.happy), 9)
  m.skew = damp(m.skew, pose.skew * (1 - 0.85 * m.happy), 9)
  m.open = damp(m.open, pose.open, 8)
  m.tilt = damp(m.tilt, MathUtils.degToRad(pose.tilt) - (sky ? 0.105 : 0), 7)
  m.ear = damp(m.ear, joy * 0.19, 7)
  m.droop = damp(m.droop, playful * (1 - m.happy), 6)
  m.lean = damp(m.lean, Math.max(happy, m.cheer), 5.5)
  // Keep the playful face while the forepaw takes its share of the weight.
  m.paw = damp(m.paw, walking ? 0 : playful * (1 - m.cheer), walking ? 12 : 5)
  // Two small flaps on entry, then a soft flick every few breaths.
  const beat = (elapsed * (sky ? 1 : 0.82)) % 5.2
  const flap = beat < 1.4 ? Math.sin(2 * Math.PI * beat / 1.4) ** 2 : 0
  m.flutter = damp(m.flutter, happy * 0.61 * flap, 18)
}
