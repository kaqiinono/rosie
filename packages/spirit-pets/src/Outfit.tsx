import { Relic } from './Relic'
import { isDecorated } from './decorations'
import type { PetId, Stage } from './growth'

export const slots = { head: '法宝', neck: '法阵', back: '灵气', effect: '技能' }
export type Outfit = Partial<Record<keyof typeof slots, string>>

export function withRelic(outfit: Outfit, slot: keyof Outfit, sku: string): Outfit {
  const next = { ...outfit, [slot]: sku }
  if (slot === 'neck') delete next.back
  if (slot === 'back') delete next.neck
  return next
}

// 2.1.0 stills are bottom-aligned in a 300-square view box.
// Forehead, collar, shoulder and relative scale, in order from Lv.1 to Lv.8.
type Anchor = [number,number,number,number,number,number,number]
const anchors: Record<PetId, Anchor[]> = {
  baize: [
    [84,129,146,259,227,174,1],[76,60,70,166,173,179,1],[82,123,147,242,213,154,1],
    [126,141,121,193,170,168,.59],[110,154,108,218,157,221,.61],[84,64,84,148,155,167,.73],
    [196,64,202,119,157,143,.61],[131,88,130,155,192,162,.68],
  ],
  qinglong: [
    [119,65,113,199,196,216,1.2],[141,65,155,179,219,208,1],[99,105,137,222,216,173,1],
    [144,52,137,142,181,188,.86],[133,93,103,201,203,197,.84],[134,63,96,114,82,144,.65],
    [122,62,164,136,226,91,.73],[109,51,77,106,116,153,.63],
  ],
  xuanwu: [
    [177,61,184,185,111,170,1],[143,75,156,193,71,182,1],[117,37,102,156,206,169,1],
    [114,76,102,198,223,200,1],[218,65,197,140,104,168,.68],[207,154,207,220,110,193,.64],
    [142,38,104,107,204,168,.65],[213,67,213,130,126,169,.6],
  ],
  unicorn: [
    [120,72,124,213,205,226,1.1],[65,98,80,213,147,223,.83],[124,68,131,151,190,161,.77],
    [66,86,76,167,148,185,.83],[101,60,106,162,172,182,.88],[104,69,111,146,172,154,.68],
    [129,43,132,115,183,131,.69],[111,47,117,119,181,140,.65],
  ],
  suanni: [
    [196,74,207,189,110,193,1],[220,83,202,182,114,186,1],[230,119,258,216,87,186,.83],
    [213,197,160,270,93,208,.95],[98,129,165,223,223,121,.96],[208,181,165,251,74,198,.8],
    [228,25,230,101,149,163,.69],[204,47,204,136,121,165,.78],
  ],
  jiuweihu: [
    [94,125,129,242,220,175,1.1],[102,62,112,197,193,206,1.1],[161,79,163,226,245,219,1.1],
    [80,80,126,203,195,214,1],[110,64,124,189,208,208,1],[145,92,163,182,104,201,.82],
    [117,78,136,178,207,185,.83],[132,91,145,153,181,177,.67],
  ],
  pixiu: [
    [218,116,197,254,86,201,1.02],[190,88,174,197,97,208,.94],[192,102,174,207,101,208,.89],
    [204,57,197,171,104,202,.99],[218,161,187,262,105,174,.94],[219,94,197,195,98,145,.99],
    [205,130,184,225,85,180,.93],[187,103,168,180,105,179,.72],
  ],
}
// Shared by HTML, tree SVG and the touch target.
export function outfitInset(outfit?: Outfit) {
  if (isDecorated(outfit)) return 66 / 360
  return outfit && Object.entries(outfit).some(([slot,sku]) => slot !== 'effect' || !sku?.endsWith('_skill')) ? .1 : 0
}

export function headTarget(id: PetId, stage: Stage, outfit?: Outfit) {
  const [x, y, , , , , scale] = anchors[id][stage - 1]
  const inset = outfitInset(outfit)
  const unit = (1 - 2 * inset) / 300
  return {
    x: inset + x * unit,
    y: inset + (y + 28 * scale) * unit,
    radius: Math.max(0.16, 75 * scale * unit),
  }
}

// Portrait coordinates, before the outfit inset. Fade the motion out above the collar.
export function headRegion(id: PetId, stage: Stage) {
  // 乘鹤远游：朵朵的下巴紧挨前爪，左下方是鹤头。
  if (id === 'baize' && stage === 4) return { x: 92, y: 86, width: 76, height: 81, softness: 8 }
  const [x, y, , collar, , , scale] = anchors[id][stage - 1]
  const top = y - 96 * scale
  return {
    x: x - 78 * scale, y: top, width: 156 * scale,
    height: collar - 24 * scale - top, softness: 19 * scale,
  }
}

function Star({ x, y, scale = 1 }: { x: number; y: number; scale?: number }) {
  return <path transform={`translate(${x} ${y}) scale(${scale})`} fill="#ffcf45"
    d="M0 -18 6 -6 19 -5 10 4 12 17 0 11 -12 17 -10 4 -19 -5 -6 -6Z" />
}
function Bow({ pink = false }: { pink?: boolean }) {
  return <g fill={pink ? '#ff7b96' : '#54b4fb'}>
    <path d="M0 0 Q-51 -43 -39 -3 Q-52 39 0 8 Q51 39 39 -3 Q51 -43 0 0Z" />
    <circle cy="3" r="10" fill={pink ? '#ffcd47' : '#b1ecff'} />
  </g>
}

type LayerProps = { id: PetId; stage: Stage; outfit: Outfit }

export function RelicBackdrop({ id, stage, outfit }: LayerProps) {
  const [x] = anchors[id][stage-1]
  if (outfit.neck && outfit.neck === id + '_circle') {
    return <g transform="translate(-17 227) scale(1 .31)"><Relic sku={outfit.neck} size={334} /></g>
  }
  if (outfit.back && outfit.back === id + '_aura') {
    return <Relic sku={outfit.back} x={x >= 150 ? -26 : 144} y={-26} size={182} />
  }
  return null
}

export function OutfitLayers({ id, stage, outfit }: LayerProps) {
  const [x,y,n,m,b,c,s] = anchors[id][stage-1]
  const { head, neck, back, effect } = outfit
  if (Object.values(outfit).some(sku => sku?.startsWith(id + '_'))) {
    const size = Math.round(88 + 16*s)
    const bottom = Math.min(202,Math.max(110,y+48))
    return head ? <Relic sku={head} x={x >= 150 ? -24 : 324-size} y={bottom} size={size} /> : null
  }
  // Archived portraits still use the original artwork.
  return <g stroke="#693d32" strokeWidth="4" strokeLinejoin="round" strokeLinecap="round">
    <g transform={`translate(${b} ${c}) scale(${b > n ? s : -s} ${s})`}>
      {back === 'satchel' && <>
        <rect x="-17" y="-46" width="34" height="25" rx="10" fill="#ffb64a" />
        <rect x="-36" y="-34" width="72" height="78" rx="18" fill="#f57851" />
        <path d="M-36 -10 Q0 14 36 -10 V-21 Q36 -34 22 -34 H-22 Q-36 -34 -36 -21Z" fill="#fea43b" />
        <Star x={0} y={6} scale={.8} />
      </>}
      {back === 'wings' && <path fill="#e2f9ff" d="M-28 19 Q-40 -18 67 -61 Q69 -29 41 -16 Q71 -19 49 4 Q66 11 38 25 Q12 41 -28 19Z" />}
      {back === 'cape' && <><path fill="#fa5343" d="M-26 -42 Q19 -40 64 53 L29 42 14 56 -29 24Z" /><path fill="#ffd145" d="M-7 25 Q-24 8 0 -20 Q0 2 15 -1 Q31 33 -7 25Z" /></>}
    </g>
    <g transform={`translate(${n} ${m}) scale(${s})`}>
      {neck === 'bow' && <Bow />}
      {neck === 'scarf' && <path fill="#ff514f" d="M-50 -14 Q0 8 50 -14 L52 5 30 11 47 45 21 47 11 13 Q-20 16 -52 5Z" />}
      {neck === 'star_chain' && <><path stroke="#eca427" fill="none" strokeWidth="7" d="M-51 -10 Q0 30 51 -10" /><Star x={0} y={14} /></>}
    </g>
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      {head === 'ribbon' && <Bow pink />}
      {head === 'cap' && <><path fill="#ffda46" d="M-49 0 A49 43 0 0 1 49 0Z" /><rect fill="#ffab37" x="-58" y="-6" width="116" height="14" rx="7" /></>}
      {head === 'wizard' && <><path fill="#8661cd" d="M-41 -5 Q-16 -91 32 -64 L14 -51 40 -5 57 3 Q0 16 -57 3Z" /><Star x={-4} y={-20} scale={.72} /></>}
      {head === 'crown' && <><path fill="#ffce36" d="M-37 0 -48 -44 -19 -26 0 -54 19 -26 48 -44 37 0Z" /><circle cy="-17" r="7" fill="#f36469" /></>}
    </g>
    {effect === 'halo' && <ellipse cx={x} cy={y-(head ? 62 : 27)*s} rx={65*s} ry={12*s} fill="none" stroke="#ffc128" strokeWidth="8" />}
    {effect === 'sparkle' && <g className="spirit-glints"><Star x={24} y={70} /><Star x={275} y={202} /><Star x={225} y={16} scale={.77} /></g>}
    {effect === 'hearts' && <g className="spirit-glints" fill="#ff7b96">{['translate(24 63)','translate(279 182)','translate(235 29) scale(.7)'].map(t =>
      <path key={t} transform={t} d="M0 18 C-42 -9 -8 -27 0 -11 C8 -27 42 -9 0 18Z" />)}</g>}
    {effect === 'trail' && ['#fd6d76','#ffcb37','#50bd96','#759af5'].map((color,i) =>
      <path key={color} fill="none" stroke={color} strokeWidth="8" d={`M-6 ${227+i*8} q64 64 193 56`} />)}
  </g>
}
