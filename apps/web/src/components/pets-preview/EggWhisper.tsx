import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef, type RefObject } from 'react'
import {
  CatmullRomCurve3, Color, CubicBezierCurve3, type Group, type InstancedMesh,
  Object3D, SphereGeometry, Vector3,
} from 'three'
import type { DragonFamily } from './dragonDesign'
import { starGeometry } from './dragonGeometry'

const up = new Vector3(0, 1, 0)
const apricot = new Color('#FFC58A'), cream = new Color('#FFF2CF'), gold = new Color('#FFD057')
const sections = 22, flecks = 7
const noPick = () => undefined

function paths() {
  // Both hugs start at the moving wing. Keep the space around the star open.
  const source = new Vector3()
  const hugs = [
    new CatmullRomCurve3([source, new Vector3(-0.64, 0.84, -0.18), new Vector3(-0.36, 1.04, 0),
      new Vector3(0.02, 1.12, 0.07), new Vector3(0.36, 0.92, 0.1), new Vector3(0.38, 0.65, 0.21)]),
    new CatmullRomCurve3([source, new Vector3(-0.65, 0.57, 0.05), new Vector3(-0.41, 0.36, 0.29),
      new Vector3(0, 0.31, 0.47), new Vector3(0.35, 0.42, 0.28), new Vector3(0.44, 0.57, 0.02)]),
  ]
  const fall = new CubicBezierCurve3(source, new Vector3(), new Vector3(-0.12, 1.35, 0.52), new Vector3(0, 0.619, 0.365))
  return { source, hugs, fall, item: new Object3D(), a: new Vector3(), b: new Vector3(), direction: new Vector3() }
}

function place(mesh: InstancedMesh, item: Object3D, color: Color, radius: number, length = radius) {
  item.scale.set(radius, length, radius)
  item.updateMatrix()
  mesh.setColorAt(mesh.count, color)
  mesh.setMatrixAt(mesh.count++, item.matrix)
}

export function EggWhisper({ actor, family, time }: {
  actor: RefObject<Group | null>; family: DragonFamily; time: RefObject<number>
}) {
  const sky = family === 'sky'
  const root = useRef<InstancedMesh>(null)
  const anchor = useRef<Object3D | null>(null)
  const shape = useMemo(() => sky ? new SphereGeometry(1, 8, 6) : starGeometry(), [sky])
  const { source, hugs, fall, item, a, b, direction } = useMemo(() => paths(), [])
  useEffect(() => () => shape.dispose(), [shape])

  useFrame(() => {
    const mesh = root.current!, t = time.current
    mesh.visible = false
    if (t < 1.44 || t >= 3.36) return
    const emitter = anchor.current ??= actor.current?.getObjectByName(sky ? 'windWing' : 'foreheadStar') ?? null
    if (!emitter) return
    if (sky) source.set(0.55, 0.455, 0.078)
    else source.set(0, 0, 0.28)
    mesh.worldToLocal(emitter.localToWorld(source))
    mesh.count = 0
    if (sky) {
      for (let i = 0; i < hugs.length; i++) {
        const curve = hugs[i], age = (t - 1.57 - i * 0.56) / 0.78
        if (age <= 0 || age >= 1.5) continue
        // Taper a short, moving section of the arc with overlapping soft beads.
        const start = Math.max(0, age - 0.5), step = (Math.min(age, 1) - start) / sections
        curve.getPoint(start, a)
        for (let j = 1; j <= sections; j++) {
          const u = start + j * step
          curve.getPoint(u, b)
          const r = 0.014 * Math.sin(2 * Math.PI * (age - u + step / 2))
          item.position.lerpVectors(a, b, 0.5)
          item.quaternion.setFromUnitVectors(up, direction.subVectors(b, a).normalize())
          place(mesh, item, apricot, r, a.distanceTo(b) * 0.92 + r * 0.45)
          a.copy(b)
        }
        for (let j = 0; j < flecks; j++) {
          const u = age - j * 0.073
          if (u <= 0 || u >= 1) continue
          const lift = Math.sin(Math.PI * u)
          curve.getPoint(u, item.position)
          item.position.y += lift * 0.083 * Math.sin(2.4 * j + u * 4)
          item.position.z += lift * 0.054 * Math.cos(2.4 * j + u * 4)
          place(mesh, item, cream, (0.018 + 0.005 * Math.cos(j)) * lift)
        }
      }
    } else {
      // Rise clear of the eyes, then settle one spark at a time into the inlay.
      fall.v1.set(source.x * 0.56, source.y + 0.35, source.z + 0.19)
      for (let i = 0; i < 5; i++) {
        const u = (t - 1.44 - 0.195 * i) / 1.08
        if (u <= 0 || u >= 1) continue
        const glow = Math.sin(Math.PI * u)
        fall.getPoint(u, item.position)
        item.position.x += 0.105 * glow * Math.sin(2.4 * i + 4 * u)
        item.rotation.set(-0.3, 0.2 * glow, 0.48 * Math.cos(i + 5 * u))
        place(mesh, item, i % 2 ? cream : gold, (i % 2 ? 0.044 : 0.073) * Math.sqrt(glow))
      }
    }
    mesh.visible = mesh.count > 0
    mesh.instanceMatrix.needsUpdate = true
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
  })

  return (
    <instancedMesh ref={root} args={[shape, undefined, sky ? 2 * (sections + flecks) : 5]}
      frustumCulled={false} visible={false} raycast={noPick}>
      <meshStandardMaterial roughness={0.6} emissive="#FFD178" emissiveIntensity={0.34} />
    </instancedMesh>
  )
}
