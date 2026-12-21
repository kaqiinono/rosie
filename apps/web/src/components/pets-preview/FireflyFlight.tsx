import { useFrame } from '@react-three/fiber'
import { createRef, useMemo, useRef, type RefObject } from 'react'
import { MathUtils, Vector3, type Group, type Mesh } from 'three'
import type { Landmark } from './useDragonTouch'
import { lodgeZ, type Journey } from './islandTravel'
import { LanternBug } from './LanternBug'

// Each spot is on walkable grass. The lamps are the two sconces and
// the little star window in the middle of the door.
export const fireflies = [
  { name: '小金', color: '#ffcb45', spot: new Vector3(-2.58, 0, -0.5), lamp: new Vector3(-0.43, 0.737, lodgeZ + 0.8) },
  { name: '桃桃', color: '#ff8aa3', spot: new Vector3(2.55, 0, -0.65), lamp: new Vector3(0.43, 0.737, lodgeZ + 0.8) },
  { name: '薄荷', color: '#47e2c6', spot: new Vector3(0.74, 0, 2.64), lamp: new Vector3(0, 0.666, lodgeZ + 0.82) },
]

const { smoothstep, smootherstep } = MathUtils
const flightTime = 1.18
const stagger = 0.28
const homeAt = flightTime + (fireflies.length - 1) * stagger

export function FireflyFlight({ journey, targets, found, visiting, returning, onLit }: {
  journey: RefObject<Journey>; targets: readonly Landmark[]; found: readonly number[]
  visiting: boolean; returning: boolean; onLit: () => void
}) {
  const flights = useMemo(() => fireflies.map(() => ({
    bug: createRef<Group>(), ring: createRef<Mesh>(), from: new Vector3(), joined: -1,
  })), [])
  const targetRef = useRef(new Vector3())
  const elapsed = useRef(0)
  const delivery = useRef(0)

  useFrame(({ camera, size }, delta) => {
    const dt = Math.min(delta, 0.067)
    elapsed.current += dt
    const t = elapsed.current
    const target = targetRef.current
    const path = journey.current
    const previous = delivery.current
    delivery.current = returning ? Math.min(homeAt, previous + dt) : 0
    for (const [i, flight] of flights.entries()) {
      const bug = flight.bug.current
      if (!bug) continue
      const { spot, lamp } = fireflies[i]
      const slot = found.indexOf(i)
      const beat = t * 3.6 + i * 2.25
      bug.quaternion.copy(camera.quaternion)
      bug.rotateZ(0.1 * Math.sin(beat * 0.73))
      bug.rotateY(0.19 * Math.cos(beat * 0.58))
      if (slot < 0) {
        const out = smootherstep(t - i * 0.15, 0, 1.28)
        bug.position.lerpVectors(lamp, spot, out)
        bug.position.x += 0.118 * Math.sin(beat * 0.64) * out
        bug.position.z += 0.086 * Math.cos(beat * 0.72) * out
        bug.position.y += (0.79 + 0.09 * Math.sin(beat)) * out + 1.3 * Math.sin(Math.PI * out)
        bug.scale.setScalar(smoothstep(out, 0, 0.32))
        // Keep a finger-sized hit area on a phone without enlarging the toy.
        const hit = targets[i].group.current
        if (hit) {
          const unit = 2 * camera.position.distanceTo(bug.position) / (camera.projectionMatrix.elements[5] * size.height)
          hit.scale.setScalar(MathUtils.clamp(22 * unit, 0.42, 0.81))
        }
        const ring = flight.ring.current
        if (ring) {
          const focused = path.firefly === i
          ring.scale.setScalar(smoothstep(out, 0.52, 1) * ((focused ? 0.42 : 0.31) + 0.043 * Math.sin(beat)))
        }
        continue
      }

      // Join in pickup order. Keep the two side positions clear of the face
      // as the camera orbits, then let each friend catch up with the dragon.
      if (flight.joined < 0) {
        flight.from.copy(bug.position)
        flight.joined = t
      }
      const join = smootherstep(t - flight.joined, 0, 0.73)
      target.set(slot === 0 ? -1.15 : slot === 1 ? 1.15 : 0, slot === 2 ? 1.08 : 0, 0.12)
        .applyQuaternion(camera.quaternion).add(path.position)
      target.y += 1.52 + 0.094 * Math.sin(beat)
      if (join < 1) {
        bug.position.lerpVectors(flight.from, target, join)
        bug.position.y += 0.85 * Math.sin(Math.PI * join)
      } else {
        bug.position.lerp(target, 1 - Math.exp(-6.5 * dt))
      }
      const home = smootherstep(delivery.current - slot * stagger, 0, flightTime)
      if (home > 0) {
        bug.position.lerpVectors(target, lamp, home)
        bug.position.y += 0.66 * Math.sin(Math.PI * home)
        bug.position.z += 0.42 * Math.sin(Math.PI * home)
      }
      bug.scale.setScalar((1 - 0.43 * join) * (1 - smoothstep(home, 0.76, 1)))
    }
    if (previous < homeAt && delivery.current === homeAt) onLit()
  })

  return (
    <>
      {flights.map(({ bug, ring }, i) => {
        const { spot, color } = fireflies[i]
        const waiting = !found.includes(i)
        return (
          <group key={i} visible={!waiting || !visiting}>
            <group ref={bug}>
              <LanternBug index={i} />
              {waiting && (
                <group ref={targets[i].group}>
                  <mesh>
                    <sphereGeometry args={[1, 12, 8]} />
                    <meshBasicMaterial visible={false} />
                  </mesh>
                </group>
              )}
            </group>
            {waiting && (
              <mesh ref={ring} position={[spot.x, 0.014, spot.z]} rotation-x={-Math.PI / 2}>
                <ringGeometry args={[0.84, 1, 40]} />
                <meshBasicMaterial color={color} />
              </mesh>
            )}
          </group>
        )
      })}
    </>
  )
}
