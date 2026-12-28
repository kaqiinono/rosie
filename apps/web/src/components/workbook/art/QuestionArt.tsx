import type { ReactNode } from 'react'
import { animals } from './Animals'
import { food } from './Food'
import { objects } from './Objects'
import { stationery } from './Stationery'

const pictures:Record<string,ReactNode>={
  ...animals,...objects,...food,...stationery,
  '🔴':<circle cx="32" cy="32" r="24" fill="#f65043"/>,
  '🔵':<circle cx="32" cy="32" r="24" fill="#4285ee"/>,
  '🟥':<rect x="9" y="9" width="46" height="46" rx="2" fill="#f65043"/>,
  '🟦':<rect x="9" y="9" width="46" height="46" rx="2" fill="#4285ee"/>,
  '○':<circle cx="32" cy="32" r="24" strokeWidth="4"/>,
  '☆':<path d="m32 5 8 17 19 3-14 14 3 19-16-9-16 9 3-19L5 25l19-3Z" fill="#ffda64" strokeWidth="3"/>,
}

const goods:Record<string,string>={
  毛笔:'🖌',铅笔:'✏',直尺:'📏',本子:'📒',画笔:'🖌',笔记本:'📒',文具盒:'笔袋',
  郁金香:'🌷',向日葵:'🌻',玫瑰:'🌹',花束:'💐',牛奶:'🥛',布丁:'🍮',蛋糕:'🍰',面包礼盒:'🥖',
  风筝:'🪁',气球:'🎈',悠悠球:'🪀',玩具车:'🚗',皮球:'⚽',风车:'🪅',拼图:'🧩',礼盒:'🎁',
  面包:'🍞',果汁:'🧃',冰淇淋:'🍦',油:'🫗',糖:'🍬',挂面:'🍜',大米:'🍚',
}

export function Picture({symbol,size=36,decorative=false}:{symbol:string;size?:number;decorative?:boolean}) {
  const key=symbol.replace(/\uFE0F/g,'')
  const art=pictures[goods[key]??key]
  if(!art) return decorative?null:<span>{symbol}</span>
  return <svg width={size} height={size} viewBox="0 0 64 64" className="inline-block h-auto max-w-full shrink-0 align-middle"
    role={decorative?undefined:'img'} aria-hidden={decorative || undefined} aria-label={decorative?undefined:symbol}
    fill="none" stroke="#493b36" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
    {art}
  </svg>
}

// Keep the printed spaces in aligned diagrams. Each symbol occupies exactly one slot.
function PictureLine({line}:{line:string}) {
  return <>{line.split(/(\p{Extended_Pictographic}\uFE0F?)/gu).map((part,i)=>
    i%2===1?<Picture key={i} symbol={part} size={30}/>:part)}</>
}

export function PictureRows({rows}:{rows:string[]}) {
  // Keep each stack, pair or bunch in its own column, including a short last group.
  const groups=rows.map(line=>line.trim().split(/\s+/).map(s=>Array.from(s.replace(/\uFE0F/g,''))))
  const visual=(row:string[][])=>row.every(group=>group.length && group.every(s=>/\p{Extended_Pictographic}/u.test(s) && pictures[s]))
  const labels=rows.length===2 && !visual(groups[1]) ? rows[1].trim().split(/\s+/) : []
  const diagram=labels.length?groups.slice(0,1):groups
  if(diagram.length && diagram.every(visual) && (!labels.length||labels.length===diagram[0].length)) {
    const columns=Math.max(...diagram.map(row=>row.length))
    const size=Math.max(...diagram.flat().map(group=>group.length))
    const layout={gridTemplateColumns:'repeat('+columns+', minmax(0, 1fr))'}
    return <div className="mx-auto grid gap-2 py-1" style={{maxWidth:columns*Math.max(58,size*38+12)}}>
      {diagram.map((row,i)=><div key={i} className="grid gap-2" style={layout}>
        {row.map((group,j)=><div key={j} className="grid place-items-center"
          style={{gridTemplateColumns:'repeat('+size+', minmax(0, 1fr))'}}>
          {group.map((s,k)=><Picture key={k} symbol={s} size={38}/>)}
        </div>)}
      </div>)}
      {!!labels.length && <div className="grid gap-2 text-center font-bold" style={layout}>
        {labels.map((label,i)=><span key={i}>{label}</span>)}
      </div>}
    </div>
  }
  return <div className="overflow-x-auto py-1">
    <div className="mx-auto w-max text-center font-mono text-lg leading-loose whitespace-pre">
      {rows.map((line,i)=><div key={i}><PictureLine line={line}/></div>)}
    </div>
  </div>
}

export function PriceItem({good}:{good:string}) {
  const [name,price]=good.split(/ · |　/)
  return <div className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1 sm:justify-start">
    <Picture symbol={name} size={38} decorative/>
    <div className="text-center sm:text-left">
      <strong className="block">{name}</strong>
      {price && <span className="text-sm font-bold text-[var(--teal-11)]">{price}</span>}
    </div>
  </div>
}
