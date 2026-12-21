import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useLayoutEffect, useMemo, useRef, type RefObject } from 'react'
import { type Group, type InstancedMesh, MathUtils, type Mesh, Object3D, type ShaderMaterial } from 'three'
import { starGeometry } from './dragonGeometry'
import { pawIds, useStance } from './DragonStance'
import type { Journey } from './islandTravel'

// Distant clouds are scaled in camera space so they stay behind the island
// even at the lowest orbit angle. Each bank is a handful of clay puffs.
const banks = [
  [-0.94, 0.55, 0.32], [0.81, 0.72, 0.19], [1.02, 0.02, 0.29],
  [-0.76, -0.51, 0.17], [0.72, -0.84, 0.35], [-0.19, 0.88, 0.1],
]
const puffs = [
  [-0.58, -0.04, 0.3], [-0.29, 0.065, 0.38], [0.08, 0.18, 0.49], [0.51, 0, 0.31],
  [0.79, -0.07, 0.19], [-0.14, -0.1, 0.34], [0.32, -0.09, 0.26],
]

export function CloudSky({ twilight }: { twilight: boolean }) {
  const clouds = useRef<InstancedMesh>(null)
  const sky = useRef<ShaderMaterial>(null)
  const uniforms = useMemo(() => ({ dusk: { value: 0 } }), [])
  const aspect = useThree(state => state.size.width / state.size.height)
  useLayoutEffect(() => {
    const item = new Object3D()
    let i = 0
    for (const [x, y, radius] of banks) {
      for (const [u, v, r] of puffs) {
        item.position.set(x * aspect + u * radius, y + v * radius, -v * radius)
        item.scale.setScalar(radius * r)
        item.scale.y *= 0.82
        item.updateMatrix()
        clouds.current!.setMatrixAt(i++, item.matrix)
      }
    }
    clouds.current!.instanceMatrix.needsUpdate = true
  }, [aspect])
  useFrame(({ camera, clock }, dt) => {
    if (sky.current) {
      const dusk = sky.current.uniforms.dusk
      dusk.value = MathUtils.damp(dusk.value, twilight ? 1 : 0, 2.2, dt)
    }
    const cloud = clouds.current!
    const depth = camera.position.length() + 9
    cloud.quaternion.copy(camera.quaternion)
    cloud.position.copy(camera.position)
    cloud.translateZ(-depth)
    const span = depth / camera.projectionMatrix.elements[5]
    cloud.translateX(span * (0.033 * Math.sin(clock.elapsedTime * 0.2) - 0.052 * camera.matrixWorld.elements[8]))
    cloud.scale.setScalar(span)
  })
  return (
    <>
      <mesh frustumCulled={false} renderOrder={-10}>
        <planeGeometry args={[2, 2]} />
        <shaderMaterial ref={sky} uniforms={uniforms} depthWrite={false} vertexShader={`
          varying vec2 panel;
          void main() {
            panel = position.xy * vec2(projectionMatrix[1][1] / projectionMatrix[0][0], 1.);
            gl_Position = vec4(position.xy, 1., 1.);
          }
        `} fragmentShader={`
          varying vec2 panel;
          uniform float dusk;
          void main() {
            float elevation = smoothstep(-1.2,1.2,panel.y);
            vec3 day = mix(vec3(.88,.78,.98), vec3(.26,.65,1.), elevation);
            vec3 evening = mix(vec3(.86,.43,.69), vec3(.055,.078,.34), elevation);
            vec3 sky = mix(day, evening, dusk);
            vec2 light = panel - vec2(-.85, .77);
            sky += vec3(.38,.17,.08) * exp(-1.9 * dot(light,light));
            vec2 p = panel * 6.;
            vec2 cell = floor(p);
            vec2 seed = fract(sin(vec2(dot(cell, vec2(47.,13.)),dot(cell,vec2(27.,89.)))) * 914.51);
            vec2 d = abs(fract(p) - (.17 + seed * .66));
            float glow = 1. - smoothstep(.0,.14,length(d));
            float sparkle = 1. - smoothstep(.012, .029, max(d.x * .21,d.y * .16) + 2. * d.x*d.y);
            sky += (.21 * glow + .59 * sparkle) * smoothstep(.62 - .34 * dusk,.94,seed.x);
            gl_FragColor = vec4(sky,1.);
            #include <colorspace_fragment>
          }
        `} />
      </mesh>
      <instancedMesh ref={clouds} args={[undefined, undefined, banks.length * puffs.length]} frustumCulled={false}>
        <sphereGeometry args={[1, 24, 16]} />
        <meshStandardMaterial color="#E5EFFF" roughness={1} emissive="#D5E9FF" emissiveIntensity={0.44} />
      </instancedMesh>
    </>
  )
}

// A small local occlusion pass follows the sole positions used by the rig,
// independent of the direction of the sunlight.
export function IslandFootprints() {
  const stance = useStance()
  const shade = useRef<Mesh>(null)
  const material = useRef<ShaderMaterial>(null)
  const data = useMemo(() => ({ paws: { value: new Float32Array(12) } }), [])
  useFrame(() => {
    if (!stance || !material.current) return
    const paws: Float32Array = material.current.uniforms.paws.value
    const { feet, shift, dip } = stance.current
    shade.current!.position.x = shift
    for (let i = 0; i < pawIds.length; i++) {
      const { x, y, z } = feet[pawIds[i]]
      paws[3 * i] = x - shift
      paws[3 * i + 1] = Math.max(0, y + dip * 0.08)
      paws[3 * i + 2] = z
    }
  })
  return (
    <mesh ref={shade} rotation-x={-Math.PI / 2} position-y={0.009}>
      <planeGeometry args={[3, 3.8]} />
      <shaderMaterial ref={material} transparent depthWrite={false} uniforms={data}
        vertexShader={`
          varying vec2 ground;
          void main() {
            ground = vec2(position.x,-position.y);
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
          }
        `}
        fragmentShader={`
          uniform vec3 paws[4];
          varying vec2 ground;
          void main() {
            vec2 body = ground / vec2(.72,1.04);
            float shade = .21 * exp(-1.48 * dot(body,body));
            for(int i=0; i<4; i++) {
              vec2 d = (ground - paws[i].xz) / vec2(.21,.26);
              float height = clamp(paws[i].y * 7.,0.,1.);
              shade += (.53 - .39 * height) * exp(-dot(d,d) / (1. + .64 * height));
            }
            gl_FragColor = vec4(.055,.145,.18,shade);
            #include <colorspace_fragment>
          }
        `} />
    </mesh>
  )
}

const count = 10

export function StarTrail({ journey }: { journey: RefObject<Journey> }) {
  const marker = useRef<Group>(null)
  const beacon = useRef<Mesh>(null)
  const sparks = useRef<InstancedMesh>(null)
  const star = useMemo(() => starGeometry(), [])
  const particleRef = useRef(new Object3D())
  useEffect(() => () => star.dispose(), [star])
  useFrame(({ camera }) => {
    const { moving, goal, elapsed, position, arrival } = journey.current
    const particle = particleRef.current
    const light = marker.current!, trail = sparks.current!
    light.visible = moving
    trail.visible = moving || arrival < 1
    if (!trail.visible) return
    light.position.copy(goal)
    light.scale.setScalar(0.86 + 0.13 * Math.sin(5 * elapsed))
    beacon.current!.quaternion.copy(camera.quaternion)
    beacon.current!.rotateZ(0.15 * Math.sin(elapsed * 4))
    beacon.current!.position.y = 0.42 + 0.05 * Math.sin(elapsed * 5)
    const distance = position.distanceTo(goal)
    trail.count = moving ? Math.min(count, Math.max(0, Math.floor((distance - 0.82) / 0.41))) : count
    for (let i = 0; i < trail.count; i++) {
      const angle = i * 2.4
      if (moving) {
        particle.position.lerpVectors(goal, position, (i + 1) * 0.41 / distance)
        particle.position.y = 0.065
        particle.scale.setScalar(0.075 + 0.02 * Math.sin(6 * elapsed + i))
      } else {
        const spread = 0.52 + 0.83 * Math.sqrt(arrival)
        particle.position.set(spread * Math.cos(angle), 0.62 + (2.1 + 0.55 * Math.sin(i)) * arrival,
          spread * Math.sin(angle)).add(position)
        particle.scale.setScalar(0.125 * (1 - MathUtils.smoothstep(arrival, 0.46, 1)))
      }
      particle.quaternion.copy(camera.quaternion)
      particle.rotateZ(moving ? 0 : angle + arrival * 2)
      particle.updateMatrix()
      trail.setMatrixAt(i, particle.matrix)
    }
    trail.instanceMatrix.needsUpdate = true
  })
  return (
    <>
      <group ref={marker} visible={false}>
        <mesh rotation-x={-Math.PI / 2} position-y={0.045}>
          <torusGeometry args={[0.32, 0.039, 10, 48]} />
          <meshBasicMaterial color="#FFF8C7" />
        </mesh>
        <mesh ref={beacon} geometry={star} scale={0.285}>
          <meshStandardMaterial color="#FFBF36" emissive="#FF9C22" emissiveIntensity={0.45} roughness={0.37} />
        </mesh>
      </group>
      <instancedMesh ref={sparks} args={[star, undefined, count]} frustumCulled={false}>
        <meshBasicMaterial color="#FFFBCE" />
      </instancedMesh>
    </>
  )
}
