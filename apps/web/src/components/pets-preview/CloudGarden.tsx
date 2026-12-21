import { useFrame } from '@react-three/fiber'
import { useLayoutEffect, useMemo, useRef, type ReactNode } from 'react'
import { Color, Euler, type Group, type InstancedMesh, Matrix4, Shape, Vector2, Vector3 } from 'three'
import { lodgeZ } from './islandTravel'

type Pieces = { matrix: Matrix4; color: string }[]
const rad = Math.PI / 180
const cream = '#fff6da'
const honey = '#ffbf52'
const pine = '#399c87'
const mint = '#83dca8'
const coral = '#ff8491'
const lilac = '#bfa5ff'

// Local X follows the rim, +Z faces the meadow. Keep the wide silhouettes
// tangential so even the trees fit on the narrow verge outside the play area.
function rim(degrees: number, size = 1) {
  const a = degrees * rad
  return new Matrix4().makeRotationY(-a).setPosition(4.345 * Math.sin(a), 0, -4.345 * Math.cos(a))
    .scale(new Vector3(size, size, size))
}

function local(base: Matrix4, x: number, y: number, z: number, roll = 0, pitch = 0, yaw = 0) {
  return base.clone().multiply(new Matrix4().makeRotationFromEuler(new Euler(pitch, yaw, roll, 'YXZ')).setPosition(x, y, z))
}

function starFruit() {
  const shape = new Shape()
  const points = Array.from({ length: 10 }, (_, i) => {
    const a = i * Math.PI / 5
    return new Vector2(Math.sin(a), Math.cos(a)).multiplyScalar(i % 2 ? 0.55 : 1)
  })
  points.forEach((tip, i) => {
    const start = tip.clone().lerp(points[(i + 9) % 10], 0.24)
    const end = tip.clone().lerp(points[(i + 1) % 10], 0.24)
    if (i) shape.lineTo(start.x, start.y)
    else shape.moveTo(start.x, start.y)
    shape.quadraticCurveTo(tip.x, tip.y, end.x, end.y)
  })
  shape.closePath()
  return shape
}

const star = starFruit()
const sail = new Shape()
sail.moveTo(0, 0)
sail.bezierCurveTo(-0.16, 0.18, -0.13, 0.32, 0.17, 0.389)
sail.quadraticCurveTo(0.218, 0.4, 0.198, 0.354)
sail.bezierCurveTo(0.128, 0.214, 0.209, 0.085, 0, 0)
const fruitBevel = { depth: 0.2, bevelSize: 0.07, bevelThickness: 0.08, bevelSegments: 3, curveSegments: 4 }
const sailBevel = { depth: 0.018, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 3, curveSegments: 10 }
const axle = local(rim(31), 0, 0.97, 0.055)

function plantGarden() {
  const clay: Pieces = [], fruit: Pieces = [], shade: Pieces = [], blades: Pieces = []
  function oval(base: Matrix4, color: string, x: number, y: number, z: number,
    width: number, height: number, depth: number, roll = 0, pitch = 0, yaw = 0) {
    const matrix = local(base, x, y, z, roll, pitch, yaw).scale(new Vector3(width, height, depth))
    clay.push({ matrix, color })
  }
  function shadow(base: Matrix4, width: number, depth: number) {
    const matrix = local(base, 0, 0.005, 0, 0, -Math.PI / 2).scale(new Vector3(width, depth, 1))
    shade.push({ matrix, color: '#245e6a' })
  }
  function tree(angle: number, size: number, dark: string, light: string) {
    const t = rim(angle, size)
    shadow(t, 0.37, 0.21)
    oval(t, '#ce865c', 0, 0.42, 0, 0.095, 0.53, 0.088, -0.065)
    oval(t, '#db9964', -0.09, 0.56, 0, 0.047, 0.228, 0.052, 0.63)
    oval(t, dark, 0, 0.9, 0, 0.405, 0.335, 0.17)
    oval(t, dark, -0.24, 1.015, 0, 0.237, 0.285, 0.164, -0.31)
    oval(t, light, 0.236, 1.052, 0, 0.224, 0.307, 0.167, 0.34)
    oval(t, light, -0.025, 1.158, 0, 0.3, 0.36, 0.193, -0.16)
    oval(t, mint, -0.063, 1.551, 0, 0.048, 0.115, 0.042, 0.68)
    oval(t, '#c6e883', 0.065, 1.533, 0, 0.048, 0.097, 0.045, -0.99)
    for (const side of [-1, 1]) {
      for (const [x, y, z, r, turn] of [[-0.236, 1.04, 0.16, 0.105, 0.2], [0.062, 1.299, 0.171, 0.088, -0.21], [0.186, 0.883, 0.151, 0.074, 0.08]]) {
        const matrix = local(t, x, y, side * z, turn, -0.15, side > 0 ? 0 : Math.PI).scale(new Vector3(r, r, r))
        fruit.push({ matrix, color: '#ffda65' })
      }
      oval(t, '#ddf7af', -0.07, 0.83, 0.163 * side, 0.026, 0.042, 0.021, 0.55)
      oval(t, '#e1ffbf', 0.304, 1.135, 0.148 * side, 0.024, 0.045, 0.019, -0.62)
    }
  }
  function mushroom(angle: number, size: number, color: string, lean: number) {
    const root = rim(angle, size)
    shadow(root, 0.24, 0.202)
    const t = local(root, 0, 0, 0, lean)
    oval(t, cream, 0, 0.126, 0, 0.095, 0.158, 0.09)
    oval(t, '#ffe4ba', 0, 0.247, 0, 0.181, 0.057, 0.161)
    oval(t, color, 0, 0.3, 0, 0.213, 0.141, 0.183)
    for (const [x, z, r] of [[-0.07, 0.07, 0.042], [0.102, 0.086, 0.032], [0.048, -0.088, 0.044], [-0.145, -0.028, 0.022]]) {
      const y = 0.3 + 0.14 * Math.sqrt(1 - (x / 0.213) ** 2 - (z / 0.183) ** 2)
      oval(t, cream, x, y, z, r, 0.013, r, -x * 4, z * 5)
    }
  }
  function bloom(angle: number, size: number, color: string, lean: number) {
    const t = rim(angle, size)
    shadow(t, 0.14, 0.106)
    const stem = local(t, 0, 0, 0, lean)
    oval(stem, pine, 0, 0.126, 0, 0.019, 0.16, 0.019)
    oval(stem, mint, 0.059, 0.113, 0, 0.043, 0.092, 0.039, -0.93)
    oval(stem, pine, -0.045, 0.069, 0, 0.036, 0.076, 0.035, 1.1)
    const face = local(stem, 0, 0.274, 0, lean, -Math.PI / 2 + 0.57 * Math.cos(angle * rad))
    for (let i = 0; i < 5; i++) {
      const petal = local(face, 0, 0, 0, i * Math.PI * 0.4)
      oval(petal, color, 0, 0.078, 0, 0.052, 0.07, 0.042, 0, 0.14)
    }
    oval(face, honey, 0, 0, 0.038, 0.058, 0.058, 0.046)
  }
  function rosette(angle: number, size: number) {
    const t = rim(angle, size)
    shadow(t, 0.216, 0.21)
    for (let i = 0; i < 8; i++) {
      const leaf = local(t, 0, 0, 0, 0, 0, i * Math.PI * 0.764)
      const outer = i < 5
      oval(leaf, outer ? pine : mint, 0, outer ? 0.062 : 0.115, outer ? 0.09 : 0.046,
        0.06, 0.122, 0.05, 0, outer ? 1.06 : 0.46)
    }
    oval(t, '#caed94', 0, 0.159, 0, 0.042, 0.09, 0.04, 0.2)
  }
  function pebble(angle: number, size: number, color = '#fef0d6') {
    const t = rim(angle, size)
    shadow(t, 0.225, 0.171)
    oval(t, color, 0, 0.041, 0, 0.166, 0.108, 0.127, 0.14)
  }

  tree(-34, 1, '#3ab593', '#66d5a5')
  tree(-45.5, 0.71, '#5cbec7', '#8dddd2')
  rosette(-48, 0.78)
  mushroom(-39.5, 0.77, coral, 0.17)
  pebble(-36.5, 0.8)
  bloom(-30, 0.86, cream, 0.15)
  bloom(-26.6, 0.62, honey, -0.19)
  pebble(-19, 0.82, '#c1d9e3')
  rosette(17.7, 0.85)

  // The stepping stones curve away from the door to the dragon's left.
  for (const [x, z, width, yaw] of [[0, 0.935, 0.32, 0], [-0.08, 1.227, 0.27, -0.25],
    [-0.224, 1.482, 0.238, -0.45], [-0.435, 1.704, 0.2, -0.64]]) {
    const stone = new Matrix4().makeRotationY(yaw).setPosition(x, 0, lodgeZ + z)
    shadow(stone, width * 1.25, 0.18)
    oval(stone, '#e3ad78', 0, -0.015, 0, width, 0.052, 0.133)
    oval(stone, '#fff1d0', 0, 0.019, 0, width * 0.98, 0.038, 0.127)
  }

  const post = rim(31)
  shadow(post, 0.266, 0.179)
  oval(post, '#e8a56b', 0, 0.459, -0.058, 0.046, 0.57, 0.046)
  oval(axle, honey, 0, 0, -0.053, 0.049, 0.049, 0.104)
  oval(axle, cream, 0, 0, 0.043, 0.082, 0.082, 0.054)
  oval(axle, honey, 0, 0, 0.088, 0.049, 0.049, 0.031)
  for (const color of [coral, '#ffcf58', '#7bdcd0', lilac]) {
    blades.push({ matrix: local(new Matrix4().makeRotationZ(blades.length * Math.PI / 2), 0, 0, 0, 0, 0, 0.29), color })
  }
  mushroom(23, 0.92, lilac, 0.11)
  mushroom(27, 0.52, coral, -0.18)
  rosette(32.7, 0.85)
  bloom(36.8, 1, cream, -0.18)
  pebble(40, 0.57)

  bloom(-72.3, 0.73, honey, -0.14)
  mushroom(-77, 1, coral, -0.12)
  mushroom(-81.6, 0.61, '#ffb46e', 0.14)
  rosette(-85.6, 0.83)
  pebble(69, 0.83, '#bedae0')
  bloom(72, 0.91, coral, 0.18)
  bloom(75.4, 0.69, cream, -0.06)
  rosette(79, 0.79)

  rosette(-127, 0.86)
  pebble(-130.6, 0.77)
  bloom(-134, 0.56, lilac, 0.22)
  mushroom(136, 0.56, coral, 0.2)
  bloom(139, 0.69, cream, -0.19)
  pebble(142, 0.6, '#d7cdef')
  return { clay, fruit, shade, blades }
}

// One draw per geometry. The wind wheel turns as a group without uploading
// instance buffers again. Contact discs fade from their centre to the rim.
const fade = new Float32Array(26 * 4).fill(1)
for (let i = 7; i < fade.length; i += 4) fade[i] = 0

function Batch({ pieces, children, shadow = false }: { pieces: Pieces; children: ReactNode; shadow?: boolean }) {
  const mesh = useRef<InstancedMesh>(null)
  useLayoutEffect(() => {
    const batch = mesh.current!
    const tint = new Color()
    pieces.forEach(({ matrix, color }, i) => {
      batch.setMatrixAt(i, matrix)
      batch.setColorAt(i, tint.set(color))
    })
    batch.instanceMatrix.needsUpdate = true
    if (batch.instanceColor) batch.instanceColor.needsUpdate = true
    batch.computeBoundingSphere()
  }, [pieces])
  return (
    <instancedMesh ref={mesh} args={[undefined, undefined, pieces.length]}>
      {children}
      {shadow ? <meshBasicMaterial transparent opacity={0.29} vertexColors depthWrite={false} />
        : <meshStandardMaterial roughness={0.79} />}
    </instancedMesh>
  )
}

export function CloudGarden() {
  const { clay, fruit, shade, blades } = useMemo(() => plantGarden(), [])
  const rotor = useRef<Group>(null)
  useFrame(({ clock }, delta) => {
    if (rotor.current) rotor.current.rotation.z -= Math.min(delta, 0.08) * (0.42 + 0.14 * Math.sin(clock.elapsedTime * 0.94))
  })
  return (
    <group name="cloud-garden">
      <Batch pieces={shade} shadow>
        <circleGeometry args={[1, 24]}>
          <bufferAttribute attach="attributes-color" args={[fade, 4]} />
        </circleGeometry>
      </Batch>
      <Batch pieces={clay}><sphereGeometry args={[1, 16, 10]} /></Batch>
      <Batch pieces={fruit}><extrudeGeometry args={[star, fruitBevel]} /></Batch>
      <group matrix={axle} matrixAutoUpdate={false}>
        <group ref={rotor}>
          <Batch pieces={blades}><extrudeGeometry args={[sail, sailBevel]} /></Batch>
        </group>
      </group>
    </group>
  )
}
