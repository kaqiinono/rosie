import { OrbitControls } from '@react-three/drei'
import { useFrame, useThree } from '@react-three/fiber'
import { useLayoutEffect, useRef, type ComponentRef } from 'react'
import { MathUtils, Spherical, Vector3 } from 'three'

export const islandFov = 34
const { degToRad, lerp } = MathUtils
const frustum = 2 * Math.tan(degToRad(islandFov / 2))
const duration = 1.15
const doorFocus = new Vector3(-0.36, 1.05, -2.6)
const flowerFocus = new Vector3(-0.04, 0.87, -1.92)
type Orbit = ComponentRef<typeof OrbitControls>
type Shot = { target: Vector3; angle: Spherical }
type Travel = {
  wide: Shot; door: Shot; progress: number; reset: number
  wideDistance: number; doorDistance: number
}

function panorama(distance: number): Shot {
  return { target: new Vector3(0, -0.42, 0), angle: new Spherical(distance, degToRad(54), 0) }
}

function doorstep(distance: number): Shot {
  return { target: doorFocus.clone(), angle: new Spherical(distance, degToRad(70), degToRad(24)) }
}

function capture(orbit: Orbit): Shot {
  const target = orbit.target.clone()
  return { target, angle: new Spherical().setFromVector3(orbit.object.position.clone().sub(target)) }
}

function place(orbit: Orbit, path: Travel, visiting: boolean) {
  const { wide, door, progress } = path
  const t = MathUtils.smootherstep(progress, 0, 1)
  const a = wide.angle, b = door.angle
  const delta = b.theta - a.theta
  const arc = Math.atan2(Math.sin(delta), Math.cos(delta))
  orbit.target.lerpVectors(wide.target, door.target, t)
  orbit.object.position.setFromSphericalCoords(
    lerp(a.radius, b.radius, t), lerp(a.phi, b.phi, t), a.theta + arc * t,
  ).add(orbit.target)
  orbit.object.lookAt(orbit.target)

  // Do not let the previous shot's angle or zoom limits clamp the flight.
  orbit.enabled = progress === (visiting ? 1 : 0)
  if (!orbit.enabled) return
  orbit.minPolarAngle = visiting ? degToRad(64) : 0.13
  orbit.maxPolarAngle = visiting ? degToRad(75) : 1.21
  orbit.minAzimuthAngle = visiting ? degToRad(12) : -Infinity
  orbit.maxAzimuthAngle = visiting ? degToRad(36) : Infinity
  orbit.minDistance = visiting ? path.doorDistance * 0.93 : path.wideDistance * 0.53
  orbit.maxDistance = visiting ? path.doorDistance * 1.24 : path.wideDistance * 1.32
  orbit.update()
}

export function IslandCamera({ reset, visiting, garden, onDoorReady }: {
  reset: number; visiting: boolean; garden: boolean; onDoorReady: () => void
}) {
  const controls = useRef<Orbit>(null)
  const travel = useRef<Travel | null>(null)
  const pan = useRef(new Vector3())
  const invalidate = useThree(state => state.invalidate)
  const { width, height } = useThree(state => state.size)
  const aspect = height / Math.max(1, width)
  const wideDistance = Math.max(8.65, 11.35 * aspect) / frustum
  const doorDistance = Math.max(4.3, 5.8 * aspect) / frustum

  useLayoutEffect(() => {
    const orbit = controls.current
    if (!orbit) return
    const path = travel.current
    if (!path) {
      travel.current = {
        wide: panorama(wideDistance), door: doorstep(doorDistance),
        progress: visiting ? 1 : 0, reset, wideDistance, doorDistance,
      }
      place(orbit, travel.current, visiting)
      if (visiting) onDoorReady()
      invalidate()
      return
    }
    // Save only a user-controlled endpoint. A quick reversal follows the
    // same arc back instead of overwriting the panorama with a halfway view.
    if (orbit.enabled && path.progress === 0) {
      path.wide = capture(orbit)
      path.door = doorstep(path.doorDistance)
    } else if (orbit.enabled && path.progress === 1) {
      path.door = capture(orbit)
    }
    // Preserve the user's relative zoom through portrait/landscape changes.
    path.wide.angle.radius *= wideDistance / path.wideDistance
    path.door.angle.radius *= doorDistance / path.doorDistance
    path.wideDistance = wideDistance
    path.doorDistance = doorDistance
    if (path.reset !== reset) {
      if (path.progress > 0 && path.progress < 1 && !visiting) {
        path.door = capture(orbit)
        path.progress = 1
      }
      path.wide = panorama(wideDistance)
      path.reset = reset
    }
    place(orbit, path, visiting)
    if (visiting && orbit.enabled) onDoorReady()
    invalidate()
  }, [wideDistance, doorDistance, visiting, reset, invalidate, onDoorReady])

  useFrame((_, delta) => {
    const orbit = controls.current, path = travel.current
    if (!orbit || !path) return
    if (orbit.enabled) {
      if (!visiting) return
      // Move the lens and its pivot together, keeping the child's orbit
      // and pinch zoom intact while making room for the foreground bells.
      const shift = pan.current.subVectors(garden ? flowerFocus : doorFocus, orbit.target)
      if (shift.lengthSq() < 1e-8) return
      shift.multiplyScalar(1 - Math.exp(-7 * Math.min(delta, 0.067)))
      orbit.target.add(shift)
      orbit.object.position.add(shift)
      invalidate()
      return
    }
    const step = Math.min(delta, 0.067) / duration
    path.progress = MathUtils.clamp(path.progress + (visiting ? step : -step), 0, 1)
    place(orbit, path, visiting)
    if (!orbit.enabled) invalidate()
    else if (visiting) onDoorReady()
  }, -3)

  return <OrbitControls ref={controls} enablePan={false} enableDamping={false} rotateSpeed={visiting ? 0.38 : 0.58} />
}
