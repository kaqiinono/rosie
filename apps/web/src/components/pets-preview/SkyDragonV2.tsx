import { createContext, useContext, useEffect, useMemo } from 'react'
import { Color, type BufferGeometry } from 'three'
import { Fondant, Polished, ResinEye, Vinyl, type ClayPart } from './DragonFinish'
import { roundSeatedArm } from './dragonLimbShape'
import { babyTones, type DragonDesign, type Posture } from './dragonDesign'
import { face, hasRoundedBody, originalWings, roundedFace, sculptBaby, smilingFace, softFace, softSmileFace, type BabyVersion } from './dragonGeometryV2'
import { posedTail, sculptSpines, tailSeats, transitionSkyTail } from './dragonSpines'
import { StanceMount, useStance } from './DragonStance'
import { prepareWing, relaxedWings } from './dragonWings'
import { useSeatedBelly } from './useSeatedBelly'
import { useDragonJoints } from './useDragonJoints'
import { LittleArms, StandingLegs, StandingTorso } from './StandingDragon'
import { BreathingPart, EarMotion, Eyelids, IdleTail, SmileRig, useExpressionMotion, WingRig } from './DragonIdle'
import { prepareFace } from './dragonFaceMotion'
import { PawMotion } from './PawMotion'
import type { Point } from './dragonGeometry'

type Parts = ReturnType<typeof sculptBaby>
type Palette = typeof babyTones[number]
const sides = [-1, 1] as const
const ToyFinish = createContext(false)

function Clay({ shape, color, at, size, rotation, part = 'body', bounce, name }: {
  shape?: BufferGeometry; color: string; at?: Point; size?: Point; rotation?: Point; part?: ClayPart; bounce?: number; name?: string
}) {
  const toy = useContext(ToyFinish)
  return (
    <mesh name={name} geometry={shape} position={at} scale={size} rotation={rotation} castShadow receiveShadow>
      {!shape && <sphereGeometry args={[1, 32, 24]} />}
      {toy ? <Fondant color={color} part={part} bounce={bounce} /> : <Vinyl color={color} />}
    </mesh>
  )
}

function BabyHead({ parts, colors, eyes, version, crown, spineColor, enhanced }: {
  parts: Parts; colors: Palette; eyes: number; version: BabyVersion; crown?: BufferGeometry; spineColor: string
  enhanced: boolean
}) {
  const toy = useContext(ToyFinish)
  const motion = useExpressionMotion()
  const rounded = hasRoundedBody(version)
  const expressive = version === 'smile' || rounded
  const soft = version === 'softJoy'
  const joyful = version === 'joy' || soft
  const surface = soft ? softSmileFace : joyful ? smilingFace : rounded ? roundedFace : expressive ? softFace : face
  const finish = enhanced && motion ? 'rosySky' : joyful ? 'smiling' : expressive ? 'muzzle' : 'face'
  const eyeScale = expressive ? eyes * 1.05 : eyes
  return (
    <>
      <Clay key={finish} shape={parts.head} color={colors.body} part={finish} />
      <Clay shape={parts.smile} color={expressive ? '#354E75' : '#313358'}
        part={soft ? 'mouth' : 'body'} bounce={soft ? 0.26 : expressive ? 0.41 : 0} />
      <Clay name="tongue" shape={parts.tongue} color={expressive ? '#F5ABC9' : '#EF9AB8'}
        part={soft ? 'tongue' : 'body'} bounce={soft ? 0.3 : expressive ? 0.46 : 0} />
      {crown ? <Clay shape={crown} color={spineColor} /> : (
        <>
          <Clay shape={parts.crest} at={[0, 0.568, 0.324]} rotation={[0.39, 0, 0.22]} color={colors.body} />
          <Clay shape={parts.crest} at={[0, 0.622, -0.02]} rotation={[-0.22, 0, 0]} color={colors.body} />
        </>
      )}
      {sides.map(side => (
        <group key={side} scale-x={side}>
          <EarMotion family="sky" side={side}>
            <Clay shape={parts.ear} at={[0.889, 0.317, -0.092]} rotation={[-0.09, -0.14, 0.527]} color={colors.body} part="ear" />
          </EarMotion>
          <Clay shape={parts.horn} color="#FFEBD3" part="horn" />
          <Clay shape={parts.crest} at={[0.72, -0.076, -0.178]} rotation={[0, 0, -1.97]}
            size={[0.67, 0.83, 0.68]} color={colors.body} />
          <Clay shape={parts.crest} at={[0.686, -0.237, -0.159]} rotation={[0, 0, -2.135]}
            size={[0.654, 0.78, 0.645]} color={colors.body} />
          <Clay shape={parts.crest} at={[0.625, -0.371, -0.138]} rotation={[0, 0, -2.254]}
            size={[0.54, 0.69, 0.54]} color={colors.body} />
          <ResinEye center={[0.364, -0.034]} radii={[0.131 * eyeScale, 0.14 * eyeScale]}
            surface={surface} glass={expressive ? 'ice' : toy} smiling={joyful} followCheeks={soft}
            expressiveSide={enhanced ? side : undefined} />
          {soft && <Eyelids family="sky" size={eyeScale} color={colors.body} surface={surface} enhanced={enhanced} />}
          {!toy && (
            <mesh geometry={parts.cheek}>
              <meshStandardMaterial color="#FFABC6" transparent opacity={0.55} depthWrite={false} />
            </mesh>
          )}
          {!expressive && <Clay shape={parts.nostril} color={colors.crest} />}
          <Clay shape={parts.fang} color={expressive ? '#FFF0EC' : '#FFF0FC'} bounce={soft ? 0.29 : expressive ? 0.43 : 0} />
        </group>
      ))}
    </>
  )
}

function SeatedLegs({ arm, colors, side }: { arm: BufferGeometry; colors: Palette; side: number }) {
  const polished = useContext(Polished)
  const toy = useContext(ToyFinish)
  return (
    <>
      <Clay name="hip" at={[0.563, 0.436, -0.101]} size={polished ? [0.376, 0.432, 0.405] : [0.36, 0.432, 0.39]}
        rotation={[0, 0, 0.444]} color={colors.body} />
      <group position={[0.757, 0.292, 0.298]} rotation={[-0.146, 0.096, -0.108]}>
        <Clay size={[0.297, 0.298, 0.282]} color={colors.body} />
        <Clay at={[0, -0.039, 0.249]} size={[0.171, 0.166, 0.056]} color={colors.body} />
        {[-1, 0, 1].map(i => (
          <Clay key={i} at={[0.143 * i, 0.19 - i * i * 0.054, 0.2]} rotation={[0, 0, -0.42 * i]}
            size={[0.073, 0.08, 0.057]} color={colors.body} />
        ))}
      </group>
      <PawMotion family="sky" side={side} arm={arm}
        material={toy ? <Fondant color={colors.body} part="body" /> : <Vinyl color={colors.body} />}>
        {[-1, 0, 1].map(i => (
          <Clay key={i} at={[0.221 + i * 0.135, 0.077, 0.709 - i * i * 0.044]}
            size={[0.075, 0.078, 0.085]} color={colors.body} />
        ))}
      </PawMotion>
    </>
  )
}

// Neck and wing sockets are in plate coordinates. The original head tilt
// and all facial meshes stay local to the neck for every posture.
const sockets: Record<Posture, { neck: Point; wing: Point; tail: Point }> = {
  sit: { neck: [0, 1.24, 0.035], wing: [0.359, 0.874, -0.233], tail: [0, 0, 0] },
  stand: { neck: [0, 1.283, 0.716], wing: [0.334, 1.241, -0.082], tail: [0, 0.284, -0.441] },
  biped: { neck: [0, 1.555, -0.05], wing: [0.359, 1.189, -0.318], tail: tailSeats.biped },
  ready: { neck: [0, 1.116, 0.925], wing: [0.327, 1.216, -0.085], tail: tailSeats.ready },
}

export default function SkyDragonV2({ design, version, relaxed, fullness = 100, posture = 'sit', blendJoints = false, enhanced = false }: {
  design: DragonDesign; version: BabyVersion; relaxed: boolean; fullness?: number; posture?: Posture; blendJoints?: boolean; enhanced?: boolean
}) {
  const toy = version !== 'baby'
  const polished = useContext(Polished)
  const parts = useMemo(() => {
    const shapes = sculptBaby(version, polished)
    if (polished) roundSeatedArm(shapes.foreleg, 'sky')
    if (enhanced) {
      prepareFace(shapes.head, 'sky', 'head')
      prepareFace(shapes.smile, 'sky', 'mouth')
    }
    return shapes
  }, [version, enhanced, polished])
  const belly = useSeatedBelly('sky', fullness, parts.torso, parts.belly, parts.foreleg)
  const stance = useStance()
  const joints = useDragonJoints(blendJoints, posture, belly.body, belly.arm, polished, stance ? 'sky' : undefined)
  const wings = useMemo(() => {
    const shapes = relaxed ? relaxedWings(polished) : originalWings()
    if (version === 'softJoy' && relaxed) {
      for (const shape of Object.values(shapes)) prepareWing(shape, 'sky', shape === shapes.wing)
    }
    return shapes
  }, [relaxed, version, polished])
  const rounded = hasRoundedBody(version)
  const spines = useMemo(() => rounded ? sculptSpines() : null, [rounded])
  const tail = useMemo(() => stance ? transitionSkyTail()
    : posture === 'biped' || posture === 'ready' ? posedTail(posture) : null, [posture, stance])
  useEffect(() => () => {
    tail?.skin.dispose()
    tail?.spines.dispose()
  }, [tail])
  useEffect(() => () => { for (const shape of Object.values(parts)) shape.dispose() }, [parts])
  useEffect(() => () => { for (const shape of Object.values(wings)) shape.dispose() }, [wings])
  useEffect(() => () => { if (spines) for (const shape of Object.values(spines)) shape.dispose() }, [spines])
  const colors = babyTones[design.tone]
  const spineColor = '#' + new Color(colors.body).lerp(new Color(colors.crest), 0.13).getHexString()
  const scale = design.head / 100
  const seat = sockets[posture]
  const ready = posture === 'ready'
  const standing = posture !== 'sit'
  const trunk = (
    <BreathingPart part="chest">
      <Clay shape={belly.body} color={colors.body} />
      <Clay shape={belly.bib} color="#D8D6F8" />
      {spines && <Clay shape={spines.back} color={spineColor} />}
    </BreathingPart>
  )
  return (
    <ToyFinish.Provider value={toy}>
      <group ref={joints}>
        {standing ? (
          <>
            <StandingTorso family="sky" posture={posture}>
              {trunk}
              {posture === 'biped' && <LittleArms family="sky" fullness={fullness} color={colors.body} enhanced={enhanced} polished={polished} />}
            </StandingTorso>
            <StandingLegs family="sky" posture={posture} color={colors.body} polished={polished} />
            {posture !== 'biped' && (
              <StanceMount part="collar" position={ready ? [0, 1.18, 0.661] : [0, 1.321, 0.46]} target={[0, 1.18, 0.661]}>
                <Clay size={[0.385, 0.435, 0.413]} color={colors.body} />
              </StanceMount>
            )}
          </>
        ) : (
          <>
            {trunk}
            {sides.map(side => (
              <group key={side} scale-x={side}>
                <SeatedLegs arm={belly.arm} colors={colors} side={enhanced ? side : 0} />
              </group>
            ))}
          </>
        )}
      </group>
      <StanceMount part="tail" position={seat.tail} target={sockets.ready.tail} scale={[1, 1, design.tail / 100]}>
        <IdleTail family="sky" posture={posture}>
          <Clay shape={tail?.skin ?? parts.tail} color={colors.body} />
          {spines && <Clay shape={tail?.spines ?? spines.tail} color={spineColor} />}
        </IdleTail>
      </StanceMount>
      {sides.map(side => (
        <group key={side} scale-x={side}>
          <StanceMount part="wing" side={side} position={seat.wing} target={sockets.ready.wing}
            rotation={[0.035, relaxed ? Math.PI / 12 : 0.13, ready ? Math.PI / 12 : 0]}
            scale={design.wings / 100}>
            <WingRig side={side}>
              <Clay key={relaxed ? 'membrane' : 'wing'} shape={wings.wing} color={colors.wing}
                part={relaxed ? 'membrane' : 'wing'} />
              <Clay name={side > 0 ? 'windWing' : undefined} shape={wings.leadingEdge} color={colors.body} />
              <Clay shape={wings.innerRib} color={colors.body} />
              <Clay shape={wings.outerRib} color={colors.body} />
            </WingRig>
          </StanceMount>
        </group>
      ))}
      {/* Pivot at the neck to keep the chin seated when resizing the head. */}
      <StanceMount part="head" position={seat.neck} target={sockets.ready.neck} scale={scale}>
        <BreathingPart part="head">
          <group position={[-0.026, 0.68, 0.045]} rotation={[-0.036, -0.142, 0.105]}>
            <SmileRig>
              <BabyHead parts={parts} colors={colors} eyes={design.eyes / 100} version={version} enhanced={enhanced}
                crown={spines?.crown} spineColor={spineColor} />
            </SmileRig>
          </group>
        </BreathingPart>
      </StanceMount>
    </ToyFinish.Provider>
  )
}
