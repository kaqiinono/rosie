import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef, type RefObject } from 'react'
import {
  CatmullRomCurve3, Color, Float32BufferAttribute, type Group, type InstancedMesh,
  MathUtils, Object3D, ShaderMaterial, TubeGeometry, Vector3,
} from 'three'
import type { DragonFamily } from './dragonDesign'
import { rings, starGeometry, type Point } from './dragonGeometry'

// Picking belongs to the flowers, even after the visible trails disappear.
const noPick = () => undefined
const follow = (u: number) => 1 - MathUtils.smoothstep(u, 0, 0.54)

// Each ring carries its arrival time and radius. Shrinking it along its
// normals leaves a tapered, travelling curl without rebuilding the curve.
function strand(points: Point[], start: number, end: number, radius: number, count: number, delay: number, attached = true) {
  const curve = new CatmullRomCurve3(points.map(([x, y, z]) => new Vector3(x, y, z)))
  const tube = new TubeGeometry(curve, 72, radius, 8, false)
  const uv = tube.getAttribute('uv')
  const weight = new Float32BufferAttribute(new Float32Array(uv.count), 1)
  for (let i = 0; i < uv.count; i++) {
    const u = uv.getX(i)
    if (attached) weight.setX(i, follow(u))
    uv.setXY(i, start + (end - start) * u, radius)
  }
  tube.setAttribute('anchorWeight', weight)
  return { curve, tube, start, end, count, delay, attached }
}

function paths(sky: boolean) {
  const gusts = sky ? [
    strand([
      [-0.91, 0.96, -0.55], [-0.72, 1.15, -0.29], [-0.43, 1.12, -0.04], [-0.34, 0.91, 0.1],
      [-0.53, 0.78, 0.18], [-0.65, 0.91, 0.13], [-0.53, 1.01, 0.04], [-0.33, 0.86, 0],
      [-0.21, 0.54, 0.05], [-0.04, 0.28, 0.16],
    ], 0.41, 1.24, 0.024, 12, 0.017),
    strand([
      [-0.91, 0.94, -0.53], [-0.8, 0.72, -0.26], [-0.61, 0.56, -0.04],
      [-0.38, 0.62, 0.09], [-0.21, 0.51, 0.17], [-0.07, 0.29, 0.19],
    ], 0.99, 1.34, 0.017, 6, 0.021),
  ] : [
    strand([
      [-1.64, 1.91, 0.13], [-1.37, 2.09, 0.17], [-0.94, 2.12, 0.19], [-0.54, 1.88, 0.13],
      [-0.29, 1.43, 0.07], [-0.31, 0.83, 0.14], [-0.05, 0.28, 0.18],
    ], 0.33, 1.24, 0.013, 12, 0.018),
    strand([
      [-1.64, 1.91, 0.13], [-1.2, 1.99, 0.18], [-0.73, 1.8, 0.1],
      [-0.52, 1.29, 0.18], [-0.36, 0.66, 0.24], [-0.04, 0.29, 0.19],
    ], 0.72, 1.32, 0.009, 6, 0.022),
  ]
  // Cross in front at blossom height, spiral behind the rising egg and
  // return above its crown. The shell can occlude the far arc naturally.
  gusts.push(strand([
    [-0.04, 0.28, 0.16], [-0.43, 0.32, 0.31], [-0.65, 0.47, -0.08],
    [-0.48, 0.61, -0.58], [0, 0.73, -0.83], [0.51, 0.87, -0.59],
    [0.68, 1.03, -0.14], [0.52, 1.26, 0.23], [0.09, 1.45, 0.35],
    [-0.36, 1.55, 0.23], [-0.55, 1.68, -0.16],
  ], 1.24, 2.53, sky ? 0.015 : 0.009, 21, 0.026, false))
  return gusts
}

function petal() {
  return rings(12, 10, (row, angle) => {
    const t = Math.PI * row / 12
    const y = -Math.cos(t)
    const r = Math.sin(t) * (1 + 0.42 * y)
    return [0.49 * r * Math.sin(angle), y, 0.15 * r * Math.cos(angle) + 0.32 * y * y]
  })
}

const vertexShader = `
  uniform float seconds;
  uniform vec3 shift;
  attribute float anchorWeight;
  varying float strength, sheen;
  void main() {
    float age = seconds - uv.x;
    strength = smoothstep(-0.025, 0.025, age) * (1.0 - smoothstep(0.035, 0.34, age));
    vec3 p = position + shift * anchorWeight - normal * uv.y * (1.0 - strength);
    vec4 view = modelViewMatrix * vec4(p, 1.0);
    sheen = max(dot(normalize(normalMatrix * normal), normalize(-view.xyz)), 0.0);
    gl_Position = projectionMatrix * view;
  }
`
const fragmentShader = `
  uniform vec3 tint;
  varying float strength, sheen;
  void main() {
    vec3 pearl = mix(tint, vec3(1.0, 0.99, 0.94), 0.74 * pow(sheen, 5.0));
    gl_FragColor = vec4(pearl, 0.83 * strength);
    #include <colorspace_fragment>
  }
`

export function FlowerMagic({ family, time, actor }: {
  family: DragonFamily; time: RefObject<number>; actor: RefObject<Group | null>
}) {
  const sky = family === 'sky'
  const group = useRef<Group>(null)
  const anchor = useRef<Object3D | null>(null)
  const charms = useRef<InstancedMesh>(null)
  const motes = useRef<InstancedMesh>(null)
  const item = useMemo(() => new Object3D(), [])
  const strands = useMemo(() => paths(sky), [sky])
  const capacity = strands.reduce((n, path) => n + Math.ceil(path.count / 3), 0)
  const shape = useMemo(() => sky ? petal() : starGeometry(), [sky])
  const shift = useMemo(() => new Vector3(), [])
  const ribbon = useMemo(() => new ShaderMaterial({
    vertexShader, fragmentShader, transparent: true, depthWrite: false,
    uniforms: {
      seconds: { value: 0 }, shift: { value: shift }, tint: { value: new Color(sky ? '#5ADDEA' : '#FFBC33') },
    },
  }), [sky, shift])
  useEffect(() => () => {
    ribbon.dispose()
    shape.dispose()
    for (const strand of strands) strand.tube.dispose()
  }, [ribbon, shape, strands])

  useFrame(() => {
    const t = time.current
    const root = group.current!, large = charms.current!, small = motes.current!
    root.visible = t >= strands[0].start - 0.025 && t < 3.08
    if (!root.visible) return
    ribbon.uniforms.seconds.value = t
    // Sample the live rig in flower-bed coordinates. Only the launch end
    // follows the dragon; the spiral stays centred on the egg.
    anchor.current ??= actor.current?.getObjectByName(sky ? 'windWing' : 'foreheadStar') ?? null
    if (anchor.current) {
      if (sky) shift.set(0.55, 0.455, 0.078)
      else shift.set(0, 0, 0.28)
      root.worldToLocal(anchor.current.localToWorld(shift)).sub(strands[0].curve.points[0])
    }
    large.count = small.count = 0
    for (const { curve, start, end, count, delay, attached } of strands) {
      for (let i = 0; i < count; i++) {
        const u = (t - start - i * delay) / (end - start)
        if (u <= 0 || u >= 1) continue
        const charm = i % 3 === 0
        const batch = charm ? large : small
        const phase = i * 2.4 + u * 7
        const fade = MathUtils.smoothstep(u, 0, 0.09) * (1 - MathUtils.smoothstep(u, 0.8, 1))
        const drift = fade * (charm ? 0.066 : 0.111)
        curve.getPointAt(u, item.position)
        if (attached) item.position.addScaledVector(shift, follow(u))
        item.position.x += drift * Math.cos(phase)
        item.position.y += drift * Math.sin(phase * 1.3)
        item.position.z += drift * Math.sin(phase)
        const size = charm ? (sky ? 0.074 : 0.091) : 0.019
        item.scale.setScalar(size * fade * (0.87 + 0.19 * Math.sin(phase * 2)))
        if (sky) item.rotation.set(0.62 * Math.sin(phase), 0.85 * Math.cos(phase), phase)
        else item.rotation.set(-0.32, 0.29 * Math.sin(phase), 0.44 * Math.cos(phase))
        item.updateMatrix()
        batch.setMatrixAt(batch.count++, item.matrix)
      }
    }
    large.instanceMatrix.needsUpdate = small.instanceMatrix.needsUpdate = true
  })

  return (
    <group ref={group} visible={false}>
      {strands.map(({ tube }) => (
        <mesh key={tube.uuid} geometry={tube} material={ribbon} raycast={noPick} />
      ))}
      <instancedMesh ref={charms} args={[shape, undefined, capacity]} frustumCulled={false} raycast={noPick}>
        <meshStandardMaterial color={sky ? '#9AF5F6' : '#FFD058'} roughness={0.43}
          emissive={sky ? '#70F2FF' : '#FFA331'} emissiveIntensity={0.4} />
      </instancedMesh>
      <instancedMesh ref={motes} args={[undefined, undefined, capacity * 2]} frustumCulled={false} raycast={noPick}>
        <icosahedronGeometry args={[1, 0]} />
        <meshBasicMaterial color={sky ? '#F0FEFF' : '#FFF3B5'} />
      </instancedMesh>
    </group>
  )
}
