import { LearningIcon } from '@rosie/ui'
import { mathReviewId } from '@rosie/workbook'
import { Picture } from './QuestionArt'

const pictures:Record<string,string>={
  length:'📏',animals:'🦉',groups:'🍓',share:'🍎',draw:'✏',mix:'🧩',exam:'📒',
}

const topics={
  map:<g>
    <path d="m5 16 17-6 20 7 17-6v39l-17 6-20-7-17 6Z" fill="#91dbbb"/>
    <path d="M22 10v39l20 7V17Z" fill="#ffe19b"/>
    <path d="m6 33 16-5 20 10 16-5M13 52l10-15 18 6 16-22" stroke="#fff9eb" strokeWidth="4"/>
    <path d="M49 32S37 20 37 14a12 12 0 0 1 24 0c0 6-12 18-12 18Z" fill="#fd8476"/>
    <circle cx="49" cy="14" r="4" fill="#fff5cc"/>
  </g>,
  grid:<g>
    {Array.from({length:8},(_,i)=><rect key={i} x={6+i%3*18} y={6+Math.floor(i/3)*18}
      width="15" height="15" rx="3" fill={i<6?'#84c3ff':'#ffce51'}/>)}
    <rect x="42" y="42" width="15" height="15" rx="3" strokeDasharray="3 4"/>
  </g>,
  facing:<g>
    <circle cx="32" cy="32" r="27" fill="#ffcb60"/>
    <circle cx="32" cy="32" r="21" fill="#fff8e8"/>
    <path d="m23 29 22-11-7 19Z" fill="#fa7769"/>
    <path d="M23 29 19 47l19-10Z" fill="#6aa8ff"/>
    <circle cx="31" cy="33" r="3" fill="#fff"/>
    <path d="M32 11v3m0 36v3M11 32h3m36 0h3"/>
  </g>,
  exchange:<g>
    <path d="M10 20Q25-1 47 12m-2-8 5 10-11 1M54 44Q39 65 17 52m2 8-5-10 11-1" strokeWidth="3.5"/>
    <circle cx="21" cy="33" r="15" fill="#ffb542"/>
    <circle cx="21" cy="33" r="9" fill="#ffda6f" stroke="#b16d32"/>
    <circle cx="42" cy="30" r="16" fill="#ffda6f"/>
    <path d="m36 22 6 7 6-7m-12 8h12m-12 5h12m-6-6v11" strokeWidth="3"/>
  </g>,
  shop:<g>
    <path d="M9 23h46v33H9Z" fill="#ffe4a2"/>
    <path d="M16 56V36h13v20m6-20h14v11H35Z" fill="#83d5da"/>
    <path d="M5 21 12 8h40l7 13v3q-5 10-13 2-7 8-14 0-7 8-14 0-8 8-13-2Z" fill="#ff8275"/>
    <path d="M18 26v-5l4-12h9l1 17q-7 8-14 0Zm28 0v-5L42 9h-9l-1 17q7 8 14 0Z" fill="#fff8ed"/>
    <path d="M5 21h54M25 46v2"/>
  </g>,
  report:<g>
    <rect x="10" y="9" width="44" height="49" rx="6" fill="#ffda78"/>
    <rect x="15" y="14" width="34" height="39" rx="2" fill="#fff9e8"/>
    <rect x="23" y="5" width="18" height="12" rx="4" fill="#79c9cd"/>
    <path d="M22 45v-8m10 8V33m10 12V26" stroke="#408193" strokeWidth="5"/>
    <path d="m21 30 8-6 4 3 10-7" strokeWidth="3"/>
  </g>,
}

export function MathTopicIcon({id,size=32}:{id:string;size?:number}) {
  const key=id.slice(id.startsWith(mathReviewId+'-')?mathReviewId.length+1:0).replace(/^v-/,'').split('-')[0]
  if(pictures[key]) return <Picture symbol={pictures[key]} size={size} decorative/>
  if(!(key in topics)) return <LearningIcon name="calculator" size={size}/>
  return <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden className="shrink-0"
    fill="none" stroke="#493b36" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round">
    {topics[key as keyof typeof topics]}
  </svg>
}
