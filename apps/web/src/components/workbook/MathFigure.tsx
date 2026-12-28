import { useState } from 'react'
import { AppDialog, StickerCard } from '@rosie/ui'
import { Button } from '@rosie/ui/themes'
import type { Page, ReviewFigure, ReviewQuestion } from '@rosie/workbook'

type Ruler = Extract<ReviewFigure,{kind:'ruler'}>
export const rulerSize = {width:1100,height:380}

export function RulerGuide({solution}:{solution?:Ruler}) {
  return <g fill="currentColor" pointerEvents="none">
    <path d="M50 245V70l80 40-80 40" fill="var(--red-9)" stroke="currentColor" strokeWidth="5"/>
    <path d="M50 245h1000" stroke="currentColor" strokeWidth="5"/>
    {Array.from({length:101},(_,i)=><path key={i} d={`M${50+10*i} 245v${i%10===0?48:i%5===0?30:18}`}
      stroke="currentColor" strokeWidth={i%10===0?4:2}/>)}
    {Array.from({length:11},(_,i)=><text key={i} x={50+100*i} y="348" fontSize="48" textAnchor="middle">{i}</text>)}
    <text x="878" y="54" fontSize="40">厘米</text>
    {solution && <g stroke="var(--teal-11)" strokeWidth="7" fill="none">
      {[solution.circle,solution.box,solution.triangle].map((n,i)=>
        <g key={i} transform={`translate(${50+n*100} 245)`}>
          <path d="M0 0v-76"/>
          {i===0 ? <circle cy="-112" r="36"/> : i===1 ? <rect x="-36" y="-148" width="72" height="72"/> :
            <path d="M-39 -76h78L0 -146Z"/>}
        </g>)}
    </g>}
  </g>
}

export function MathFigure({figure,solution=false,paper=false}:{figure?:ReviewFigure;solution?:boolean;paper?:boolean}) {
  if (!figure) return null
  switch (figure.kind) {
    case 'map':
      return <svg className="mx-auto w-full max-w-md" viewBox="0 0 360 215" role="img" aria-label="上北下南的路线图">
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
      </svg>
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
          <span className="text-3xl">{animal}</span><strong>{i+1}</strong>
        </div>)}</div>
    case 'packs':
      return <div className="flex flex-wrap justify-center gap-3">
        {Array.from({length:figure.count},(_,i)=><StickerCard key={i} size="sm" tone="paper" elevation="flat">
          <div className="grid gap-1 text-xl" style={{gridTemplateColumns:`repeat(${figure.size===4?2:3},1fr)`}}>
            {Array.from({length:figure.size},(_,j)=><span key={j}>{figure.icon}</span>)}
          </div>
        </StickerCard>)}
      </div>
    case 'prices':
      return <div className={paper?'grid grid-cols-2 gap-2':'grid gap-2 sm:grid-cols-2'}>
        {figure.goods.map(good=><StickerCard key={good} variant="soft" tone="paper" size="sm">{good}</StickerCard>)}
      </div>
    case 'ruler':
      return <svg className="w-full" viewBox="0 0 1100 380" role="img" aria-label={solution?'参考图':'厘米尺'}>
        <RulerGuide solution={solution?figure:undefined}/>
      </svg>
  }
}

export function MathSolution({q}:{q:ReviewQuestion}) {
  return <StickerCard tone="paper" variant="soft" className="space-y-2">
    <h3 className="font-bold">参考答案</h3>
    {q.figure?.kind==='ruler' && <MathFigure figure={q.figure} solution/>}
    {q.fields.map(f=><div key={f.label}>
      {!q.choices && <div className="text-sm text-text-secondary">{f.label}</div>}
      <strong>{f.answer} {q.choices?.['ABC'.indexOf(f.answer)]}</strong>
    </div>)}
    <p>{q.explanation}</p>
    <p className="text-orange-800">易错提醒 · {q.reminder}</p>
  </StickerCard>
}

export function MathPreview({page,questions}:{page:Page;questions:ReviewQuestion[]}) {
  const [open,setOpen] = useState(false)
  return <AppDialog presentation="bottom-drawer" title={page.group} open={open} onOpenChange={setOpen}
    trigger={<Button variant="soft">看题目和解析</Button>}>
    {open && <ol className="mx-auto max-w-2xl space-y-6">
      {questions.map((q,i)=><li key={i} className="space-y-3">
        <strong>{i+1}. {q.prompt}</strong><MathFigure figure={q.figure}/>
        {q.choices?.map((item,j)=><p key={j}>{'ABC'[j]}. {item}</p>)}
        <MathSolution q={q}/>
      </li>)}
    </ol>}
  </AppDialog>
}
