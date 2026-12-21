import { createContext, useContext, useEffect, useMemo } from 'react'
import { SphereGeometry, type BufferGeometry } from 'three'
import { detail, skyTones, type DragonDesign, type Posture } from './dragonDesign'
import {
  bodyGeometry, cutStar, headGeometry, heartGeometry, inlay, onFace, starGeometry, sweep, wingGeometry, type Point,
} from './dragonGeometry'
import { Fondant, Polished, ResinEye, shadeWishLens, Vinyl, type ClayPart } from './DragonFinish'
import { roundSeatedArm } from './dragonLimbShape'
import { cupEar, seatOnFace, smilePath, softenWishMuzzle, wishFace, wishHead } from './starDragonHead'
import { useSeatedBelly } from './useSeatedBelly'
import { useDragonJoints } from './useDragonJoints'
import { LittleArms, StandingLegs, StandingTorso } from './StandingDragon'
import { sculptWishTail, transitionWishTail, wishStandTail } from './wishTail'
import { StanceMount, useStance } from './DragonStance'
import { BreathingPart, EarMotion, Eyelids, IdleTail, SmileRig, useExpressionMotion, WingRig } from './DragonIdle'
import { prepareFace } from './dragonFaceMotion'
import { PawMotion } from './PawMotion'
import { prepareWing } from './dragonWings'

const Refined = createContext(false)
const refinedFace = (x: number, y: number) => onFace(x, y, 0, true)

// +Y is up, +Z is the snout. Both sides share a single set of sculpted parts.
function sculpt(refined: boolean, wish?: Palette, softMuzzle = false, enhanced = false, polished = false, canFeed = false) {
  const face = refined ? refinedFace : onFace
  const parts = {
    head: wish ? wishHead(polished) : headGeometry(refined),
    body: bodyGeometry(),
    bib: new SphereGeometry(1, 32, 20).scale(0.472, 0.666, 0.245).translate(0, 0.751, 0.414),
    wing: wingGeometry(polished),
    heart: heartGeometry(),
    star: starGeometry(),
    horn: sweep([
      [0.49, 0.54, -0.1], [0.55, 0.8, -0.15], [0.62, 0.98, -0.27], [0.62, 1.12, -0.42],
    ], [0.16, 0.176, 0.145, 0.105, 0.066, 0], wish ? 72 : 36, wish ? 48 : 24),
    ear: sweep([
      [0.75, 0.22, -0.14], [0.99, 0.33, -0.19], [1.16, 0.49, -0.24], [1.23, 0.66, -0.31],
    ], [0.12, 0.213, 0.21, 0.167, 0.111, 0], wish ? 72 : 32, wish ? 64 : 24),
    blush: inlay(0.644, -0.202, 0.127, 0.062, (_, __, r) => 0.008 + 0.013 * (1 - r * r)),
    nostril: inlay(0.117, -0.208, 0.031, 0.024, () => 0.007, refined),
    smile: sweep(smilePath(face), [0.015, 0.016, 0.016, 0.015, 0], wish ? 72 : 24, wish ? 24 : 10),
    brow: sweep([
      onFace(0.325, 0.311), onFace(0.405, 0.34), onFace(0.505, 0.319),
    ], [0, 0.023, 0.026, 0.02, 0], 20, 10),
    arm: sweep([
      [0.44, 1.12, 0.12], [0.538, 0.89, 0.32], [0.468, 0.56, 0.532], [0.333, 0.22, 0.66],
    ], [0.105, 0.186, 0.192, 0.188, 0.167, 0.144], 36, 24),
    wingEdge: sweep([
      [0, 0, 0], [0.2, 0.34, 0], [0.52, 0.609, 0], [0.84, 0.749, 0], [1.046, 0.8, 0],
    ], [0.113, 0.089, 0.083, 0.072, 0.056, 0], 40, polished ? 28 : 16, polished),
    wingRib: sweep([
      [0.542, 0.62, 0.028], [0.569, 0.361, 0.03], [0.708, -0.061, 0.028],
    ], [0.041, 0.033, 0.027, 0], 24, polished ? 20 : 12, polished),
    tail: wishStandTail(),
  }
  if (wish) {
    if (polished) roundSeatedArm(parts.arm, 'wish')
    seatOnFace(parts.smile, 0.47, -0.002)
    seatOnFace(parts.nostril, 0.55)
    if (softMuzzle) {
      softenWishMuzzle(parts.head, parts.nostril, parts.smile)
      for (const shape of [parts.wing, parts.wingEdge, parts.wingRib]) prepareWing(shape, 'wish')
    }
    seatOnFace(parts.blush, 0.45)
    seatOnFace(parts.brow)
    if (enhanced) {
      prepareFace(parts.head, 'wish', 'head', canFeed)
      prepareFace(parts.smile, 'wish', 'mouth', canFeed)
    }
    cupEar(parts.ear, wish.crest, wish.wing)
  }
  return parts
}

// The pupil and catchlights sit on the same curved lens, including at the
// largest eye setting. Keep the reflections on the light side for both eyes.
function sculptEye(size: number, side: number, wish: boolean, enhanced: boolean, polished: boolean) {
  const x = 0.442
  const y = 0.039
  const w = 0.166 * size
  const h = 0.211 * size
  const lens = (u: number, v: number) => 0.012 + 0.06 * (1 - ((u - x) / w) ** 2 - ((v - y) / h) ** 2)
  const pupil = (dx = 0, dy = 0) => inlay(x + w * (dx - 0.045), y + h * (dy + 0.12),
    w * 0.76, h * 0.77, (u, v) => lens(u, v) + 0.008)
  const eye = {
    outline: inlay(x, y, w, h, lens),
    iris: inlay(x, y - h * 0.17, w * 0.865, h * 0.77, (u, v) => lens(u, v) + 0.004),
    pupil: pupil(),
    catchlight: inlay(x - side * w * 0.28, y + h * 0.39, w * 0.27, h * 0.226, (u, v) => lens(u, v) + 0.013),
    glint: inlay(x + side * w * 0.41, y - h * 0.28, w * 0.124, h * 0.103, (u, v) => lens(u, v) + 0.013),
  }
  if (polished) {
    shadeWishLens(eye.iris, x, y - h * 0.17, w * 0.865, h * 0.77, 'iris')
    shadeWishLens(eye.pupil, x - w * 0.045, y + h * 0.12, w * 0.76, h * 0.77, 'pupil')
  }
  if (wish) for (const layer of Object.values(eye)) seatOnFace(layer, 1.24, -0.009)
  if (enhanced) {
    for (const layer of Object.values(eye)) prepareFace(layer, 'wish', 'eye')
    // Keep the glints fixed on the lens while the pupil follows its curvature.
    for (const axis of ['pupilX', 'pupilY']) {
      const target = seatOnFace(axis === 'pupilX' ? pupil(0.11, 0) : pupil(0, 0.12), 1.24, -0.009)
      const pos = target.getAttribute('position')
      pos.name = axis
      eye.pupil.morphAttributes.position!.push(pos)
      eye.pupil.morphAttributes.normal!.push(target.getAttribute('normal'))
    }
  }
  return eye
}

function useParts<T extends Record<string, BufferGeometry>>(parts: T) {
  // The meshes reference shared geometries via props, outside Fiber's declarative disposal.
  useEffect(() => () => { for (const part of Object.values(parts)) part.dispose() }, [parts])
  return parts
}

function Finish({ color, part = 'body' }: { color: string; part?: ClayPart }) {
  const refined = useContext(Refined)
  const polished = useContext(Polished)
  if (polished) return <Fondant color={color} part={part} />
  return refined ? <Vinyl color={color} /> : <meshStandardMaterial color={color} roughness={0.84} />
}

function Piece({ geometry, color, part }: { geometry: BufferGeometry; color: string; part?: ClayPart }) {
  return (
    <mesh geometry={geometry} castShadow receiveShadow>
      <Finish color={color} part={part} />
    </mesh>
  )
}

function Oval({ at, scale, rotation, color, name }: {
  at: Point; scale: Point; rotation?: Point; color: string; name?: string
}) {
  return (
    <mesh name={name} position={at} rotation={rotation} scale={scale} castShadow receiveShadow>
      <sphereGeometry args={[1, 32, 20]} />
      <Finish color={color} />
    </mesh>
  )
}

function Eye({ size, side, wish, enhanced }: { size: number; side: number; wish: boolean; enhanced: boolean }) {
  const polished = useContext(Polished)
  const eye = useParts(useMemo(() => sculptEye(size, side, wish, enhanced, polished), [size, side, wish, enhanced, polished]))
  function layer(geometry: BufferGeometry, color: string) {
    if (!wish) return <Piece geometry={geometry} color={color} />
    return (
      <mesh geometry={geometry}>
        <meshPhysicalMaterial color={color} vertexColors={geometry.hasAttribute('color')}
          roughness={polished ? 0.078 : 0.105} clearcoat={1} clearcoatRoughness={polished ? 0.032 : 0.045} ior={1.5} />
      </mesh>
    )
  }
  return (
    <>
      {layer(eye.outline, detail.ink)}
      {layer(eye.iris, '#399CC7')}
      {layer(eye.pupil, '#142C50')}
      <mesh geometry={eye.catchlight}><meshBasicMaterial color="white" /></mesh>
      <mesh geometry={eye.glint}><meshBasicMaterial color="white" /></mesh>
    </>
  )
}

type Parts = ReturnType<typeof sculpt>
type Palette = typeof skyTones[number]
const sides = [-1, 1] as const

function StarGem({ base }: { base: BufferGeometry }) {
  const crown = useMemo(() => cutStar(), [])
  useEffect(() => () => crown.dispose(), [crown])
  return (
    <>
      <mesh geometry={base} castShadow scale-z={1.6}>
        <meshStandardMaterial color="#E19725" metalness={0.52} roughness={0.34} />
      </mesh>
      <mesh geometry={crown} position-z={0.036} castShadow>
        <meshPhysicalMaterial color={detail.gold} metalness={0.38} roughness={0.21} clearcoat={0.7} />
      </mesh>
    </>
  )
}

function Head({ parts, colors, eyes, wish, enhanced }: {
  parts: Parts; colors: Palette; eyes: number; wish: boolean; enhanced: boolean
}) {
  const refined = useContext(Refined)
  const polished = useContext(Polished)
  const motion = useExpressionMotion()
  const rosy = enhanced && motion !== null
  const surface = wish ? wishFace : onFace
  return (
    <>
      {wish ? (
        <mesh geometry={parts.head} castShadow receiveShadow>
          <Fondant key={rosy ? 'rosy' : 'body'} color={colors.body} part={rosy ? 'rosyWish' : polished ? 'wishFace' : 'body'} />
        </mesh>
      ) : <Piece geometry={parts.head} color={colors.body} />}
      <group name="foreheadStar" position={surface(0, 0.47, wish ? 0.001 : 0.01)} rotation-x={-0.6} scale={0.132}>
        {refined || wish ? <StarGem base={parts.star} /> : <Piece geometry={parts.star} color={detail.gold} />}
      </group>
      {sides.map(side => (
        <group key={side} scale-x={side}>
          {wish ? (
            <>
              <mesh geometry={parts.horn} castShadow receiveShadow>
                {polished ? <Fondant part="wishHorn" color={detail.gold} />
                  : <meshPhysicalMaterial color={detail.gold} roughness={0.43} metalness={0.17} clearcoat={0.18} />}
              </mesh>
              <EarMotion family="wish" side={side}>
                <mesh geometry={parts.ear} castShadow receiveShadow>
                  <Fondant color="#FFFFFF" part="wishEar" />
                </mesh>
              </EarMotion>
            </>
          ) : (
            <>
              <Piece geometry={parts.horn} color={detail.gold} />
              <Piece geometry={parts.ear} color={colors.crest} />
              <Oval at={[1.027, 0.415, -0.035]} scale={[0.12, 0.232, 0.082]}
                rotation={[-0.31, 0, -0.8]} color={colors.wing} />
            </>
          )}
          {refined
            ? <ResinEye center={[0.442, 0.039]} radii={[0.166 * eyes, 0.211 * eyes]} surface={refinedFace} />
            : <Eye size={eyes} side={side} wish={wish} enhanced={enhanced} />}
          {wish && <Eyelids family="wish" size={eyes} color={colors.body} surface={wishFace} enhanced={enhanced} />}
          <Piece geometry={parts.brow} color={colors.crest} />
          {!rosy && <Piece geometry={parts.blush} color={detail.blush} />}
          {!polished && <Piece geometry={parts.nostril} color={detail.ink} />}
          <Piece geometry={parts.smile} color={detail.ink} />
          <Oval at={surface(0.735, -0.064)} scale={[0.035, 0.034, 0.035]} color={detail.cream} />
          <Oval at={surface(0.812, -0.111)} scale={[0.021, 0.021, 0.021]} color={detail.cream} />
        </group>
      ))}
      {/* A swept cloud crest continues down the back of the head. */}
      <Oval at={[0, 0.797, -0.138]} scale={[0.154, 0.204, 0.32]} rotation={[0.33, 0, 0]} color={colors.crest} />
      <Oval at={[0, 0.662, -0.48]} scale={[0.14, 0.181, 0.285]} rotation={[-0.64, 0, 0]} color={colors.crest} />
      <Oval at={[0, 0.39, -0.724]} scale={[0.117, 0.22, 0.138]} rotation={[-0.536, 0, 0]} color={colors.crest} />
    </>
  )
}

function Legs({ arm, colors, side }: { arm: BufferGeometry; colors: Palette; side: number }) {
  const polished = useContext(Polished)
  return (
    <>
      <Oval name="hip" at={[0.543, 0.409, -0.091]} scale={polished ? [0.348, 0.406, 0.435] : [0.332, 0.406, 0.42]} color={colors.body} />
      <Oval at={[0.705, 0.184, 0.21]} scale={[0.242, 0.186, 0.369]} rotation={[0, 0.25, 0]} color={colors.body} />
      <PawMotion family="wish" side={side} arm={arm} material={<Finish color={colors.body} />}>
        <Oval at={[0.33, 0.177, 0.694]} scale={[0.212, 0.18, 0.229]} color={colors.body} />
        {[-1, 0, 1].map(i => (
          <Oval key={i} at={[0.33 + i * 0.109, 0.095, 0.892 - i * i * 0.031]} scale={[0.052, 0.057, 0.072]} color={detail.cream} />
        ))}
      </PawMotion>
      {[-1, 0, 1].map(i => (
        <Oval key={i} at={[0.794 + i * 0.116, 0.098, 0.539 - i * i * 0.044 - i * 0.028]}
          scale={[0.056, 0.06, 0.078]} color={detail.cream} />
      ))}
    </>
  )
}

const sockets: Record<Posture, { head: Point; wing: Point; tail: Point }> = {
  sit: { head: [0, 2.026, 0.185], wing: [0.463, 0.935, -0.342], tail: [0, 0, 0] },
  stand: { head: [0, 2.026, 0.816], wing: [0.426, 1.307, -0.13], tail: [0, 0.164, -0.407] },
  biped: { head: [0, 2.376, 0.09], wing: [0.463, 1.285, -0.437], tail: [0, 0, 0] },
  ready: { head: [0, 1.934, 0.99], wing: [0.441, 1.305, -0.12], tail: [0, 0, 0] },
}

const tuftSeats: Point[] = [[0.297, 0.56, -0.967], [0.639, 0.386, -1.144], [0.938, 0.304, -1.135]]
const tuftSizes: Point[] = [[0.153, 0.194, 0.12], [0.144, 0.15, 0.105], [0.108, 0.115, 0.083]]

export default function SkyDragon({ design, refined = false, wish = false, fullness = 100, posture = 'sit',
  blendJoints = false, softMuzzle = false, enhanced = false, canFeed = false }: {
  design: DragonDesign; refined?: boolean; wish?: boolean; fullness?: number; posture?: Posture; blendJoints?: boolean; softMuzzle?: boolean
  enhanced?: boolean; canFeed?: boolean
}) {
  const colors = skyTones[design.tone]
  const lining = wish ? colors : undefined
  const polished = useContext(Polished)
  const parts = useParts(useMemo(() => sculpt(refined, lining, softMuzzle, enhanced, polished, canFeed),
    [refined, lining, softMuzzle, enhanced, polished, canFeed]))
  const belly = useSeatedBelly('wish', fullness, parts.body, parts.bib, parts.arm)
  const stance = useStance()
  const joints = useDragonJoints(blendJoints, posture, belly.body, belly.arm, polished, stance ? 'wish' : undefined)
  const tail = useMemo(() => stance ? transitionWishTail()
    : posture === 'biped' || posture === 'ready' ? sculptWishTail(posture) : null, [posture, stance])
  useEffect(() => () => tail?.skin.dispose(), [tail])
  const seat = sockets[posture]
  const standing = posture !== 'sit'
  const ready = posture === 'ready'
  const head = design.head / 100
  const headOffset = (head - 1) * 0.52
  const trunk = (
    <BreathingPart part="chest">
      <Piece geometry={belly.body} color={colors.body} />
      <Piece geometry={belly.bib} color={detail.cream} />
    </BreathingPart>
  )
  return (
    <Refined.Provider value={refined}>
      <group ref={joints}>
        {standing ? (
          <>
            <StandingTorso family="wish" posture={posture}>
              {trunk}
              {posture === 'biped' && <LittleArms family="wish" fullness={fullness} color={colors.body} enhanced={enhanced} polished={polished} />}
            </StandingTorso>
            <StandingLegs family="wish" posture={posture} color={colors.body} polished={polished} />
            {posture !== 'biped' && (
              <StanceMount part="collar" position={ready ? [0, 1.256, 0.664] : [0, 1.367, 0.477]} target={[0, 1.256, 0.664]}>
                <Oval at={[0, 0, 0]} scale={[0.437, 0.47, 0.432]} color={colors.body} />
              </StanceMount>
            )}
          </>
        ) : (
          <>
            {trunk}
            {sides.map(side => (
              <group key={side} scale-x={side}>
                <Legs arm={belly.arm} colors={colors} side={enhanced ? side : 0} />
              </group>
            ))}
          </>
        )}
      </group>
      <StanceMount part="head" position={[0, seat.head[1] + headOffset, seat.head[2]]}
        target={[0, sockets.ready.head[1] + headOffset, sockets.ready.head[2]]} scale={head}>
        <BreathingPart part="head">
          <SmileRig>
            <Head parts={parts} colors={colors} eyes={design.eyes / 100} wish={wish} enhanced={enhanced} />
          </SmileRig>
        </BreathingPart>
      </StanceMount>
      {sides.map(side => (
        <group key={side} scale-x={side}>
          <StanceMount part="wing" side={side} position={seat.wing} target={sockets.ready.wing}
            rotation={[0, 0.45, 0.076 + (ready ? Math.PI / 12 : 0)]} scale={design.wings / 100}>
            <WingRig side={side}>
              <Piece geometry={parts.wing} color={colors.wing} part="wing" />
              <Piece geometry={parts.wingEdge} color={colors.crest} />
              <Piece geometry={parts.wingRib} color={colors.crest} />
            </WingRig>
          </StanceMount>
        </group>
      ))}
      <StanceMount part="tail" position={seat.tail} target={sockets.ready.tail} scale={[design.tail / 100, 1, 1]}>
        <IdleTail family="wish" posture={posture}>
          <Piece geometry={tail?.skin ?? parts.tail} color={colors.body} />
          {tuftSeats.map((point, i) => (
            <StanceMount key={i} part="ornament" position={!stance && tail ? tail.tufts[i] : point} target={tail?.tufts[i]}>
              <Oval at={[0, 0, 0]} scale={tuftSizes[i]} color={colors.crest} />
            </StanceMount>
          ))}
          <StanceMount part="ornament" position={!stance && tail ? tail.heart : [1.443, 0.434, -0.51]} target={tail?.heart}
            rotation={ready ? [0.48, 0.72, -0.23] : [0.39, 0.34, -0.36]} turn={[0.48, 0.72, -0.23]}>
            <Piece geometry={parts.heart} color={detail.cream} />
          </StanceMount>
        </IdleTail>
      </StanceMount>
    </Refined.Provider>
  )
}
