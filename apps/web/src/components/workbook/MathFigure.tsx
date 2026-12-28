import { useState } from 'react'
import { Picture, PictureRows, PriceItem } from './art/QuestionArt'
import { rulerTargets, type Ruler } from './math-ruler'
import { AppDialog, StickerCard } from '@rosie/ui'
import { Button } from '@rosie/ui/themes'
import type { Entry } from '../workbook-preview/practice'
import { referenceAnswer } from './math-attempt'
import { workExample, workSteps, type Diagram, type Page, type ReviewFigure, type ReviewQuestion } from '@rosie/workbook'

export function DiagramGuide({figure}: {figure:Diagram}) {
  return <g pointerEvents="none">
    {figure.balloons?.map((s,i)=><g key={i} transform={'translate('+(22+i%9*44)+' '+(i<9?21:76)+')'}
      stroke="#262626" strokeWidth="2" fill={'●★⬮'.includes(s)?'#262626':'white'}>
      {'★☆'.includes(s)?<path d="M0 -17L5 -5 18 -4 8 5 11 17 0 10 -11 17 -8 5 -18 -4 -5 -5Z"/>:
        <ellipse rx={'●○'.includes(s)?16:10} ry="17"/>}
    </g>)}
    {figure.paths?.map((d,i)=><path key={i} d={d} fill="none" stroke="var(--indigo-10)" strokeWidth="1.7" strokeLinejoin="round"/>)}
    {figure.labels?.map(([x,y,label],i)=><text key={i} x={x} y={y} fill="currentColor" textAnchor="middle"
      fontSize={label.length>=3?15:18}>{label}</text>)}
  </g>
}

export function MapGuide({figure}:{figure:Extract<ReviewFigure,{kind:'map'}>}) {
  return <g pointerEvents="none">
    <g stroke="var(--indigo-8)" strokeWidth="4">
      {[28,106,184].map(y=><path key={y} d={`M50 ${y}H270`}/>)}
      {[50,160,270].map(x=><path key={x} d={`M${x} 28V184`}/>)}
    </g>
    {figure.places.map((place,i)=><g key={place} transform={`translate(${50+i%3*110} ${28+Math.floor(i/3)*78})`}>
      <rect x="-38" y="-20" width="76" height="40" rx="12" fill="var(--indigo-2)" stroke="var(--indigo-9)" strokeWidth="2"/>
      <text y="7" textAnchor="middle" fontSize="20" fill="currentColor">{place}</text>
    </g>)}
    <text x="337" y="27" textAnchor="middle" fontSize="20" fill="currentColor">北</text>
    <path d="M337 82V39l-10 14m10-14 10 14" stroke="var(--red-10)" strokeWidth="4" fill="none"/>
  </g>
}

export const rulerSize = {width:1100,height:380}

export function RulerGuide({solution,origin=0,strip,hideNumbers}:{hideNumbers?:boolean;solution?:Ruler;origin?:number;strip?:[number,number]}) {
  return <g fill="currentColor" pointerEvents="none">
    {strip?<rect x={50+strip[0]*100} y="156" width={(strip[1]-strip[0])*100} height="89" fill="var(--orange-5)" stroke="currentColor" strokeWidth="4"/>:
      <path transform={'translate('+origin*100+' 0)'} d="M50 245V70l80 40-80 40" fill="var(--red-9)" stroke="currentColor" strokeWidth="5"/>}
    <path d="M50 245h1000" stroke="currentColor" strokeWidth="5"/>
    {Array.from({length:101},(_,i)=><path key={i} d={`M${50+10*i} 245v${i%10===0?48:i%5===0?30:18}`}
      stroke="currentColor" strokeWidth={i%10===0?4:2}/>)}
    {!hideNumbers && Array.from({length:11},(_,i)=><text key={i} x={50+100*i} y="348" fontSize="48" textAnchor="middle">{i}</text>)}
    <text x="878" y="54" fontSize="40">厘米</text>
    {solution && <RulerMarks marks={rulerTargets(solution)}/>}
  </g>
}

export function RulerMarks({marks,active,errors=[],select}:{
  marks:(number|null)[]; active?:number; errors?:number[]; select?:(i:number)=>void
}) {
  return <g strokeWidth="7" fill="none">
    {marks.map((n,i)=>n!==null && <g key={i} transform={`translate(${50+n*100} 245)`}
      stroke={errors.includes(i)?'var(--orange-11)':active===i?'var(--indigo-10)':'var(--teal-11)'}>
      <path d="M0 0v-76"/>
      {i===0 ? <circle cy="-112" r="36"/> : i===1 ? <rect x="-36" y="-148" width="72" height="72"/> :
        <path d="M-39 -76h78L0 -146Z"/>}
      {select && <rect x="-50" y="-180" width="100" height="180" fill="transparent" stroke="none"
        className="cursor-pointer" onClick={()=>select(i)}/>}
    </g>)}
  </g>
}

export function MathFigure({figure,solution=false,paper=false}:{figure?:ReviewFigure;solution?:boolean;paper?:boolean}) {
  if (!figure) return null
  switch (figure.kind) {
    case 'diagram':
      if (figure.rows) return <PictureRows rows={figure.rows}/>
      return <svg className="mx-auto w-full max-w-lg" role="img" aria-label="题目示意图"
        viewBox={'0 0 '+figure.width+' '+figure.height}><DiagramGuide figure={figure}/></svg>
    case 'map':
      return <svg className="mx-auto w-full max-w-md" viewBox="0 0 360 215" role="img" aria-label="上北下南的路线图">
        <MapGuide figure={figure}/>
      </svg>
    case 'strip':
      return <svg viewBox="0 0 1100 380" className="w-full" role="img" aria-label="直尺上的纸条"><RulerGuide strip={[figure.from,figure.to]}/></svg>
    case 'cells':
      return <svg className="mx-auto w-full max-w-xs" viewBox={'0 0 '+figure.cells[0].length*30+' '+figure.cells.length*30} role="img" aria-label="方格图">
        {figure.cells.map((row,y)=><g key={y}>{Array.from(row,(value,x)=>value==='1' &&
          <rect key={x} x={x*30+3} y={y*30+3} width="24" height="24" rx="3" stroke="var(--indigo-10)" strokeWidth="2" fill="var(--indigo-3)"/>)}</g>)}
      </svg>
    case 'panels':
      return <div className="grid grid-cols-3 gap-3">{figure.sets.map((cells,i)=>
        <div key={i} className="text-center">图{i+1}<MathFigure figure={{kind:'cells',cells}}/></div>)}</div>
    case 'grid':
      return <svg className="mx-auto w-full max-w-xs" viewBox={`0 0 ${figure.width*30} ${(figure.rows+1)*30}`}
        role="img" aria-label="方格图">
        {Array.from({length:figure.width*figure.rows+figure.tail},(_,i)=>
          <rect key={i} x={i%figure.width*30+3} y={Math.floor(i/figure.width)*30+3} width="24" height="24" rx="3"
            stroke="var(--indigo-10)" strokeWidth="2" fill="var(--indigo-3)"/>)}
      </svg>
    case 'animals':
      return <div className="grid grid-cols-5 gap-2">{figure.animals.map((animal,i)=>
        <div key={i} className="flex flex-col items-center gap-1">
          <Picture symbol={animal} size={40}/><strong>{i+1}</strong>
        </div>)}</div>
    case 'packs':
      return <div className="@container flex flex-wrap justify-center gap-2 sm:gap-3">
        {Array.from({length:figure.count},(_,i)=><StickerCard key={i} size="none" tone="paper" radius="md" elevation="flat">
          <div className="grid place-items-center gap-0.5 p-1.5 @md:gap-1 @md:p-2"
            style={{gridTemplateColumns:`repeat(${figure.size<=2?figure.size:figure.size===4?2:figure.size===8?4:3},1fr)`}}>
            {Array.from({length:figure.size},(_,j)=><span key={j} className="grid w-7 place-items-center @md:w-auto">
              <Picture symbol={figure.icon==='🥛'?'🧋':figure.icon} size={figure.count>4||figure.size>6?30:38}/>
            </span>)}
          </div>
        </StickerCard>)}
      </div>
    case 'prices':
      return <div className={paper?'grid grid-cols-2 gap-2':'grid grid-cols-2 gap-2 sm:grid-cols-4'}>
        {figure.goods.map(good=><StickerCard key={good} tone="paper" radius="md" size="sm" elevation="flat">
          <PriceItem good={good}/>
        </StickerCard>)}
      </div>
    case 'ruler':
      return <svg className="w-full" viewBox="0 0 1100 380" role="img" aria-label={solution?'参考图':'厘米尺'}>
        <RulerGuide origin={figure.origin} solution={solution?figure:undefined}/>
      </svg>
  }
}

type SolutionProps={q:ReviewQuestion;entries?:(Entry|undefined)[]}

export function FieldSolution({q,entries,i}:SolutionProps & {i:number}) {
  const f=q.fields[i]
  const answer=entries?referenceAnswer(q,entries,i):f.answer
  return <>
    {f.work && f.work!=='free' && workSteps(f.work[0]).map((s,j)=>
      <p key={j}>{s.label && s.label!==f.label && <span>{s.label}　</span>}<strong>{workExample(s)}</strong></p>)}
    {(!f.work || f.work==='free' || f.options) && <strong>{answer} {q.choices?.['ABCD'.indexOf(answer)]}</strong>}
  </>
}

export function MathSolution({q,entries}:SolutionProps) {
  return <StickerCard tone="paper" variant="soft" className="space-y-2">
    <h3 className="font-bold">参考答案</h3>
    {q.figure?.kind==='ruler' && <MathFigure figure={q.figure} solution/>}
    {q.fields.map((f,i)=><div key={i}>
      {!q.choices && <div className="text-sm text-text-secondary">{f.label}</div>}
      <FieldSolution q={q} entries={entries} i={i}/>
    </div>)}
    <p>{q.explanation}</p>
    {q.reminder && <p className="text-orange-800">易错提醒 · {q.reminder}</p>}
  </StickerCard>
}

export function MathPreview({page,questions}:{page:Page;questions:ReviewQuestion[]}) {
  const [open,setOpen] = useState(false)
  return <AppDialog presentation="bottom-drawer" title={page.group} open={open} onOpenChange={setOpen}
    trigger={<Button variant="soft">看题目和解析</Button>}>
    {open && <ol className="mx-auto max-w-2xl space-y-6">
      {questions.map((q,i)=><li key={i} className="space-y-3">
        <strong>{q.number??i+1}. {q.prompt}</strong><MathFigure figure={q.figure}/>
        {q.choices?.map((item,j)=><p key={j}>{'ABCD'[j]}. {item}</p>)}
        {q.fields.map((f,j)=>f.guide||f.options?<div key={j}>{f.label}　{f.options?.join('　')}<MathFigure figure={f.guide}/></div>:null)}
        <MathSolution q={q}/>
      </li>)}
    </ol>}
  </AppDialog>
}
