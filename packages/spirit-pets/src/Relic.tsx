import type { PetId } from './growth'
import { TalentArt } from './TalentArt'
import type { Outfit } from './Outfit'

const order: PetId[] = ['unicorn','qinglong','xuanwu','suanni','jiuweihu','baize','pixiu']
const rows = ['gem','treasure','aura','circle','skill']
const bounds = [0,225,430,623,828,1060]
const edges = [8,224,430,635,848,1050,1257,1480]
export const talents = {
  unicorn: ['星辰祝福','英语练习全对'],
  qinglong: ['妙笔生花','完成语文看拼写字'],
  xuanwu: ['玄武守护','完成数学练习挑战'],
  suanni: ['烈焰咆哮','口算连续答对 10 题'],
  jiuweihu: ['时光凝结','完成一次专注'],
  baize: ['万物通明','通过练习完成当天全部学科计划'],
  pixiu: ['点石成金','完成错题订正'],
} as const

// Use the transparent gutters in the atlas. The margins differ slightly by row.
export function Relic({ sku, size = 76, x = 0, y = 0 }: { sku: string; size?: number; x?: number; y?: number }) {
  const [pet, name] = sku.split('_')
  const col = order.indexOf(pet as PetId)
  const row = rows.indexOf(name)
  if (col < 0 || row < 0) return null
  const left = edges[col] + (row === 1 && col === 3 ? -7 : 0)
  const right = edges[col+1] - (row === 1 && col === 2 ? 7 : 0)
  return <svg aria-hidden x={x} y={y} width={size} height={size} overflow="hidden"
    viewBox={[left,bounds[row],right-left,bounds[row+1]-bounds[row]].join(' ')}>
    <image href="/pets/spirits/relics.png" width="1484" height="1060" preserveAspectRatio="none" />
  </svg>
}

export function Talent({ id, outfit, reduce }: { id: PetId; outfit?: Outfit; reduce?: boolean }) {
  if (!outfit?.effect || outfit.effect !== id + '_skill') return null
  return <span role="status" className="inline-flex items-center gap-2 font-bold text-amber-900">
    <span className="relative inline-grid size-20 shrink-0 place-items-center" aria-hidden>
      {!reduce && <TalentArt id={id} />}
      <span className={reduce ? undefined : 'spirit-talent spirit-talent-' + id}>
        <Relic sku={outfit.effect} size={48} />
      </span>
    </span>
    {talents[id][0]}
  </span>
}
