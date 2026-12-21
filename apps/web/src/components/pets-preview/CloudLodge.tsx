import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import {
  AdditiveBlending, type BufferGeometry, Color, CylinderGeometry, ExtrudeGeometry, Float32BufferAttribute,
  type InstancedMesh, MathUtils, Matrix4, type MeshStandardMaterial, Object3D, Quaternion,
  Shape, SphereGeometry, TorusGeometry, Vector2, Vector3,
} from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'
import { rings, sweep } from './dragonGeometry'

const ivory = '#fff1cd'
const biscuit = '#e8a363'
const cedar = '#925138'
const brass = '#ce7e39'
const gold = '#ffc54f'
const depth = 0.635
const power = 2.45
const wallRadius = (a: number) => (Math.abs(Math.sin(a)) ** power + Math.abs(Math.cos(a)) ** power) ** (-1 / power)

// Elliptical courses roll under at the eaves. Each scallop has a shallow
// channel that runs uphill and disappears under the next row of tiles.
type Course = [radius: number, height: number, color: string, ripple?: number]
function shell(profile: Course[], tiles = 0, phase = 0) {
  const palette = profile.map(([, , color]) => new Color(color))
  const colors: number[] = []
  const surface = rings(profile.length - 1, tiles ? tiles * 14 : 80, (row, a) => {
    const [radius, height, , ripple = 0] = profile[row]
    const wave = 0.5 - 0.5 * Math.cos(tiles * a + phase)
    const seam = wave ** 5 * ripple
    const shade = 1 - 0.18 * seam - 0.035 * ripple * (1 + Math.sin(3 * a + phase))
    const tint = palette[row]
    colors.push(tint.r * shade, tint.g * shade, tint.b * shade)
    const r = tiles ? radius - 0.026 * seam : radius * wallRadius(a)
    return [r * Math.sin(a), height + 0.075 * wave ** 1.5 * ripple, r * Math.cos(a) * (tiles ? 0.69 : depth)]
  })
  surface.setAttribute('color', new Float32BufferAttribute(colors, 3))
  return surface
}

function relief(shape: Shape, thickness: number, bevel: number) {
  const slab = new ExtrudeGeometry(shape, {
    depth: thickness, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 4, curveSegments: 8,
  })
  slab.deleteAttribute('normal')
  slab.deleteAttribute('uv')
  const soft = mergeVertices(slab, 0.00001)
  soft.computeVertexNormals()
  return soft
}

function wishingStar() {
  const points = Array.from({ length: 10 }, (_, i) => {
    const a = i * Math.PI / 5
    return new Vector2(Math.sin(a), Math.cos(a)).multiplyScalar(i % 2 ? 0.54 : 1)
  })
  const shape = new Shape()
  points.forEach((p, i) => {
    const start = p.clone().lerp(points[(i + 9) % 10], 0.2)
    const end = p.clone().lerp(points[(i + 1) % 10], 0.2)
    if (i) shape.lineTo(start.x, start.y)
    else shape.moveTo(start.x, start.y)
    shape.quadraticCurveTo(p.x, p.y, end.x, end.y)
  })
  shape.closePath()
  return relief(shape, 0.21, 0.088).translate(0, 0, -0.105)
}

// Tangent frame on the curved wall, with local +Z pointing out through the glass.
function wall(a: number) {
  const x = Math.sin(a), z = Math.cos(a)
  const normal = (v: number) => Math.sign(v) * Math.abs(v) ** (power - 1)
  const yaw = Math.atan2(depth * normal(x), normal(z))
  const r = 1.055 * wallRadius(a)
  return new Matrix4().makeRotationY(yaw).setPosition(x * r, 0, z * r * depth)
}

type Lamp = 'normal' | 'dark' | 'lit'
const delays = [0, 0.24, 0.43, 0.63, 0.95]
const crown = 4
type Glow = { center: Vector3; radius: number; stage: number }

function sculptLodge(interactive: boolean) {
  const clay: BufferGeometry[] = []
  const lights = delays.map(() => [] as BufferGeometry[])
  const glows: Glow[] = []
  const bead = new SphereGeometry(1, 16, 10)
  const star = wishingStar()
  const tint = new Color()

  function station(frame = new Matrix4(), stage = 0) {
    function put(part: BufferGeometry, color?: string, lit = false) {
      part.deleteAttribute('uv')
      const count = part.getAttribute('position').count
      if (!part.index) part.setIndex(Array.from({ length: count }, (_, i) => i))
      if (color) {
        const colors = new Float32Array(count * 3)
        tint.set(color)
        for (let i = 0; i < count; i++) tint.toArray(colors, i * 3)
        part.setAttribute('color', new Float32BufferAttribute(colors, 3))
      }
      const target = lit ? lights[interactive ? stage : 0] : clay
      target.push(part.applyMatrix4(frame))
    }
    function oval(color: string, x: number, y: number, z: number, w: number, h: number, d: number, roll = 0, lit = false) {
      put(bead.clone().scale(w, h, d).rotateZ(roll).translate(x, y, z), color, lit)
    }
    function board(color: string, x: number, y: number, z: number, w: number, h: number, d: number, fillet: number) {
      put(new RoundedBoxGeometry(w, h, d, 2, fillet).translate(x, y, z), color)
    }
    return { put, oval, board }
  }
  const { put, oval, board } = station()
  put(shell([
    [0, 0, '#b57151'], [0.961, 0, '#c9895d'], [1.013, 0.032, '#dfa16e'],
    [1.036, 0.093, '#f1bd84'], [1.03, 0.135, '#ffdd9f'], [1.011, 0.156, '#e3a979'],
    [1.008, 0.164, '#efc394'], [1.031, 0.21, '#ffdfa7'], [1.052, 0.39, '#fff1cc'],
    [1.055, 0.59, '#fff6de'], [1.044, 0.8, '#fff1cb'], [1.016, 0.961, '#f7d4a2'],
    [0.98, 1.064, '#c99378'], [0.92, 1.163, '#bf8060'], [0, 1.19, biscuit],
  ]))

  // Staggered bands of blue dragon scales, lighter towards the crown.
  put(shell([
    [0.86, 1.064, '#b57155'], [1.131, 1.003, '#bb7755', 0.85], [1.195, 0.995, '#ffdc9b', 1],
    [1.222, 1.022, '#ffebc4', 1], [1.228, 1.057, '#83cbee', 1], [1.205, 1.115, '#70c4f4', 0.89],
    [1.133, 1.219, '#5caee7', 0.54], [1.058, 1.292, '#448bca', 0.32], [0.869, 1.407, '#3783c2'],
  ], 18))
  put(shell([
    [0.89, 1.28, '#327bb4'], [1.082, 1.228, '#3d85c5', 0.88], [1.139, 1.242, '#64b9ec', 1],
    [1.15, 1.277, '#91d9ff', 1], [1.125, 1.321, '#83d2fe', 0.96], [1.02, 1.426, '#72c5f3', 0.65],
    [0.903, 1.519, '#519bd6', 0.3], [0.687, 1.633, '#4186bc'],
  ], 16, Math.PI))
  put(shell([
    [0.697, 1.524, '#448abf'], [0.926, 1.462, '#55a2d8', 0.94], [0.968, 1.489, '#82cff4', 1],
    [0.965, 1.531, '#a6e4ff', 0.94], [0.894, 1.606, '#94dafa', 0.84], [0.758, 1.694, '#78c8ee', 0.61],
    [0.571, 1.776, '#559dd0', 0.28], [0.378, 1.815, '#4e98c8'],
  ], 14))
  put(shell([
    [0.495, 1.705, '#4b92c4'], [0.742, 1.668, '#77bee9', 0.91], [0.783, 1.705, '#a0ddfa', 1],
    [0.738, 1.752, '#b5ecff', 0.89], [0.526, 1.842, '#abe6ff', 0.48], [0.315, 1.897, '#9edffc', 0.2],
    [0.12, 1.924, '#a2def8'], [0, 1.929, '#90c9ed'],
  ], 10, Math.PI))

  const hornStripe = new Color('#e8a565')
  for (const side of [-1, 1]) {
    const colors: number[] = []
    const horn = rings(42, 32, (row, a) => {
      const t = row / 42
      const seam = (0.5 + 0.5 * Math.cos(2 * Math.PI * (3.45 * t + 0.06 * Math.sin(a)))) ** 7
      const r = 0.143 * (1 - t) ** 0.6 * (1 - 0.055 * seam)
      const center = side * (0.508 + 0.085 * Math.sin(t * Math.PI) - 0.017 * t)
      tint.set('#ffedc1').lerp(hornStripe, 0.52 * seam + 0.14 * (1 - t))
      colors.push(tint.r, tint.g, tint.b)
      return [center + r * Math.sin(a), 1.765 + 0.435 * t, r * Math.cos(a) - 0.028 - 0.056 * t]
    })
    horn.setAttribute('color', new Float32BufferAttribute(colors, 3))
    put(horn)
    oval(ivory, side * 0.121, 1.932, 0, 0.112, 0.081, 0.099)
  }
  oval('#fff9df', 0, 1.95, 0, 0.133, 0.105, 0.119)
  const roof = station(new Matrix4(), crown)
  roof.put(star.clone().scale(0.239, 0.239, 0.293).translate(0, 2.118, 0), '#f5a837', interactive)
  for (const side of [-1, 1]) {
    roof.put(star.clone().scale(0.196, 0.196, 0.136).translate(0, 2.118, side * 0.048), '#ffe275', interactive)
  }
  if (interactive) glows.push({ center: new Vector3(0, 2.118, 0), radius: 0.52, stage: crown })

  function arch(r: number, front: number, color: string, bevel: number) {
    const outline = new Shape()
    outline.moveTo(-r, 0.034)
    outline.lineTo(-r, 0.574)
    outline.absarc(0, 0.574, r, Math.PI, 0, true)
    outline.lineTo(r, 0.034)
    outline.closePath()
    put(relief(outline, front - 0.49 - bevel, bevel).translate(0, 0, 0.49), color)
  }
  arch(0.385, 0.692, '#c0815c', 0.028)
  arch(0.357, 0.732, '#ffdc98', 0.031)
  arch(0.317, 0.738, cedar, 0.017)
  arch(0.29, 0.75, '#f7af59', 0.016)
  for (const x of [-0.183, -0.061, 0.061, 0.183]) {
    const top = 0.574 + Math.sqrt(0.283 ** 2 - x * x)
    oval('#d58746', x, top / 2, 0.749, 0.006, top / 2, 0.004)
  }
  board('#efbf85', 0, 0.029, 0.707, 0.836, 0.074, 0.26, 0.033)
  for (const y of [0.199, 0.489]) {
    board(brass, -0.247, y, 0.758, 0.112, 0.041, 0.029, 0.012)
    oval(gold, -0.218, y, 0.774, 0.015, 0.015, 0.009)
  }
  put(star.clone().scale(0.083, 0.083, 0.048).translate(0.208, 0.344, 0.759), brass)
  oval('#ffda66', 0.208, 0.344, 0.795, 0.043, 0.043, 0.044)

  function porthole(frame: Matrix4, y: number, r: number, stage: number) {
    const door = stage === 0
    const { put, oval, board } = station(frame, stage)
    if (interactive) glows.push({ center: new Vector3(0, y, 0.075).applyMatrix4(frame), radius: r * 1.75, stage })
    function rim(radius: number, width: number, z: number, color: string) {
      put(new TorusGeometry(radius * r, width * r, 12, 44).translate(0, y, z), color)
    }
    // The socket extends into the curved wall but stops behind the pane.
    put(new CylinderGeometry(0.928 * r, 0.928 * r, 0.18, 44)
      .rotateX(Math.PI / 2).translate(0, y, -0.067), door ? cedar : '#da955c')
    rim(0.88, 0.135, 0.017, door ? brass : biscuit)
    rim(0.8, 0.131, 0.041, door ? '#ffe49c' : ivory)
    rim(0.674, 0.053, 0.049, door ? cedar : '#519bb3')
    oval('#ffffff', 0, y, 0.047, 0.66 * r, 0.66 * r, 0.029, 0, true)
    if (door) {
      put(star.clone().scale(0.052, 0.052, 0.038).translate(0, y, 0.076), '#ffedac')
      return
    }
    board(ivory, 0, y, 0.075, 1.45 * r, 0.024, 0.029, 0.011)
    board(ivory, 0, y, 0.075, 0.024, 1.45 * r, 0.028, 0.011)
    oval(gold, 0, y, 0.089, 0.025, 0.025, 0.014)
    board('#c27849', 0, y - r - 0.038, 0.037, 2.16 * r, 0.072, 0.208, 0.033)
    board('#ffcb84', 0, y - r - 0.009, 0.048, 2.28 * r, 0.054, 0.227, 0.025)
    for (let i = -2; i <= 2; i++) {
      const x = i * 0.076
      oval(i % 2 ? '#68c989' : '#3fae8d', x, y - r + 0.054, 0.077, 0.037, 0.076, 0.037, -i * 0.43)
      if (i % 2) {
        for (let j = 0; j < 5; j++) {
          const a = j * Math.PI * 0.4
          oval(i < 0 ? '#fff2cf' : '#ff9398', x + 0.031 * Math.sin(a), y - r + 0.095 + 0.031 * Math.cos(a),
            0.116, 0.023, 0.028, 0.022, -a)
        }
        oval(gold, x, y - r + 0.095, 0.137, 0.022, 0.022, 0.013)
      }
    }
  }
  porthole(new Matrix4().makeTranslation(0, 0, 0.745), 0.666, 0.133, 0)
  porthole(wall(Math.PI), 0.583, 0.253, 3)
  for (const side of [-1, 1]) {
    porthole(wall(side * 0.7), 0.566, 0.215, side < 0 ? 1 : 2)
    porthole(wall(side * 2.01), 0.56, 0.188, 3)
    const x = side * 0.43
    if (interactive) glows.push({ center: new Vector3(x, 0.737, 0.8), radius: 0.26, stage: 0 })
    put(sweep([[x, 0.858, 0.578], [x, 0.882, 0.702], [x, 0.866, 0.768], [x, 0.817, 0.78]],
      [0.022, 0.018, 0.016, 0.014], 15, 10), brass)
    oval(brass, x, 0.808, 0.78, 0.071, 0.035, 0.071)
    oval('#fff6dc', x, 0.737, 0.78, 0.057, 0.083, 0.057, 0, true)
    oval(brass, x, 0.673, 0.78, 0.055, 0.022, 0.055)
    oval(gold, x, 0.648, 0.78, 0.022, 0.022, 0.022)
  }

  const rgba: number[] = []
  const shade = rings(4, 64, (row, a) => {
    const r = [1.36, 1.19, 1.06, 0.97, 0][row] * wallRadius(a)
    rgba.push(0.05, 0.135, 0.14, [0, 0.115, 0.33, 0.43, 0.43][row])
    return [r * Math.sin(a), 0.004, r * Math.cos(a) * depth]
  })
  shade.setAttribute('color', new Float32BufferAttribute(rgba, 4))
  const glass = lights.filter(parts => parts.length).map(parts => mergeGeometries(parts))
  return { house: mergeGeometries(clay), glass, glows, shade }
}

// Two small instanced meshes keep the glow local to the lamps. Depth testing
// lets the walls mask lights on the opposite side without extra point lights.
function lightStamp(spark: boolean) {
  const rgba: number[] = []
  const rows = spark ? 2 : 8
  const geometry = rings(rows, 32, (row, a) => {
    const r = 1 - row / rows
    const x = Math.cos(a), y = Math.sin(a)
    if (spark) {
      rgba.push(1, 1 - 0.26 * r, 0.88 - 0.6 * r, 1 - 0.45 * r)
      return [r * x ** 3, 1.32 * r * y ** 3, 0]
    }
    rgba.push(1, 0.57, 0.13, 0.7 * (1 - r) ** 2.5)
    return [r * x, r * y, 0]
  })
  geometry.setAttribute('color', new Float32BufferAttribute(rgba, 4))
  return geometry
}

const coolPane = new Color('#557998')
const warmPane = new Color('#ffb656')
const coolStar = new Color('#cdd9e7')
const warmStar = new Color('#fff6de')
const ignoreRay = () => {}

function HomeLights({ glass, glows, lit }: { glass: BufferGeometry[]; glows: Glow[]; lit: boolean }) {
  const materials = useRef<(MeshStandardMaterial | null)[]>([])
  const halos = useRef<InstancedMesh>(null)
  const sparks = useRef<InstancedMesh>(null)
  const elapsed = useRef(0)
  const { halo, sparkle, stamp, face, cameraRotation, forward } = useMemo(() => ({
    halo: lightStamp(false), sparkle: lightStamp(true), stamp: new Object3D(),
    face: new Quaternion(), cameraRotation: new Quaternion(), forward: new Vector3(),
  }), [])
  useEffect(() => () => {
    halo.dispose()
    sparkle.dispose()
  }, [halo, sparkle])

  useFrame(({ camera }, delta) => {
    if (!lit && elapsed.current === 0) return
    const t = elapsed.current = lit ? Math.min(2.6, elapsed.current + Math.min(delta, 0.08)) : 0
    const rising = t < 2.6
    const glow = halos.current, flecks = sparks.current
    if (glow) {
      glow.getWorldQuaternion(face).invert().multiply(camera.getWorldQuaternion(cameraRotation))
      forward.set(0, 0, 1).applyQuaternion(face)
    }
    let active = 0
    for (let i = 0; i < glows.length; i++) {
      const { center, radius, stage } = glows[i]
      const age = Math.max(0, t - delays[stage])
      const on = MathUtils.smoothstep(age, 0, 0.28)
      const pulse = rising ? Math.sin(age * 11) ** 2 * Math.exp(-2.2 * age) : 0
      const material = materials.current[stage]
      if (material) {
        if (stage === crown) material.color.lerpColors(coolStar, warmStar, on)
        else material.color.lerpColors(coolPane, warmPane, on)
        material.emissiveIntensity = on * ((stage === crown ? 0.62 : 0.95) + pulse * 1.25)
      }
      if (!glow || !flecks) continue
      stamp.position.copy(center).addScaledVector(forward, stage === crown ? 0.085 : 0.046)
      stamp.quaternion.copy(face)
      stamp.scale.setScalar(radius * on * (1 + pulse * 0.82))
      stamp.updateMatrix()
      glow.setMatrixAt(i, stamp.matrix)

      // Three small wishes rise at the door, then the roof star blooms.
      if (!rising || (stage !== 0 && stage !== crown)) continue
      const roof = stage === crown
      const count = roof ? 12 : 3
      for (let j = 0; j < count; j++) {
        const u = (age - 0.08 - (j % 4) * 0.067) / (roof ? 1.26 : 0.93)
        if (u <= 0 || u >= 1) continue
        const a = j * 2.4 + i
        const spread = (roof ? 0.8 : 0.26) * (1 - (1 - u) ** 3)
        stamp.position.set(
          center.x + spread * Math.cos(a),
          center.y + (roof ? 0.71 : 0.42) * u + spread * Math.sin(a) * 0.48,
          center.z + (roof ? 0.16 : 0.08) + 0.23 * spread * Math.sin(a * 2),
        )
        stamp.quaternion.copy(face)
        stamp.rotateZ(0.52 * Math.sin(a + 4 * u))
        stamp.scale.setScalar((roof ? 0.064 : 0.034) * Math.sin(Math.PI * u) ** 1.5)
        stamp.updateMatrix()
        flecks.setMatrixAt(active++, stamp.matrix)
      }
    }
    if (glow) glow.instanceMatrix.needsUpdate = true
    if (flecks) {
      flecks.count = active
      flecks.visible = active > 0
      if (active) flecks.instanceMatrix.needsUpdate = true
    }
  })

  return (
    <>
      {glass.map((part, stage) => (
        <mesh key={stage} geometry={part} castShadow={stage === crown} receiveShadow={stage === crown}>
          <meshStandardMaterial ref={material => { materials.current[stage] = material }} vertexColors
            color={stage === crown ? coolStar : coolPane} roughness={stage === crown ? 0.81 : 0.33}
            emissive="#ffbd50" emissiveIntensity={0} />
        </mesh>
      ))}
      {lit && (
        <>
          <instancedMesh ref={halos} args={[halo, undefined, glows.length]} frustumCulled={false} raycast={ignoreRay}>
            <meshBasicMaterial transparent vertexColors depthWrite={false} blending={AdditiveBlending} />
          </instancedMesh>
          <instancedMesh ref={sparks} args={[sparkle, undefined, 21]} frustumCulled={false} raycast={ignoreRay}>
            <meshBasicMaterial transparent vertexColors depthWrite={false} />
          </instancedMesh>
        </>
      )}
    </>
  )
}

export function CloudLodge({ visiting, lamp = 'normal' }: { visiting: boolean; lamp?: Lamp }) {
  const interactive = lamp !== 'normal'
  const { house, glass, glows, shade } = useMemo(() => sculptLodge(interactive), [interactive])
  const panes = useRef<MeshStandardMaterial>(null)
  useEffect(() => () => {
    house.dispose()
    for (const geometry of glass) geometry.dispose()
    shade.dispose()
  }, [house, glass, shade])
  useFrame((_, delta) => {
    const material = panes.current
    if (material) material.emissiveIntensity = MathUtils.damp(material.emissiveIntensity, visiting ? 1.23 : 0.09, 5.5, delta)
  })
  return (
    <group name="cloud-lodge">
      <mesh geometry={shade} raycast={() => {}}>
        <meshBasicMaterial transparent vertexColors depthWrite={false} />
      </mesh>
      <mesh geometry={house} castShadow receiveShadow>
        <meshStandardMaterial vertexColors roughness={0.81} />
      </mesh>
      {interactive ? (
        <HomeLights glass={glass} glows={glows} lit={lamp === 'lit'} />
      ) : (
        <mesh geometry={glass[0]}>
          <meshStandardMaterial ref={panes} vertexColors color="#ffc66e" emissive="#ffce65" emissiveIntensity={0.09} roughness={0.33} />
        </mesh>
      )}
    </group>
  )
}
