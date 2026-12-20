import { useFrame } from '@react-three/fiber'
import { memo, useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { type MeshStandardMaterial, Vector2, Vector3 } from 'three'
import { createFigurineLens } from './figurineLens'
import { footprints, type DragonFamily, type Posture } from './dragonDesign'
import { useExpressionMotion } from './DragonIdle'
import { pawIds, useStance } from './DragonStance'

// Screen-space defocus discs, separate from the environment reflected in the
// eyes. Stable cell coordinates prevent flicker while orbiting or taking a still.
const dots = `
  vec3 seeded(vec2 cell) {
    vec3 p = fract(cell.xyx * vec3(0.1031, 0.1030, 0.0973));
    p += dot(p, p.yzx + 33.33);
    return fract((p.xxy + p.yzz) * p.zyx);
  }
`
const skyVertex = `
  varying vec2 panel;
  void main() {
    panel = position.xy * vec2(projectionMatrix[1][1] / projectionMatrix[0][0], 1.0);
    gl_Position = vec4(position.xy, 1.0, 1.0);
  }
`
const skyFragment = `
  varying vec2 panel;
  ${dots}
  vec3 defocus(vec2 p, float softness, float threshold) {
    vec3 seed = seeded(floor(p));
    float radius = mix(0.055, 0.226, seed.y);
    float margin = radius * (1.0 + softness);
    float d = length(fract(p) - mix(vec2(margin), vec2(1.0-margin), seed.xy));
    float light = 1.0 - smoothstep(radius * (1.0 - softness), radius * (1.0 + softness), d);
    vec3 hue = mix(vec3(0.69,0.89,1.0), vec3(1.0,0.74,0.67), seed.x);
    return light * hue * smoothstep(threshold, 1.0, seed.z);
  }
  void main() {
    vec2 p = panel;
    vec3 sky = mix(vec3(0.68,0.80,0.99), vec3(0.35,0.56,0.91), smoothstep(-0.95,1.15,p.y));
    sky += vec3(0.18,0.04,0.075) * exp(-2.4 * dot(p+vec2(0.72,0.04),p+vec2(0.72,0.04)));
    sky += vec3(0.10,0.025,0.12) * exp(-3.0 * dot(p-vec2(0.63,0.4),p-vec2(0.63,0.4)));
    sky += 0.18 * defocus(p*2.9+0.2,0.98,0.0);
    sky += 0.28 * defocus(p*4.4+4.2,0.48,0.23);
    sky += 0.39 * defocus(p*8.8+2.1,0.35,0.5);
    sky += 0.47 * defocus(p*25.0+0.3,0.46,0.92);
    sky += 0.30 * defocus(p*48.0-0.8,0.30,0.962);
    gl_FragColor = vec4(sky, 1.0);
    #include <colorspace_fragment>
  }
`

// Glitter follows the plate, not the camera. Restrict it to the flat white top.
// The broad contact shadows under the paws remain when the key light moves.
const glaze: MeshStandardMaterial['onBeforeCompile'] = shader => {
  shader.vertexShader = 'varying vec3 vPlate;\n' + shader.vertexShader.replace(
    '#include <begin_vertex>', '#include <begin_vertex>\nvPlate = position;')
  shader.fragmentShader = 'varying vec3 vPlate;\n' + dots + `
    #ifdef MOVING_FEET
      uniform vec3 contactFeet[4];
      uniform vec3 stanceBody;
      float pawShadow(vec2 p, vec3 foot, float fore, float gesture) {
        vec2 radius = mix(vec2(0.232,0.264), vec2(0.215,0.245), fore);
        vec2 offset = (p - foot.xz) / radius;
        // The stride already includes forward travel. Only the greeting
        // bends the paw away from its tracked position at the ankle.
        offset.y -= 0.56 * gesture * mix(1.0, 0.32 / 0.52, stanceBody.z);
        float raised = clamp(foot.y / 0.096 + gesture, 0.0, 1.0);
        float d = dot(offset, offset);
        return (0.65 - 0.47 * raised) * exp(-d / (1.0 + 0.64 * raised))
          + mix(0.23, 0.31, fore) * (1.0 - raised) * exp(-(3.1 + 0.1 * fore) * d);
      }
    #endif
    float sugar(vec2 p, float cutoff) {
      vec3 seed = seeded(floor(p));
      vec2 q = fract(p) - mix(vec2(0.23), vec2(0.77), seed.xy);
      float radius = 0.065 + seed.z * 0.086;
      float aa = clamp(fwidth(length(q)), 0.02, 0.35);
      float flake = 1.0 - smoothstep(radius-aa, radius+aa, length(q));
      return flake * smoothstep(cutoff, 1.0, seed.z);
    }
  ` + shader.fragmentShader.replace('#include <color_fragment>', `
    #include <color_fragment>
    vec2 p = vPlate.xz;
    float top = smoothstep(-0.018, 0.0, vPlate.y);
    vec2 paws = vec2(abs(p.x), p.y);
    #ifdef MOVING_FEET
      vec2 center = vec2(stanceBody.x, mix(-0.115, -0.09, stanceBody.z));
      vec2 body = (p - center) / vec2(0.61,0.94);
      float contact = (0.32 - stanceBody.y) * exp(-dot(body,body))
        + pawShadow(p, contactFeet[0], 1.0, saturate(pawLift))
        + pawShadow(p, contactFeet[1], 1.0, 0.0)
        + pawShadow(p, contactFeet[2], 0.0, 0.0)
        + pawShadow(p, contactFeet[3], 0.0, 0.0);
    #elif defined(BIPED)
      vec2 body = (p + vec2(0.0, 0.12)) / vec2(0.59,0.56);
      float contact = 0.32 * exp(-dot(body,body));
      vec2 rear = (paws - vec2(REAR_X, REAR_Z)) / vec2(0.232,0.264);
      #if WISH_TAIL == 1
        vec2 tail = (p - vec2(0.67 * tailLength, -1.23)) / vec2(0.39,0.204);
      #else
        vec2 tail = (p - vec2(0.318, -0.36 - 0.77 * tailLength)) / vec2(0.327,0.162);
      #endif
      contact += 0.76 * exp(-dot(rear,rear)) + 0.55 * exp(-dot(tail,tail));
    #elif defined(STANDING)
      vec2 body = (p + vec2(0.0, 0.09)) / vec2(0.61,0.94);
      float contact = 0.32 * exp(-dot(body,body));
      float stepZ = sign(p.x) * float(STAGGER);
      vec2 front = (paws - vec2(FRONT_X, FRONT_Z - stepZ)) / vec2(0.215,0.245);
      vec2 rear = (paws - vec2(REAR_X, REAR_Z + stepZ * 0.45)) / vec2(0.232,0.264);
    #else
      vec2 body = (p + vec2(0.0, 0.07)) / vec2(0.88,0.67);
      float contact = 0.50 * exp(-dot(body,body));
      #ifdef WISH_SEATED
        vec2 front = (paws - vec2(0.33,0.694)) / vec2(0.219,0.249);
        vec2 rear = (paws - vec2(0.705,0.21)) / vec2(0.249,0.34);
      #else
        vec2 front = (paws - vec2(0.226,0.564)) / vec2(0.235,0.275);
        vec2 rear = (paws - vec2(0.75,0.29)) / vec2(0.285,0.25);
      #endif
    #endif
    #if !defined(BIPED) && !defined(MOVING_FEET)
      #ifdef POLISHED_PLATE
        // Only the positive-X forepaw lifts. Its shadow moves forward,
        // broadens and loses its tight contact core as the paw rises.
        float raised = step(0.0, p.x) * saturate(pawLift);
        front.y -= 0.56 * raised;
        float d = dot(front, front);
        contact += (0.65 - 0.47 * raised) * exp(-d / (1.0 + 0.64 * raised))
          + 0.31 * (1.0 - raised) * exp(-3.2 * d) + 0.65 * exp(-dot(rear, rear));
      #else
        contact += 0.78 * exp(-dot(front,front)) + 0.68 * exp(-dot(rear,rear));
      #endif
    #endif
    #if defined(POLISHED_PLATE) && !defined(MOVING_FEET)
      contact += 0.23 * exp(-3.1 * dot(rear, rear));
    #endif
    contact = top * min(contact, 0.92);
    float flakes = sugar(p*47.0,0.34) + sugar(p*16.0,0.75);
    float twinkle = pow(0.5 + 0.5 * sin(7.0 * dot(normalize(vViewPosition), vec3(1.,1.,1.))
      + 36.0*p.x + 12.0*p.y), 4.0);
  `).replace('#include <opaque_fragment>', `
    // Roll off only the porcelain after the clearcoat pass. Keep headroom for
    // isolated glitter and the narrow lit bevel, even at grazing angles.
    vec3 excess = max(outgoingLight - 0.43, vec3(0.0));
    vec3 porcelainLight = min(outgoingLight, vec3(0.43)) + 0.40 * (1.0 - exp(-2.5 * excess));
    float lip = smoothstep(1.984,2.044,length(p)) * smoothstep(-0.054,-0.018,vPlate.y);
    float side = 1.0 - smoothstep(-0.084,-0.021,vPlate.y);
    porcelainLight *= mix(vec3(1.0), vec3(0.54,0.62,0.78), side);
    porcelainLight *= 1.0 - contact * vec3(0.82,0.72,0.51);
    float edge = pow(1.0 - saturate(dot(geometryNormal,geometryViewDir)), 2.0);
    outgoingLight = mix(porcelainLight, vec3(0.93,0.965,1.0), lip * (0.58+0.32*edge));
    #ifdef POLISHED_PLATE
      float bevel = smoothstep(1.997, 2.049, length(p)) * (1.0 - side);
      outgoingLight += vec3(0.08, 0.065, 0.052) * bevel * edge;
      flakes *= 0.76;
    #endif
    outgoingLight += top * (1.0-contact) * flakes * (0.12 + 0.84*twinkle) * vec3(1.0,0.95,0.91);
    #include <opaque_fragment>
  `)
}

const porcelain = [[0, -0.106], [1.988, -0.106], [2.036, -0.095], [2.055, -0.069],
  [2.055, -0.035], [2.04, -0.014], [2.009, -0.002], [1.975, 0], [0, 0]].map(([x,y]) => new Vector2(x,y))

export const FigurineStudio = memo(function FigurineStudio({ family, posture, tailLength = 100, polished = false }: {
  family: DragonFamily; posture: Posture; tailLength?: number; polished?: boolean
}) {
  const motion = useExpressionMotion()
  const stance = useStance()
  const contactFeet = useMemo(() => ({ value: pawIds.map(() => new Vector3()) }), [])
  const stanceBody = useMemo(() => ({ value: new Vector3() }), [])
  const pawLift = useRef({ value: 0 })
  const lens = useMemo(() => createFigurineLens(), [])
  const feet = posture === 'sit' ? undefined : footprints[family][posture]
  const shadow = stance ? { MOVING_FEET: 1 } : feet && {
    REAR_X: feet.rearX, REAR_Z: feet.rearZ,
    ...(posture === 'stand' || posture === 'ready' ? {
      STANDING: 1, FRONT_X: footprints[family][posture].frontX, FRONT_Z: footprints[family][posture].frontZ,
      STAGGER: posture === 'ready' ? footprints[family].ready.stagger : 0,
    } : { BIPED: 1, WISH_TAIL: family === 'wish' ? 1 : 0 }),
  }
  const tailScale = useRef({ value: 1 })
  useLayoutEffect(() => { tailScale.current.value = tailLength / 100 }, [tailLength])
  const finish: typeof glaze = (shader, renderer) => {
    glaze(shader, renderer)
    shader.uniforms.tailLength = tailScale.current
    shader.uniforms.pawLift = pawLift.current
    if (stance) {
      shader.uniforms.contactFeet = contactFeet
      shader.uniforms.stanceBody = stanceBody
    }
    shader.fragmentShader = 'uniform float tailLength, pawLift;\n' + shader.fragmentShader
  }
  useEffect(() => () => lens.dispose(), [lens])
  // Only the V2.2 scene takes over the final render. Orbit controls still
  // invalidate on demand and the other variants keep Fiber's default pass.
  useFrame(({ gl, scene, camera }) => {
    const frame = stance?.current
    pawLift.current.value = (motion?.current.paw ?? 0) * (frame?.gesture ?? 1)
    if (frame) {
      stanceBody.value.set(frame.shift, frame.dip, frame.body)
      for (let i = 0; i < pawIds.length; i++) {
        const { x, y, z, pitch } = frame.feet[pawIds[i]]
        // The paw pivots 0.136 above the sole, shifting its contact patch.
        contactFeet.value[i].set(x, y, z - 0.136 * Math.sin(pitch))
      }
    }
    lens.render(gl, scene, camera)
  }, 1)
  return (
    <>
      <mesh frustumCulled={false} renderOrder={-10}>
        <planeGeometry args={[2, 2]} />
        <shaderMaterial vertexShader={skyVertex} fragmentShader={skyFragment} depthWrite={false} />
      </mesh>
      <mesh position-y={-0.108} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[5.6, 5.6]} />
        <shaderMaterial transparent depthWrite={false}
          vertexShader={`
            varying vec2 floorPoint;
            void main() {
              floorPoint = position.xy;
              gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0);
            }
          `}
          fragmentShader={`
            varying vec2 floorPoint;
            void main() {
              float distanceToEdge = max(0.0, length(floorPoint)-2.01);
              float shade = 0.28*exp(-13.0*distanceToEdge) + 0.17*exp(-16.0*distanceToEdge*distanceToEdge);
              gl_FragColor = vec4(0.105,0.17,0.35,shade);
              #include <colorspace_fragment>
            }
          `} />
      </mesh>
      <mesh receiveShadow>
        <latheGeometry args={[porcelain, 240]} />
        <meshPhysicalMaterial key={family + (stance ? 'moving' : posture) + polished} color="#F6F4FF" roughness={0.55} clearcoat={0.27} clearcoatRoughness={0.36}
          defines={{ STANDARD: '', PHYSICAL: '', ...shadow, ...(polished && { POLISHED_PLATE: 1 }),
            ...(polished && family === 'wish' && posture === 'sit' && { WISH_SEATED: 1 }) }}
          iridescence={0.34} iridescenceIOR={1.36} iridescenceThicknessRange={[240, 380]} onBeforeCompile={finish} />
      </mesh>
    </>
  )
})
