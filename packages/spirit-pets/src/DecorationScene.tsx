'use client'

import { useState } from 'react'
import { DecorationParticles } from './DecorationParticles'
import { decorationGroups, decorationSelection } from './decorations'
import type { PetId, Stage } from './growth'
import { asset } from './media'
import { headTarget, type Outfit } from './Outfit'
import './decoration-scene.css'

type Scene = ReturnType<typeof decorationSelection>
type Pose = { id: PetId; stage: Stage }
type Box = readonly [number, number, number, number]
const sheets = {
  grounds: [2172, 724],
  backgrounds: [1536, 1024],
  friends: [1254, 1254],
} as const

// Tight crops keep the next illustration out of the viewport, including on small badges.
function Piece({ sheet, box, x, y, width }: {
  sheet: keyof typeof sheets; box: Box; x: number; y: number; width: number
}) {
  const [w, h] = sheets[sheet]
  return <svg x={x} y={y} width={width} height={width * box[3] / box[2]}
    overflow="hidden" viewBox={box.join(' ')} preserveAspectRatio="none">
    <image href={'/pets/spirits/decorations/' + sheet + '.png'} width={w} height={h} />
  </svg>
}

const backgrounds = {
  moon: { box: [170, 8, 444, 502], x: 23, y: 20, width: 164 },
  rainbow: { box: [768, 52, 732, 414], x: 7, y: 31, width: 346 },
  bamboo: { box: [0, 512, 732, 504], x: 9, y: 27, width: 342 },
  peach: { box: [754, 512, 782, 428], x: 12, y: 9, width: 337 },
} as const

function Backdrop({ background, ground }: Scene) {
  const tile = decorationGroups[0].items.findIndex(([key]) => key === ground)
  return <>
    {background && <g opacity={background === 'bamboo' ? .74 : .92}>
      <Piece sheet="backgrounds" {...backgrounds[background]} />
    </g>}
    {tile >= 0 && <Piece sheet="grounds" x={44} y={207} width={272}
      box={[tile % 2 * 1086, tile >= 2 ? 362 : 0, 1086, 362]} />}
    <ellipse cx="180" cy="258" rx="81" ry="10" fill="#795d46" opacity=".12" />
  </>
}

function Ornaments({ id, stage, scene, paused }: Pose & { scene: Scene; paused: boolean }) {
  const { friend, orbit, background } = scene
  const tile = decorationGroups[3].items.findIndex(([key]) => key === friend)
  const left = background === 'peach' || (background !== 'moon' && headTarget(id, stage).x > .5)
  return <>
    {orbit && <DecorationParticles kind={orbit} paused={paused} />}
    {tile >= 0 && <g transform={left ? 'translate(78 66) scale(-1 1)' : 'translate(282 66)'}>
      <g className={paused ? undefined : 'spirit-decoration-friend'}>
        <Piece sheet="friends" x={0} y={0} width={78}
          box={[tile % 2 * 627, tile >= 2 ? 627 : 0, 627, 627]} />
      </g>
    </g>}
  </>
}

// Sprite layers use the pet's 300-square artwork as their coordinate system.
// The same artwork occupies (66, 36) to (294, 264) on the wider fitting stage.
export function decorationLayers(id: PetId, stage: Stage, outfit: Outfit, paused: boolean) {
  const scene = decorationSelection(outfit)
  const transform = 'scale(' + 300 / 228 + ') translate(-66 -36)'
  return {
    backdrop: <g transform={transform}><Backdrop {...scene} /></g>,
    layers: <g transform={transform}><Ornaments id={id} stage={stage} scene={scene} paused={paused} /></g>,
  }
}

export function DecorationScene({ id, stage, outfit, paused }: Pose & { outfit: Outfit; paused: boolean }) {
  const { art, still, thumb } = asset(id, stage)
  const [failed, setFailed] = useState('')
  const source = failed === still ? thumb : failed === art ? still : art
  const scene = decorationSelection(outfit)
  return (
    <svg aria-hidden="true" viewBox="0 0 360 300" className="block w-full" pointerEvents="none">
      <Backdrop {...scene} />
      <image x="66" y="36" width="228" height="228" href={source}
        preserveAspectRatio="xMidYMax meet" onError={() => { if (source !== thumb) setFailed(source) }} />
      <Ornaments id={id} stage={stage} scene={scene} paused={paused} />
    </svg>
  )
}
