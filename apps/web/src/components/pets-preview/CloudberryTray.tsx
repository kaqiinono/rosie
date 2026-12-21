import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef, type RefObject } from 'react'
import { MathUtils, Vector3, type Group, type Mesh, type Object3D } from 'three'
import { BerryDish, Cloudberry } from './Cloudberry'
import type { DragonFamily } from './dragonDesign'
import { biteAt, mealDuration, swallowedAt } from './dragonFeeding'
import { heartGeometry } from './dragonGeometry'

const { smoothstep, smootherstep } = MathUtils
const dishHeight = 0.067
const restHeight = dishHeight + 0.17

export function CloudberryTray({ actor, tray, family, feeding, onFinish }: {
  actor: RefObject<Group | null>; tray: RefObject<Group | null>; family: DragonFamily
  feeding?: RefObject<number>; onFinish: () => void
}) {
  const fruit = useRef<Group>(null)
  const heart = useRef<Mesh>(null)
  const face = useRef<Object3D | null>(null)
  const target = useMemo(() => new Vector3(), [])
  const shape = useMemo(() => heartGeometry(), [])
  const finished = useRef(false)
  useEffect(() => () => shape.dispose(), [shape])

  // Mounted after the dragon so the neck, head tilt and stance have already
  // moved this frame. Keep the dish on the ground as the muzzle dips.
  useFrame(({ camera }) => {
    const berry = fruit.current, love = heart.current, dragon = actor.current
    if (!berry || !love || !dragon || !tray.current || !feeding) return
    const t = feeding.current
    if (t < swallowedAt) {
      finished.current = false
      face.current ??= dragon.getObjectByName('smile') ?? null
      if (!face.current) return
      const u = smootherstep(t, 0.12, biteAt), v = 1 - u
      const eaten = smoothstep(t, biteAt, swallowedAt)
      const size = (1 - 0.64 * smoothstep(t, 0.56, biteAt)) * (1 - eaten)
      if (family === 'sky') {
        target.set(0, -0.347, 0.855 - 0.125 * eaten)
      } else {
        // The wish dragon nibbles at the seam of its closed smile.
        const scale = face.current.getWorldScale(target).z
        target.set(0, -0.375, 0.94 + 0.192 * size / scale)
      }
      tray.current.worldToLocal(face.current.localToWorld(target))
      // Bring the berry in from the front so it clears the cheek.
      const b = 3 * u * v * v, c = 3 * u * u * v, d = u ** 3
      berry.position.set(
        0.08 * b + (target.x + 0.4) * c + target.x * d,
        restHeight * v ** 3 + 0.98 * b + (target.y + 0.04) * c + target.y * d,
        0.45 * b + (target.z + 0.5) * c + target.z * d,
      )
      berry.rotation.set(-0.2 * u, 1.4 * u, 0.38 * Math.sin(Math.PI * u))
      berry.scale.setScalar(size)
    } else {
      const refill = smoothstep(t, mealDuration - 0.36, mealDuration)
      berry.position.set(0, dishHeight + 0.17 * refill, 0)
      berry.rotation.set(0, 0, 0)
      berry.scale.setScalar(refill)
    }
    berry.visible = berry.scale.x > 0.001

    const rise = smoothstep(t, 2.05, 3.14)
    love.visible = rise > 0 && rise < 1
    if (love.visible) {
      dragon.localToWorld(love.position.set(-1.06 - 0.16 * rise, 2.66 + 0.57 * rise, 0.82))
      love.quaternion.copy(camera.quaternion)
      love.rotateZ(0.16 + 0.12 * Math.sin(2 * Math.PI * rise))
      love.scale.setScalar(0.83 * smoothstep(rise, 0, 0.24) * (1 - smoothstep(rise, 0.65, 1)))
    }
    if (t >= mealDuration && !finished.current) {
      finished.current = true
      onFinish()
    }
  })

  return (
    <>
      <group ref={tray} position={[0.68, 0, -1.95]}>
        <BerryDish />
        <group ref={fruit} position={[0, restHeight, 0]}><Cloudberry /></group>
      </group>
      <mesh ref={heart} geometry={shape} visible={false}>
        <meshStandardMaterial color="#FF7698" roughness={0.37} />
      </mesh>
    </>
  )
}
