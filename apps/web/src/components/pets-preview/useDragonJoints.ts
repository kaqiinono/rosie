import { useLayoutEffect, useRef } from 'react'
import {
  type BufferGeometry, Float32BufferAttribute, type Group, MathUtils, Matrix3, Matrix4, Mesh,
  MeshStandardMaterial, SkinnedMesh, Triangle, Vector3,
} from 'three'
import type { DragonFamily, Posture } from './dragonDesign'
import { resetStandingBindPose } from './StandingDragon'

// Evaluate the same weighted bone transform as the vertex shader. Each offset
// is written back in bind space, leaving the rig, joint weights and toes intact.
function vertexTransform(mesh: Mesh) {
  if (!(mesh instanceof SkinnedMesh)) return () => mesh.matrixWorld
  const { bones, boneInverses } = mesh.skeleton
  const base = mesh.matrixWorld.clone().multiply(mesh.bindMatrixInverse)
  const matrices = bones.map((bone, i) => base.clone().multiply(bone.matrixWorld)
    .multiply(boneInverses[i]).multiply(mesh.bindMatrix))
  const weights = mesh.geometry.getAttribute('skinWeight')
  const indices = mesh.geometry.getAttribute('skinIndex')
  const result = new Matrix4()
  return (i: number) => {
    result.elements.fill(0)
    for (let j = 0; j < 4; j++) {
      const w = weights.getComponent(i, j)
      if (!w) continue
      const m = matrices[indices.getComponent(i, j)].elements
      for (let k = 0; k < 16; k++) result.elements[k] += w * m[k]
    }
    return result
  }
}

// Keep the original surface immutable. The two sides of the dragon can share
// a source mesh even when the front paws are staggered in the ready pose.
function surface(mesh: Mesh, polished: boolean) {
  const original = mesh.geometry
  const skin = original.clone()
  const matrixAt = vertexTransform(mesh)
  const pos = original.getAttribute('position'), normal = original.getAttribute('normal')
  const points: Vector3[] = [], normals: Vector3[] = []
  const faces: number[][] = []
  const normalMatrix = new Matrix3()
  for (let i = 0; i < pos.count; i++) {
    const matrix = matrixAt(i)
    points.push(new Vector3().fromBufferAttribute(pos, i).applyMatrix4(matrix))
    normals.push(new Vector3().fromBufferAttribute(normal, i).applyNormalMatrix(normalMatrix.getNormalMatrix(matrix)))
    faces.push([])
  }
  const index = original.getIndex()!.array
  for (let i = 0; i < index.length; i++) faces[index[i]].push(i - i % 3)
  // Keep the existing shading on the insides of the upright arms.
  const tint = polished ? skin.getAttribute('color') ?? new Float32BufferAttribute(new Float32Array(pos.count * 3).fill(1), 3) : null
  return { mesh, original, skin, matrixAt, points, normals, faces, index, tint }
}
type Surface = ReturnType<typeof surface>

// Find the opposite triangle and interpolate its normal, avoiding faceted
// highlights even where the chest and shoulder have different ring counts.
function blend(a: Surface, b: Surface, nearest: Int32Array, widthAt: (y: number) => number) {
  const tri = new Triangle(), hit = new Vector3(), bary = new Vector3(), other = new Vector3()
  const offset = new Vector3(), n = new Vector3(), inverse = new Matrix4(), normalMatrix = new Matrix3()
  const pos = a.skin.getAttribute('position'), normal = a.skin.getAttribute('normal')
  for (let i = 0; i < nearest.length; i++) {
    if (nearest[i] < 0) continue
    const p = a.points[i], own = a.normals[i]
    let best = Infinity, distance = 0, height = 0
    for (const face of b.faces[nearest[i]]) {
      const u = b.index[face], v = b.index[face + 1], w = b.index[face + 2]
      tri.set(b.points[u], b.points[v], b.points[w])
      if (tri.getArea() < 1e-10) continue
      tri.closestPointToPoint(p, hit)
      const d2 = p.distanceToSquared(hit)
      if (d2 >= best || !tri.getBarycoord(hit, bary)) continue
      best = d2
      other.copy(b.normals[u]).multiplyScalar(bary.x)
        .addScaledVector(b.normals[v], bary.y).addScaledVector(b.normals[w], bary.z).normalize()
      distance = offset.subVectors(p, hit).dot(other)
      height = (hit.y + p.y) / 2
    }
    const width = widthAt(height)
    if (best >= width * width) continue
    // Polynomial smooth minimum, projected along the normal bisector. Stop
    // before opposing surfaces (e.g. the free wrist) can bridge a narrow gap.
    const cosine = own.dot(other)
    const strength = MathUtils.smoothstep(cosine, -0.86, -0.38)
    const h = 1 - Math.sqrt(best) / width
    // Bake a soft pocket only where two surfaces turn towards one another.
    // The existing closest triangle gives both depth and facing, even in a staggered stance.
    if (a.tint) {
      const shade = 0.19 * h * h * (1 - MathUtils.smoothstep(cosine, -0.64, 0.6))
      a.tint.setXYZ(i, a.tint.getX(i) * (1 - shade), a.tint.getY(i) * (1 - 0.87 * shade),
        a.tint.getZ(i) * (1 - 0.65 * shade))
    }
    const lift = strength * width * h * h * 0.25 / Math.max(0.55, 1 + cosine)
    inverse.copy(a.matrixAt(i)).invert()
    offset.copy(p).addScaledVector(own, lift).addScaledVector(other, lift).applyMatrix4(inverse)
    n.copy(own).lerp(other, strength * 0.5 * (1 - Math.max(0, distance) / width))
      .applyNormalMatrix(normalMatrix.getNormalMatrix(inverse))
    pos.setXYZ(i, offset.x, offset.y, offset.z)
    normal.setXYZ(i, n.x, n.y, n.z)
  }
}

const cell = 0.21
const bucket = (x: number, y: number, z: number) => x + 64 * y + 4096 * z

function joinLimbs(body: Surface, limbs: Surface[], posture: Posture, seatedArm: BufferGeometry) {
  const grid = new Map<number, number[]>()
  body.points.forEach(({ x, y, z }, i) => {
    const key = bucket(Math.floor(x / cell), Math.floor(y / cell), Math.floor(z / cell))
    const list = grid.get(key)
    if (list) list.push(i)
    else grid.set(key, [i])
  })
  for (const limb of limbs) {
    const arm = limb.original === seatedArm || limb.mesh.name === 'shoulder' || limb.mesh.name.startsWith('front')
    const start = posture === 'sit' ? (arm ? 0.55 : 0.1)
      : posture === 'biped' && arm ? 0.97 : 0.41
    const widthAt = (y: number) => (arm ? 0.148 : 0.19) * MathUtils.smoothstep(y, start, start + 0.26)
    const toBody = new Int32Array(limb.points.length).fill(-1)
    const toLimb = new Int32Array(body.points.length).fill(-1)
    const distances = new Float32Array(body.points.length).fill(cell * cell)
    limb.points.forEach((p, i) => {
      if (p.y < start - cell) return
      const x = Math.floor(p.x / cell), y = Math.floor(p.y / cell), z = Math.floor(p.z / cell)
      let best = cell * cell
      for (let dz = -1; dz <= 1; dz++) for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const choices = grid.get(bucket(x + dx, y + dy, z + dz))
        if (!choices) continue
        for (const j of choices) {
          const d = p.distanceToSquared(body.points[j])
          if (d < best) { best = d; toBody[i] = j }
          if (d < distances[j]) { distances[j] = d; toLimb[j] = i }
        }
      }
    })
    blend(body, limb, toLimb, widthAt)
    blend(limb, body, toBody, widthAt)
  }
}

export function useDragonJoints(enabled: boolean, posture: Posture, body: BufferGeometry, arm: BufferGeometry,
  polished = false, movingFamily?: DragonFamily) {
  const root = useRef<Group>(null)
  // Child layout effects have already put the bones in their display pose.
  useLayoutEffect(() => {
    if (!enabled || !root.current) return
    // A fullness adjustment can arrive mid-stride. Stitch in the neutral
    // stance, then let the next frame restore the instantaneous bone pose.
    if (movingFamily) resetStandingBindPose(root.current, movingFamily)
    root.current.updateWorldMatrix(true, true)
    const meshes: Mesh[] = []
    root.current.traverse(node => {
      if (node instanceof Mesh && (node.geometry === body || node.geometry === arm || node.name === 'shoulder' || node.name === 'hip'
        || node instanceof SkinnedMesh)) meshes.push(node)
    })
    const torso = meshes.find(mesh => mesh.geometry === body)
    if (!torso) return
    const chest = surface(torso, polished)
    const limbs = meshes.filter(mesh => mesh !== torso).map(mesh => surface(mesh, polished))
    joinLimbs(chest, limbs, posture, arm)
    const parts = [chest, ...limbs]
    const tinted: MeshStandardMaterial[] = []
    for (const { mesh, skin, tint } of parts) {
      if (tint && mesh.material instanceof MeshStandardMaterial) {
        skin.setAttribute('color', tint)
        if (!mesh.material.vertexColors) {
          mesh.material.vertexColors = true
          mesh.material.needsUpdate = true
          tinted.push(mesh.material)
        }
      }
      skin.computeBoundingSphere()
      mesh.geometry = skin
      if (mesh instanceof SkinnedMesh) mesh.computeBoundingSphere()
    }
    return () => {
      for (const material of tinted) {
        material.vertexColors = false
        material.needsUpdate = true
      }
      for (const { mesh, skin, original } of parts) {
        if (mesh.geometry === skin) mesh.geometry = original
        skin.dispose()
      }
    }
  }, [enabled, posture, body, arm, polished, movingFamily])
  return root
}
