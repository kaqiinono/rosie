import { useFrame } from '@react-three/fiber'
import { useEffect, useLayoutEffect, useMemo, useRef, type RefObject } from 'react'
import {
  type BufferGeometry, Color, Float32BufferAttribute, type Group, MathUtils, type Mesh,
  type MeshStandardMaterial, SphereGeometry, TorusGeometry,
} from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { rings, sweep, type Point } from './dragonGeometry'

const varieties = [
  { petals: 5, root: '#d76922', main: '#ffb522', edge: '#ffe88b', glow: '#ffc543' },
  { petals: 6, root: '#c83d6b', main: '#ff7793', edge: '#ffcada', glow: '#ff8696' },
  { petals: 7, root: '#14878c', main: '#39d6bb', edge: '#b8ffdf', glow: '#51ffda' },
]
const pivot: Point = [0, 0.436, -0.192]
const tilt = -0.416

function painted(rows: number, sides: number, sample: (row: number, a: number, tint: Color) => Point) {
  const colors: number[] = []
  const tint = new Color()
  const geometry = rings(rows, sides, (row, a) => {
    const point = sample(row, a, tint)
    colors.push(tint.r, tint.g, tint.b)
    return point
  })
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3))
  return geometry
}

function solid(part: BufferGeometry, color: string) {
  const tint = new Color(color)
  const colors = new Float32Array(part.getAttribute('position').count * 3)
  for (let i = 0; i < colors.length; i += 3) tint.toArray(colors, i)
  part.deleteAttribute('uv')
  part.setAttribute('color', new Float32BufferAttribute(colors, 3))
  return part
}

function combine(parts: BufferGeometry[]) {
  const geometry = mergeGeometries(parts)
  for (const part of parts) part.dispose()
  return geometry
}

function leaf(yaw: number, length: number, lift: number, width: number) {
  const base = new Color('#217e64'), lime = new Color('#bde96d')
  return painted(20, 20, (row, a, tint) => {
    const t = row / 20
    const arch = Math.sin(Math.PI * t)
    const edge = Math.sin(a)
    const fold = 0.024 * (1 - Math.abs(edge)) - 0.019 * Math.cos(a)
    tint.lerpColors(base, lime, t).multiplyScalar(1 - 0.16 * edge ** 2)
    return [width * edge * arch ** 0.72, 0.012 + lift * t + (0.046 + fold) * arch, t * length]
  }).rotateY(yaw)
}

function foliage() {
  return combine([
    solid(sweep([[0, -0.014, 0], [-0.032, 0.132, -0.049], [-0.025, 0.288, -0.154], pivot],
      [0.037, 0.029, 0.031, 0.045], 24, 14), '#43ac70'),
    solid(new SphereGeometry(0.074, 20, 12).scale(1, 0.9, 1).translate(...pivot), '#75cc72'),
    leaf(-1.83, 0.249, 0.226, 0.089),
    leaf(1.42, 0.254, 0.171, 0.091),
    leaf(2.84, 0.195, 0.132, 0.071),
    leaf(-0.74, 0.192, 0.062, 0.075),
    leaf(0.51, 0.181, 0.036, 0.078),
  ])
}

// From the green socket, over the rolled petal edges and back into the bell.
// The open pose uses the same seams and vertex order as the resting flower.
function corolla(index: number) {
  const { petals, root, main, edge } = varieties[index] ?? varieties[0]
  const profile: [radius: number, z: number, notch: number, color: string][] = [
    [0, 0, 0, root], [0.07, 0.025, 0.02, root], [0.125, 0.067, 0.07, root],
    [0.156, 0.126, 0.14, main], [0.176, 0.181, 0.26, main], [0.204, 0.222, 0.45, main],
    [0.249, 0.251, 0.75, main], [0.28, 0.277, 0.95, main], [0.292, 0.299, 1, main],
    [0.29, 0.314, 1, edge], [0.279, 0.325, 0.97, edge], [0.26, 0.328, 0.85, edge],
    [0.236, 0.318, 0.68, main], [0.211, 0.3, 0.49, main], [0.177, 0.26, 0.27, main],
    [0.151, 0.217, 0.16, main], [0.125, 0.181, 0.09, root], [0.094, 0.161, 0.04, root],
    [0.052, 0.148, 0.015, edge], [0, 0.146, 0, edge],
  ]
  const palette = profile.map(([, , , color]) => new Color(color))
  const inside = new Color('#fff5cc')
  function pose(open: number) {
    return painted(profile.length - 1, petals * 18, (row, angle, tint) => {
      const [radius, z, notch] = profile[row]
      const wave = 0.5 - 0.5 * Math.cos(angle * petals)
      const seam = wave ** 1.65
      const flare = MathUtils.smoothstep(radius, 0.077, 0.292) * open
      const r = radius - 0.076 * notch * seam + 0.039 * flare
      const a = angle + 0.12 * (1 - radius / 0.292)
      const vein = row > 11 ? 0.42 * (1 - wave) ** 6 : 0
      tint.lerpColors(palette[row], inside, vein).multiplyScalar(1 - 0.32 * seam * Math.sqrt(notch))
      return [-r * Math.sin(a), r * Math.cos(a), z - 0.041 * seam * notch - 0.073 * flare]
    })
  }
  const closed = pose(0), open = pose(1)
  closed.morphAttributes.position = [open.getAttribute('position')]
  closed.morphAttributes.normal = [open.getAttribute('normal')]
  open.dispose()
  return closed
}

function clapper() {
  return combine([
    solid(sweep([[0, 0, -0.017], [0, -0.008, 0.064], [0, -0.033, 0.13], [0, -0.066, 0.182]],
      [0.023, 0.014, 0.012, 0.017], 16, 10), '#d08029'),
    solid(new SphereGeometry(0.071, 28, 18).translate(0, -0.071, 0.19), '#ffbd38'),
    solid(new TorusGeometry(0.067, 0.006, 8, 32).rotateX(1.28).translate(0, -0.081, 0.193), '#ffe599'),
    solid(new SphereGeometry(0.015, 12, 8).scale(0.87, 1.15, 0.72)
      .translate(-0.027, -0.045, 0.248), '#fff9d8'),
  ])
}

function answerBadge() {
  return combine([
    solid(new SphereGeometry(0.078, 28, 14).scale(1, 1, 0.34), '#1c9075'),
    solid(new TorusGeometry(0.076, 0.011, 10, 36), '#ffdd71'),
    solid(sweep([[-0.043, 0.003, 0.022], [-0.013, -0.026, 0.026], [0.041, 0.031, 0.022]],
      [0.012, 0.012, 0.012], 16, 10), '#fffdeb'),
  ])
}

export function BellFlower({ index, ringing, answered, bloom, spell }: {
  index: number; ringing: boolean; answered: boolean; bloom: boolean; spell?: RefObject<number>
}) {
  const leaves = useMemo(() => foliage(), [])
  const petals = useMemo(() => corolla(index), [index])
  const bell = useMemo(() => clapper(), [])
  const badge = useMemo(() => answerBadge(), [])
  const head = useRef<Group>(null)
  const flower = useRef<Mesh>(null)
  const charm = useRef<Mesh>(null)
  const pulse = useRef<Mesh>(null)
  const light = useRef<MeshStandardMaterial>(null)
  const age = useRef(0)
  useLayoutEffect(() => { age.current = 0 }, [ringing])
  useEffect(() => () => petals.dispose(), [petals])
  useEffect(() => () => {
    leaves.dispose()
    bell.dispose()
    badge.dispose()
  }, [leaves, bell, badge])

  useFrame((_, delta) => {
    if (!head.current || !charm.current || !light.current) return
    const open = bloom && (!spell || spell.current >= 1.16 + 0.075 * Math.abs(index - 1))
    const morph = flower.current?.morphTargetInfluences
    if (morph) morph[0] = MathUtils.damp(morph[0], open ? 1 : 0, 6.2, delta)
    const t = Math.min(1, age.current / 0.57)
    age.current += delta
    const beat = ringing ? Math.sin(Math.PI * t) : 0
    const sway = beat * Math.sin(4 * Math.PI * t)
    head.current.rotation.set(tilt - 0.09 * beat, 0.14 * sway, -0.19 * sway)
    head.current.scale.setScalar(1 + 0.134 * beat)
    charm.current.rotation.z = 0.78 * sway
    light.current.emissiveIntensity = ringing ? 0.54 + 0.21 * beat : answered ? 0.23 : open ? 0.12 : 0
    if (ringing && pulse.current) pulse.current.scale.setScalar(1 + 0.14 * t)
  })

  return (
    <group name={`bell-flower-${index}`}>
      <mesh geometry={leaves} receiveShadow>
        <meshStandardMaterial vertexColors roughness={0.75} />
      </mesh>
      <group ref={head} position={pivot} rotation-x={tilt}>
        <mesh ref={flower} args={[petals]} castShadow>
          <meshStandardMaterial ref={light} vertexColors roughness={0.57}
            emissive={(varieties[index] ?? varieties[0]).glow} emissiveIntensity={0} />
        </mesh>
        <mesh ref={charm} geometry={bell} position-z={0.145}>
          <meshStandardMaterial vertexColors roughness={0.3} metalness={0.29} />
        </mesh>
        <mesh ref={pulse} visible={ringing} position-z={0.29} raycast={() => {}}>
          <torusGeometry args={[0.345, 0.012, 8, 64]} />
          <meshBasicMaterial color="#fff9cd" />
        </mesh>
      </group>
      <mesh geometry={badge} visible={answered} position={[0, 0.157, 0.111]} rotation-x={-0.44}>
        <meshBasicMaterial vertexColors />
      </mesh>
    </group>
  )
}
