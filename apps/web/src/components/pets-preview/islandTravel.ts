import { MathUtils, Plane, Vector3, type Ray } from 'three'
import type { StanceFrame } from './DragonStance'
import { applyWalk, islandWalkSpeed } from './dragonWalk'

export const dragonScale = 0.72
const grassRadius = 4.6
// Leave space for the head, hind paws and tail when turning at the edge.
const walkRadius = 3.02
export const lodgeZ = -3.73
const doorstep = new Vector3(-0.8, 0, lodgeZ + 2.13)
const welcomeYaw = Math.PI / 6
const braking = 4.5
const fullSpeed = islandWalkSpeed * dragonScale
const grass = new Plane(new Vector3(0, 1, 0), 0)

export function newJourney() {
  return {
    position: new Vector3(), goal: new Vector3(), yaw: -0.36, drive: 0,
    moving: false, lodge: false, firefly: null as number | null, elapsed: 0, arrival: 1,
  }
}
export type Journey = ReturnType<typeof newJourney>

export function headTo(journey: Journey, point: Vector3) {
  journey.firefly = null
  journey.lodge = false
  journey.goal.copy(point).setY(0).clampLength(0, walkRadius)
  // Keep the back row clear of heads and wings, including on a U-turn.
  journey.goal.z = Math.max(doorstep.z, journey.goal.z)
  journey.moving = journey.position.distanceTo(journey.goal) > 0.035
  journey.elapsed = 0
  journey.arrival = 1
}

// Leave space for the muzzle. Both endpoints are inside the walkable area,
// so the dragon can approach from either side without crossing the insect.
export function approachFirefly(journey: Journey, spot: Vector3, index: number) {
  const distance = journey.position.distanceTo(spot)
  const stop = distance > 1.18 ? journey.position.clone().lerp(spot, 1 - 1.18 / distance) : journey.position
  headTo(journey, stop)
  journey.firefly = index
  if (!journey.moving) journey.arrival = 0
}

export function visitLodge(journey: Journey) {
  headTo(journey, doorstep)
  journey.lodge = true
}

export function stopJourney(journey: Journey) {
  journey.firefly = null
  journey.moving = false
  journey.lodge = false
  journey.arrival = 1
}

export function tapGrass(journey: Journey, ray: Ray) {
  const point = ray.intersectPlane(grass, new Vector3())
  if (!point || point.lengthSq() > grassRadius ** 2) return false
  headTo(journey, point)
  return true
}

// Keep steering and gait on a single clock. Turning on the spot consumes
// steps too, but forward motion only starts when the nose faces the goal.
export function advanceJourney(journey: Journey, frame: StanceFrame, dt: number) {
  const { position, goal } = journey
  journey.elapsed += dt
  journey.arrival = Math.min(1, journey.arrival + dt)
  const dx = goal.x - position.x, dz = goal.z - position.z
  const distance = Math.hypot(dx, dz)
  // Once at the door, take a few small turning steps to face the visitor.
  const greeting = journey.lodge && !journey.moving
  const difference = (greeting ? welcomeYaw : Math.atan2(dx, dz)) - journey.yaw
  const turn = Math.atan2(Math.sin(difference), Math.cos(difference))
  const rate = greeting ? 3.6 : 4.6
  const step = journey.moving || greeting ? MathUtils.clamp(turn, -rate * dt, rate * dt) : 0
  journey.yaw += step
  const remaining = Math.abs(turn - step)
  const facing = 1 - MathUtils.smoothstep(remaining, 0.025, 0.55)
  // Integrate the same smoothstep used by the feet to start gathering
  // the paws before the last stride would carry the dragon past the star.
  const d = journey.drive
  const runOut = fullSpeed / braking * d ** 3 * (1 - 0.5 * d)
  const halfStep = fullSpeed * dt * 0.5 * MathUtils.smoothstep(d, 0, 1)
  const approach = distance <= runOut + halfStep ? 0 : Math.min(1, 0.33 + distance * 4)
  const effort = greeting ? 0.49 * MathUtils.smoothstep(remaining, 0, 0.54)
    : journey.moving ? MathUtils.lerp(0.7, approach, facing) : 0
  journey.drive += MathUtils.clamp(effort - d, -braking * dt, 3.8 * dt)
  const stride = applyWalk(frame, journey.drive, dt, true) * dragonScale
  if (!journey.moving) return false
  const travel = Math.min(distance, stride * facing)
  if (distance - travel < 0.012 && remaining < 0.05) {
    position.copy(goal)
    journey.moving = false
    journey.arrival = 0
    return true
  }
  position.x += Math.sin(journey.yaw) * travel
  position.z += Math.cos(journey.yaw) * travel
  position.clampLength(0, walkRadius)
  position.z = Math.max(doorstep.z, position.z)
  return false
}
