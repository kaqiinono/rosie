import { Environment, Lightformer } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import { createContext, memo, useContext, useEffect, useMemo } from 'react'
import { type BufferGeometry, Color, Float32BufferAttribute, MathUtils, type MeshStandardMaterial, Vector2 } from 'three'
import { rings, type Point } from './dragonGeometry'
import { lowerLidLift, restingFace, withRestingTarget } from './dragonGeometryV2'
import { prepareFace } from './dragonFaceMotion'
import { useExpressionMotion } from './DragonIdle'

export const Polished = createContext(false)

// Studio reflectors live only in the environment map. Bake once, never fetch a panorama.
export const StudioReflectors = memo(function StudioReflectors({ toy = false, polished = false }: { toy?: boolean; polished?: boolean }) {
  return (
    <Environment key={polished ? 'polished' : 'classic'} frames={1} resolution={toy ? 256 : 128}>
      <Lightformer form="circle" position={[-3.6, 3.8, 5]} scale={toy ? 1.85 : 2.1} intensity={toy ? 24 : 19} />
      <Lightformer form="circle" position={[4.4, 3.4, 4]} scale={toy ? 1.24 : 1.55} intensity={toy ? 21 : 14} />
      {toy && <Lightformer position={[0.4, 2.7, 5.5]} scale={[0.92, 0.23]} color="#FFEEDF" intensity={14} />}
      {polished && <Lightformer position={[-2.8, 1.3, 4.7]} scale={[0.36, 2.6]} color="#FFF1DA" intensity={6} />}
      <Lightformer position={[5, 1, -2]} scale={[1.1, 5]} color="#D4F2FF" intensity={3.2} />
      <Lightformer position={[-4, 1, -3]} scale={[0.9, 4]} color="#FFE9DC" intensity={2.8} />
    </Environment>
  )
})

// Approximate light travelling through shallow vinyl at grazing angles.
// Keep Three's normal diffuse, shadow and specular passes intact.
const scatter: MeshStandardMaterial['onBeforeCompile'] = shader => {
  shader.fragmentShader = shader.fragmentShader.replace('#include <lights_fragment_end>', `
    #include <lights_fragment_end>
    #if NUM_DIR_LIGHTS > 0
      float thinEdge = pow(1.0 - saturate(dot(geometryNormal, geometryViewDir)), 1.65);
      vec3 tint = mix(diffuseColor.rgb, vec3(1.0, 0.68, 0.54), 0.21);
      for (int lamp = 0; lamp < NUM_DIR_LIGHTS; ++lamp) {
        vec3 L = directionalLights[lamp].direction;
        float wrap = 1.0 - smoothstep(0.0, 0.53, abs(dot(geometryNormal, L)));
        float through = pow(saturate(dot(geometryViewDir, -normalize(L + 0.32 * geometryNormal))), 3.0);
        reflectedLight.directDiffuse += tint * directionalLights[lamp].color *
          (0.018 * wrap + 0.12 * through * thinEdge);
        #ifdef POLISHED_CLAY
          // Warm, shallow scatter, strongest on a backlit silhouette.
          float facing = dot(geometryNormal, L);
          float softEdge = thinEdge * smoothstep(-0.15, 0.66, facing) * saturate(-dot(L, geometryViewDir));
          reflectedLight.directDiffuse += sqrt(diffuseColor.rgb) * directionalLights[lamp].color
            * vec3(1.0, 0.88, 0.8) * (0.012 * wrap + 0.115 * softEdge);
        #endif
        #ifdef THIN_SHELL
          // Let backlight travel through the thin ear lip and wing membrane.
          float back = smoothstep(0.0, 0.9, -dot(geometryNormal, L));
          float forward = 0.3 + 0.7 * pow(saturate(-dot(L, geometryViewDir)), 2.0);
          vec3 transmitted = mix(sqrt(diffuseColor.rgb), vec3(1.0, 0.79, 0.74), 0.24);
          reflectedLight.directDiffuse += transmitted * directionalLights[lamp].color *
            (0.092 * back * forward + 0.035 * wrap) * translucency;
          #ifdef POLISHED_CLAY
            reflectedLight.directDiffuse += transmitted * directionalLights[lamp].color *
              (0.082 * back * forward + 0.05 * thinEdge * wrap) * translucency;
          #endif
        #endif
      }
    #endif
  `)
}

export function Vinyl({ color }: { color: string }) {
  return <meshStandardMaterial color={color} roughness={0.59} onBeforeCompile={scatter} />
}

// A small 3D grain fixed to the figurine, with derivative filtering when zoomed
// out. The horn uses local coordinates so both mirrored sides keep their bands.
const fondant: MeshStandardMaterial['onBeforeCompile'] = (shader, renderer) => {
  scatter(shader, renderer)
  const varyings = `
    varying vec3 vClayPoint;
    varying vec3 vSculpt;
    #ifdef POLISHED_CLAY
      varying float vPlateDistance;
    #endif
    #ifdef CURVED_WING
      varying vec2 vWing;
    #endif
  `
  shader.vertexShader = varyings + shader.vertexShader.replace('#include <begin_vertex>', `
    #include <begin_vertex>
    vClayPoint = (modelMatrix * vec4(position, 1.0)).xyz;
    vSculpt = position;
    #ifdef CURVED_WING
      vWing = uv;
    #endif
  `).replace('#include <morphtarget_vertex>', `
    #include <morphtarget_vertex>
    #ifdef USE_MORPHTARGETS
      vSculpt = transformed;
      vClayPoint = (modelMatrix * vec4(transformed, 1.0)).xyz;
    #endif
  `).replace('#include <skinning_vertex>', `
    #include <skinning_vertex>
    #ifdef POLISHED_CLAY
      // Anchor grain to the resting surface while the jaw, wings and limbs move.
      vClayPoint = position * vec3(length(modelMatrix[0].xyz), length(modelMatrix[1].xyz), length(modelMatrix[2].xyz));
      vPlateDistance = (modelMatrix * vec4(transformed, 1.0)).y;
    #endif
  `)
  shader.fragmentShader = varyings + `
    float crumb(vec3 p) {
      p = fract(p * vec3(0.1031, 0.1030, 0.0973));
      p += dot(p, p.yzx + 33.33);
      return fract((p.x + p.y) * p.z);
    }
    float clayGrain(vec3 p) {
      vec3 cell = floor(p);
      vec3 f = smoothstep(vec3(0.0), vec3(1.0), fract(p));
      vec3 x = vec3(1., 0., 0.), y = x.zxy, z = x.yzx;
      vec4 lower = vec4(crumb(cell), crumb(cell+x), crumb(cell+y), crumb(cell+x+y));
      vec4 upper = vec4(crumb(cell+z), crumb(cell+x+z), crumb(cell+y+z), crumb(cell+x+y+z));
      vec4 samples = mix(lower, upper, f.z);
      vec2 rows = mix(samples.xz, samples.yw, f.x);
      return mix(rows.x, rows.y, f.y) - 0.5;
    }
  ` + shader.fragmentShader.replace('#include <color_fragment>', `
    #include <color_fragment>
    float footprint = length(fwidth(vClayPoint));
    // Layer a broad, kneaded texture with much finer pores. Fade the high
    // frequencies before they turn to noise in the tablet preview.
    float clay = clayGrain(vClayPoint * 47.0);
    float grain = clayGrain(vClayPoint * 146.0) * (1.0 - smoothstep(0.006, 0.018, footprint));
    float fine = clayGrain(vClayPoint * 476.0) * (1.0 - smoothstep(0.0018, 0.005, footprint));
    float relief = 0.00065 * clay + 0.00088 * grain + 0.00024 * fine;
    diffuseColor.rgb *= 1.0 + 0.024 * clay + 0.063 * grain + 0.042 * fine;
    #ifdef POLISHED_CLAY
      relief = 0.00052 * clay + 0.00103 * grain + 0.00031 * fine;
      float grounded = 1.0 - smoothstep(-0.025, 0.155, vPlateDistance);
      diffuseColor.rgb *= 1.0 - grounded * vec3(0.26, 0.22, 0.15);
    #endif
    #ifdef CLAY_MOUTH
      float underLip = smoothstep(-0.334, -0.231, vSculpt.y);
      float depthShade = mix(0.58, 1.0, smoothstep(0.556, 0.752, vSculpt.z));
      vec2 tooth = (vec2(abs(vSculpt.x), vSculpt.y) - vec2(0.101, -0.258)) / vec2(0.037, 0.046);
      diffuseColor.rgb *= depthShade * (1.0 - 0.27 * underLip - 0.24 * exp(-dot(tooth, tooth)));
    #endif
    #ifdef CLAY_TONGUE
      float edge = smoothstep(0.053, 0.113, abs(vSculpt.x));
      float base = 1.0 - smoothstep(-0.463, -0.392, vSculpt.y);
      diffuseColor.rgb *= mix(vec3(1.0), vec3(0.62, 0.49, 0.66), max(edge, base));
    #endif
    #if defined(ROSY_SKY) || defined(ROSY_WISH)
      #ifdef ROSY_SKY
        vec2 apple = (vec2(abs(vSculpt.x), vSculpt.y) - vec2(0.478, -0.202)) / vec2(0.145, 0.107);
      #else
        vec2 apple = (vec2(abs(vSculpt.x), vSculpt.y) - vec2(0.612, -0.213)) / vec2(0.166, 0.122);
      #endif
      apple.y -= 0.16 * apple.x;
      float r2 = dot(apple, apple);
      float blush = (0.32 * exp(-0.77 * r2) + 0.32 * exp(-2.1 * r2)) * smoothstep(0.18, 0.44, vSculpt.z);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0, 0.405, 0.554), blush * (1.0 + 0.07 * grain));
    #elif defined(CLAY_FACE)
      #ifdef SMILING_CHEEKS
        vec2 cheek = (vec2(abs(vSculpt.x), vSculpt.y) - vec2(0.493, -0.205)) / vec2(0.187, 0.094);
        cheek.y -= 0.22 * cheek.x;
      #else
        vec2 cheek = (vec2(abs(vSculpt.x), vSculpt.y) - vec2(0.522, -0.217)) / vec2(0.165, 0.078);
      #endif
      float powder = exp(-1.38 * dot(cheek, cheek)) * smoothstep(0.0, 0.35, vSculpt.z);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0, 0.35, 0.52), powder * (0.68 + 0.09 * grain));
    #endif
    #if defined(POLISHED_CLAY) && (defined(SOFT_MUZZLE) || defined(ROSY_WISH) || defined(WISH_FACE))
      #ifdef SOFT_MUZZLE
        vec2 nose = (vec2(abs(vSculpt.x), vSculpt.y) - vec2(0.103, -0.164)) / vec2(0.026, 0.022);
      #else
        vec2 nose = (vec2(abs(vSculpt.x), vSculpt.y) - vec2(0.117, -0.208)) / vec2(0.033, 0.026);
      #endif
      float pit = exp(-1.54 * dot(nose, nose)) * smoothstep(0.5, 0.68, vSculpt.z);
      diffuseColor.rgb *= 1.0 - pit * vec3(0.78, 0.61, 0.46);
    #elif defined(SOFT_MUZZLE)
      vec2 nose = (vec2(abs(vSculpt.x), vSculpt.y) - vec2(0.103, -0.164)) / vec2(0.026, 0.022);
      float pit = (1.0 - smoothstep(0.18, 1.08, dot(nose, nose))) * step(0.6, vSculpt.z);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.06, 0.33, 0.54), 0.84 * pit);
    #endif
    #ifdef SOFT_MUZZLE
      // Cool bounce from the plate softens the shadow just below the nose.
      vec2 snout = (vSculpt.xy + vec2(0.0, 0.28)) / vec2(0.42, 0.25);
      totalEmissiveRadiance += diffuseColor.rgb * vec3(0.21, 0.27, 0.35)
        * exp(-dot(snout, snout)) * smoothstep(0.28, 0.56, vSculpt.z);
    #endif
    #ifdef THIN_SHELL
      #ifdef EAR_CUP
        float rim = smoothstep(0.0, 0.15, vSculpt.z + vSculpt.x * 0.16);
        float translucency = mix(0.25, 0.96, rim);
        diffuseColor.rgb *= mix(vec3(0.71,0.82,0.93), vec3(1.04,1.0,1.0), rim);
      #elif defined(CURVED_WING)
        // Follow the curved ribs rather than treating local Z as thickness.
        float span = smoothstep(0.0, 1.64, vSculpt.x);
        float openArea = smoothstep(0.0, 0.68, vWing.x) * smoothstep(0.0, 0.4, vWing.y);
        float hem = smoothstep(0.76, 1.0, vWing.y);
        float translucency = (0.36 + 0.44 * span + 0.2 * hem) * (0.32 + 0.68 * openArea);
        float contact = smoothstep(-0.03, 0.31, vSculpt.x);
        diffuseColor.rgb *= (0.82 + 0.18 * contact) * (0.89 + 0.11 * openArea);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.64, 0.86, 1.0), 0.32 * translucency);
        relief *= 0.72;
      #else
        float translucency = smoothstep(0.04, 0.86, vSculpt.x) * smoothstep(0.0, 0.042, abs(vSculpt.z));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.60,0.82,1.0), 0.33 * translucency);
      #endif
    #endif
    #ifdef CREAM_HORN
      float t = clamp((vSculpt.y - 0.50) / 0.59, 0.0, 1.0);
      // Continuous diagonal cream bands, with no angular seam or tip singularity.
      float band = t + 0.39 * (vSculpt.x - 0.41) - 0.12 * (vSculpt.z + 0.1);
      float phase = 4.3 * band + 0.82 * band * band;
      float ridge = abs(fract(phase + 0.5) - 0.5);
      float aa = clamp(fwidth(phase), 0.01, 0.22);
      #ifdef POLISHED_CLAY
        float seam = (1.0 - smoothstep(0.0, 0.147 + aa, ridge)) * (1.0 - smoothstep(0.79, 0.97, t));
        diffuseColor.rgb *= mix(vec3(1.), vec3(0.978, 0.918, 0.853), seam);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1., 0.94, 0.81), 0.28 * t);
        relief = 0.18 * relief - 0.00083 * seam;
      #else
        float seam = (1.0 - smoothstep(0.02, 0.105 + aa, ridge)) * (1.0 - smoothstep(0.89, 0.975, t));
        diffuseColor.rgb *= mix(vec3(1.), vec3(0.95, 0.83, 0.71), seam);
        relief = 0.12 * relief - 0.0016 * seam;
      #endif
    #elif defined(WISH_HORN)
      float tip = smoothstep(0.64, 1.12, vSculpt.y);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0, 0.86, 0.54), 0.34 * tip);
      relief *= 0.24;
    #endif
  `).replace('#include <roughnessmap_fragment>', `
    #include <roughnessmap_fragment>
    #if !defined(CREAM_HORN) && !defined(WISH_HORN)
      roughnessFactor = clamp(roughnessFactor + 0.09 * clay + 0.12 * grain, 0.67, 0.88);
    #endif
  `).replace('#include <normal_fragment_maps>', `
    #include <normal_fragment_maps>
    vec3 dx = dFdx(-vViewPosition), dy = dFdy(-vViewPosition);
    vec3 tx = cross(dy, normal), ty = cross(normal, dx);
    float det = dot(dx, tx);
    normal = normalize(normal - (dFdx(relief) * tx + dFdy(relief) * ty) * sign(det) / max(abs(det), 1e-9));
  `)
}

const finishes = {
  body: {},
  horn: { CREAM_HORN: 1 },
  wishHorn: { WISH_HORN: 1 },
  wishFace: { WISH_FACE: 1 },
  face: { CLAY_FACE: 1 },
  muzzle: { CLAY_FACE: 1, SOFT_MUZZLE: 1 },
  smiling: { CLAY_FACE: 1, SOFT_MUZZLE: 1, SMILING_CHEEKS: 1 },
  rosySky: { ROSY_SKY: 1, SOFT_MUZZLE: 1 },
  rosyWish: { ROSY_WISH: 1 },
  mouth: { CLAY_MOUTH: 1 },
  tongue: { CLAY_TONGUE: 1 },
  ear: { THIN_SHELL: 1, EAR_CUP: 1 },
  wishEar: { THIN_SHELL: 1, EAR_CUP: 1 },
  wing: { THIN_SHELL: 1 },
  membrane: { THIN_SHELL: 1, CURVED_WING: 1 },
}
export type ClayPart = keyof typeof finishes

export function Fondant({ color, part, bounce = 0 }: { color: string; part: ClayPart; bounce?: number }) {
  const polished = useContext(Polished)
  const defines = useMemo(() => polished ? { ...finishes[part], POLISHED_CLAY: 1 } : finishes[part], [polished, part])
  return <meshStandardMaterial color={color} roughness={part === 'horn' || part === 'wishHorn' ? 0.57 : 0.79}
    vertexColors={part === 'wishEar'} emissive={color} emissiveIntensity={bounce}
    onBeforeCompile={fondant} defines={defines} />
}

// Keep the small softbox edges sharp even when the prefiltered cube map is
// sampled at a low resolution. The reflection direction moves with the camera.
const crystal: MeshStandardMaterial['onBeforeCompile'] = shader => {
  shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
    vec3 ray = (vec4(reflect(-geometryViewDir, geometryNormal), 0.0) * viewMatrix).xyz;
    float key = distance(ray, normalize(vec3(-3.6, 3.8, 5.0)));
    float pin = distance(ray, normalize(vec3(4.4, 3.4, 4.0)));
    float aa = clamp(0.52*fwidth(key), 0.001, 0.04);
    float pinAA = clamp(0.52*fwidth(pin), 0.001, 0.033);
    outgoingLight += vec3(1., 0.98, 0.96) * (1.0 - smoothstep(0.12-aa, 0.12+aa, key));
    outgoingLight += vec3(0.71, 0.88, 1.) * (1.0 - smoothstep(0.063-pinAA, 0.063+pinAA, pin));
    #include <opaque_fragment>
  `)
}

// Wish has separate moving inlays. Bake a gradient into each before morphing
// so its pupil keeps the original outline and the pigment travels with it.
export function shadeWishLens(shape: BufferGeometry, cx: number, cy: number, w: number, h: number, layer: 'iris' | 'pupil') {
  const pos = shape.getAttribute('position')
  const pigment = new Float32BufferAttribute(new Float32Array(pos.count * 3), 3)
  for (let i = 0; i < pos.count; i++) {
    const u = (pos.getX(i) - cx) / w, v = (pos.getY(i) - cy) / h
    const r = Math.hypot(u, v)
    const lower = MathUtils.smoothstep(-v, -0.36, 0.94)
    if (layer === 'iris') {
      const rim = 1 - 0.62 * MathUtils.smoothstep(r, 0.82, 1)
      const band = Math.exp(-(((r - 0.77) / 0.16) ** 2))
      const light = rim * (0.46 + lower * (0.67 + 0.41 * band))
      pigment.setXYZ(i, light, light * (0.88 + 0.24 * lower), light * 1.12)
    } else {
      const light = 0.59 + 0.42 * lower + 0.29 * r * r
      pigment.setXYZ(i, light, light, light * 1.08)
    }
  }
  shape.setAttribute('color', pigment)
}

// The pigment stays fixed inside the lens. Two reflected softboxes slide
// across it with the view, in the local frame of each mirrored eye.
const iceGlass = (gaze: Vector2): MeshStandardMaterial['onBeforeCompile'] => shader => {
  shader.uniforms.gaze = { value: gaze }
  const varyings = 'varying vec2 vIris; varying vec2 vGlint;\n'
  shader.vertexShader = varyings + shader.vertexShader.replace('#include <begin_vertex>', `
    #include <begin_vertex>
    vIris = uv;
    vec3 viewToEye = normalize(cameraPosition - (modelMatrix * vec4(position, 1.0)).xyz);
    vGlint = vec2(dot(viewToEye, normalize(modelMatrix[0].xyz)),
                  dot(viewToEye, normalize(modelMatrix[1].xyz))) * 0.52;
  `)
  shader.fragmentShader = 'uniform vec2 gaze;\n' + varyings + shader.fragmentShader.replace('#include <opaque_fragment>', `
    float radius = length(vIris);
    float lower = smoothstep(-0.18, 0.89, -vIris.y);
    float pupil = length(vIris - vec2(-0.055, 0.105) - gaze);
    float iris = smoothstep(0.48, 0.75, pupil);
    vec2 dir = vIris / max(radius, 0.001);
    float angle = atan(dir.y, dir.x + 0.0001);
    float fibres = (sin(59.0 * angle + 4.0 * radius) + 0.65 * sin(97.0 * angle - 7.0 * radius))
      * (1.0 - smoothstep(0.022, 0.094, fwidth(radius)));
    vec3 pigment = mix(vec3(0.033, 0.065, 0.16), vec3(0.076, 0.16, 0.33), lower);
    vec3 blue = mix(vec3(0.058, 0.116, 0.26), vec3(0.15, 0.55, 0.92), lower);
    pigment = mix(pigment, blue * (1.0 + 0.105 * fibres), iris);
    pigment = mix(pigment, vec3(0.032, 0.064, 0.135), smoothstep(0.81, 0.98, radius));
    pigment += vec3(0.12, 0.23, 0.30) * smoothstep(0.94, 1.0, radius) * lower;
    #ifdef CRYSTAL_IRIS
      float band = exp(-pow(abs(radius - 0.758) * 7.5, 2.0)) * iris;
      pigment *= 0.69 + 0.24 * lower + 0.07 * iris;
      pigment += vec3(0.06, 0.17, 0.23) * band * lower * (1.0 + 0.11 * fibres);
      float fresnel = pow(1.0 - saturate(dot(geometryNormal, geometryViewDir)), 3.0);
      outgoingLight = pigment + min(outgoingLight, vec3(1.55)) * (0.31 + 0.22 * fresnel)
        + vec3(0.065, 0.113, 0.16) * fresnel;
    #else
      outgoingLight = pigment + min(outgoingLight, vec3(1.0)) * 0.22;
    #endif

    vec2 q = vIris - vGlint;
    float mainSpot = length(q - vec2(-0.29, 0.397));
    float blur = clamp(0.55 * fwidth(mainSpot), 0.014, 0.12);
    float reflection = 1.0 - smoothstep(0.291 - blur, 0.291 + blur, mainSpot);
    vec2 strip = q - vec2(0.31, 0.42);
    float secondary = length(vec2(strip.x + 0.57 * strip.y, 0.64 * strip.y));
    outgoingLight += vec3(0.32, 0.42, 0.54) * (1.0 - smoothstep(0.075, 0.205, secondary));
    outgoingLight += vec3(0.094, 0.121, 0.16) * exp(-4.3 * mainSpot * mainSpot);
    outgoingLight = mix(outgoingLight, vec3(0.83, 0.91, 1.0), 0.94 * reflection);
    #include <opaque_fragment>
  `)
}

type EyeProps = {
  center: [number, number]
  radii: [number, number]
  surface: (x: number, y: number) => Point
  glass?: boolean | 'ice'
  smiling?: boolean
  followCheeks?: boolean
  expressiveSide?: number
}

function eyeLens(cx: number, cy: number, w: number, h: number, surface: EyeProps['surface'],
  glass: EyeProps['glass'], smiling: boolean, resting = false) {
  const data: number[] = []
  const ink = new Color('#0D1A3D')
  const pupil = new Color('#10264F')
  const blue = new Color('#3976C3')
  const aqua = new Color('#62D9FF')
  const pigment = new Color()
  const rows = glass ? 64 : 44
  const lens = rings(rows, glass ? 160 : 112, (row, angle) => {
    const r = 1 - row / rows
    const u = r * Math.cos(angle), v = r * Math.sin(angle)
    if (glass === 'ice') {
      data.push(u, v)
    } else {
      const fibres = 0.09 * Math.sin(49 * angle) + 0.06 * Math.cos(35 * angle + 9 * r)
      const pupilRadius = Math.hypot(u + 0.035, v - 0.13)
      pigment.copy(blue).lerp(aqua, Math.max(0, -v) ** 2)
        .multiplyScalar(0.66 - 0.39 * v + fibres)
        .lerp(pupil, 1 - MathUtils.smoothstep(pupilRadius, glass ? 0.58 : 0.54, glass ? 0.65 : 0.69))
        .lerp(ink, MathUtils.smoothstep(r, 0.79, 0.98))
      data.push(pigment.r, pigment.g, pigment.b)
    }
    // Lift just the lower rim where the cheek meets the lens. Keep the
    // pupil centre, upper arc and outer corners in their original positions.
    const lid = smiling ? lowerLidLift(u, v, resting) : 0
    const p = surface(cx + w * u, cy + h * (v + lid))
    p[2] += 0.002 + w * 0.55 * (Math.sqrt(1.15 - r * r) - Math.sqrt(0.15))
    return p
  })
  if (glass === 'ice') lens.setAttribute('uv', new Float32BufferAttribute(data, 2))
  else lens.setAttribute('color', new Float32BufferAttribute(data, 3))
  return lens
}

export function ResinEye({ center: [cx, cy], radii: [w, h], surface, glass, smiling = false, followCheeks = false, expressiveSide }: EyeProps) {
  const polished = useContext(Polished)
  const motion = useExpressionMotion()
  const gaze = useMemo(() => new Vector2(), [])
  const finish = useMemo(() => iceGlass(gaze), [gaze])
  useFrame(() => {
    if (!motion || !expressiveSide) return void gaze.set(0, 0)
    const { gazeX, gazeY, focus } = motion.current
    gaze.set(gazeX * expressiveSide - 0.05 * focus, gazeY)
  })
  const lens = useMemo(() => {
    const shape = eyeLens(cx, cy, w, h, surface, glass, smiling)
    if (followCheeks) withRestingTarget(shape, eyeLens(cx, cy, w, h, restingFace, glass, smiling, true))
    if (expressiveSide) prepareFace(shape, 'sky', 'eye')
    return shape
  }, [cx, cy, w, h, surface, glass, smiling, followCheeks, expressiveSide])
  useEffect(() => () => lens.dispose(), [lens])
  return (
    <mesh geometry={lens}>
      {glass === 'ice'
        ? <meshPhysicalMaterial key="ice" color="#152851" roughness={polished ? 0.06 : 0.075} clearcoat={1}
            defines={{ STANDARD: '', PHYSICAL: '', ...(polished ? { CRYSTAL_IRIS: 1 } : {}) }}
            clearcoatRoughness={polished ? 0.028 : 0.04} ior={1.53} onBeforeCompile={finish} />
        : glass
        ? <meshPhysicalMaterial key="glass" vertexColors color="#ADCFFF" roughness={0.065} clearcoat={1}
            clearcoatRoughness={0.027} ior={1.62} onBeforeCompile={crystal} />
        : <meshPhysicalMaterial key="resin" vertexColors roughness={0.17} clearcoat={1} clearcoatRoughness={0.087} ior={1.51} />}
    </mesh>
  )
}
