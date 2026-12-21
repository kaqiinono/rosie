import { useFrame } from '@react-three/fiber'
import { useEffect, useLayoutEffect, useMemo, useRef, type ReactNode } from 'react'
import {
  type Bone, type BufferGeometry, Float32BufferAttribute, MathUtils, type Mesh, MeshStandardMaterial,
  Skeleton, type SkinnedMesh, Uint16BufferAttribute,
} from 'three'
import type { DragonFamily } from './dragonDesign'
import type { Point } from './dragonGeometry'
import { useExpressionMotion } from './DragonIdle'

type Props = {
  arm: BufferGeometry; family: DragonFamily; side: number; biped?: boolean
  material: ReactNode; children: ReactNode
}

function armShading(mesh: Mesh | null) {
  if (mesh?.geometry.hasAttribute('color') && mesh.material instanceof MeshStandardMaterial) {
    mesh.material.vertexColors = true
    mesh.material.needsUpdate = true
  }
}

// The far paw and reference sculpts keep the original shared geometry.
export function PawMotion(props: Props) {
  if (props.side > 0) return <MovingPaw {...props} />
  return (
    <>
      <mesh ref={armShading} name="shoulder" geometry={props.arm} castShadow receiveShadow>
        {props.material}
      </mesh>
      {props.children}
    </>
  )
}

function MovingPaw({ arm, family, biped, material, children }: Props) {
  const motion = useExpressionMotion()
  const mesh = useRef<SkinnedMesh>(null)
  const shoulder = useRef<Bone>(null)
  const elbow = useRef<Bone>(null)
  const wish = family === 'wish'
  const [x, y, z]: Point = biped
    ? wish ? [0.49, 0.89, 0.37] : [0.4, 0.87, 0.31]
    : wish ? [0.39, 0.64, 0.4] : [0.285, 0.61, 0.33]

  // Only the forearm swings. Preserve the upper rings that blend into the
  // chest and put the separate toes in the same frame as the moving palm.
  const skin = useMemo(() => {
    const shape = arm.clone()
    const pos = shape.getAttribute('position')
    const indices = new Uint16Array(pos.count * 4)
    const weights = new Float32Array(pos.count * 4)
    for (let i = 0; i < pos.count; i++) {
      const upper = MathUtils.smoothstep(pos.getY(i), y - (biped ? 0.13 : 0.27), y + 0.13)
      indices[4 * i + 1] = 1
      weights[4 * i] = upper
      weights[4 * i + 1] = 1 - upper
    }
    shape.setAttribute('skinIndex', new Uint16BufferAttribute(indices, 4))
    shape.setAttribute('skinWeight', new Float32BufferAttribute(weights, 4))
    return shape
  }, [arm, y, biped])
  useEffect(() => () => skin.dispose(), [skin])
  useLayoutEffect(() => {
    const hand = mesh.current!
    const joint = elbow.current!
    joint.rotation.set(0, 0, 0)
    hand.updateWorldMatrix(true, true)
    const skeleton = new Skeleton([shoulder.current!, joint])
    hand.bind(skeleton)
    armShading(hand)
    return () => skeleton.dispose()
  }, [skin])
  useFrame(() => {
    const lift = motion?.current.paw ?? 0
    elbow.current!.rotation.set(-(biped ? 0.36 : wish ? 0.26 : 0.305) * lift, 0, 0.045 * lift, 'ZYX')
  })
  return (
    <skinnedMesh ref={mesh} name="shoulder" geometry={skin} castShadow receiveShadow>
      {material}
      <bone ref={shoulder}>
        <bone ref={elbow} position={[x, y, z]}>
          <group position={[-x, -y, -z]}>{children}</group>
        </bone>
      </bone>
    </skinnedMesh>
  )
}
