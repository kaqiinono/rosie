import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Check, Trash2 } from '@rosie/ui'
import { Badge, IconButton, TextField } from '@rosie/ui/themes'
import { workErrors } from '@rosie/workbook'
import { MathFill, MathKeypad, type MathFillProps } from './MathFill'

export function MathWork(props:MathFillProps) {
  const {field,entry,locked,change,activate,next,active,question}=props
  const plan=field.work!
  const free=plan==='free'
  const [current,setCurrent]=useState(free?-1:0)
  const inputs=useRef<(HTMLInputElement|null)[]>([])
  const previous=!entry.work && entry.text && !free && !field.options
  const oldEquation=previous && /[=＝]/.test(entry.text)
  const rows=entry.work?.length?entry.work:[oldEquation?entry.text:'']
  const latest=useRef(rows)
  useLayoutEffect(()=>{latest.current=rows})
  const issues=locked && entry.work?workErrors(plan,rows):[]
  const title=free?'我的算式':field.options?'算出带的钱和要付的钱，再判断够不够。':field.label
  const selected=active && !locked?Math.min(current,rows.length-1):-1
  const expanded=selected>=0
  useEffect(()=>{
    if(!expanded) return
    function dismiss(event:MouseEvent) {
      if(!(event.target instanceof Element) ||
        event.target.closest('[data-math-keypad],input,button,textarea,select,a,[role="button"]')) return
      activate(false)
    }
    document.addEventListener('click',dismiss,true)
    return ()=>document.removeEventListener('click',dismiss,true)
  },[expanded,activate])
  function select(i:number) {
    setCurrent(i)
    activate(true)
    requestAnimationFrame(()=>{
      const input=inputs.current[i]
      input?.focus({preventScroll:true})
      input?.scrollIntoView({block:'nearest'})
    })
  }
  function save(work:string[]) {
    latest.current=work
    change({...entry,work,text:free||field.options?entry.text:work.at(-1)??''})
  }
  function write(i:number,text:string) {
    if(!locked && text.length<=46) save(rows.map((s,j)=>i===j?text:s))
  }
  if(locked && !entry.work) return <div>
    <strong>{field.label}</strong><p className="break-words">原作答　{entry.text}</p>
  </div>
  return <div className="space-y-2" onKeyDown={event=>{
    if(expanded && event.key==='Escape') activate(false)
  }}>
    {free && <MathFill {...props} field={{...field,work:undefined}} active={active && current===-1}
      activate={open=>{setCurrent(-1);activate(open)}} next={()=>select(0)}
      change={value=>change({...value,work:latest.current})}/>}
    <strong className="block text-base leading-relaxed">{title}</strong>
    {previous && !oldEquation && <p className="text-sm">上次填了 {entry.text}，这次请写出算法。</p>}
    {rows.map((text,i)=>{
      const highlight=selected===i
      const issue=issues[i]
      const tone=issue?'orange':locked?'teal':highlight?'amber':text?'blue':'gray'
      const pick=()=>{if(!locked){setCurrent(i);activate(true)}}
      return <div key={i} className="space-y-1">
        <div className="flex items-center gap-1">
          <TextField.Root ref={el=>{inputs.current[i]=el}} size="3" radius="large" color={tone}
            variant={highlight||locked||text?'soft':'surface'}
            className={'min-w-0 flex-1 scroll-mt-24 scroll-mb-80 '+(highlight?'outline-2 outline-offset-1 outline-amber-400':'')}
            style={{minHeight:50,fontSize:20,fontWeight:600}}
            aria-label={title+'，第'+(i+1)+'步'} aria-invalid={!!issue} placeholder="列式并选单位"
            readOnly={locked} inputMode="none" value={text} onClick={pick} onFocus={pick}
            onChange={e=>write(i,e.target.value)}>
            <TextField.Slot side="left">
              <Badge size="2" color={tone} variant={highlight?'solid':'soft'}>{i+1}</Badge>
            </TextField.Slot>
            {locked && !issue && <TextField.Slot side="right">
              <Check size={20} aria-hidden/><span className="sr-only">{free?'计算正确':'正确'}</span>
            </TextField.Slot>}
          </TextField.Root>
          {!locked && rows.length>1 && <IconButton type="button" size="3" variant="soft" radius="large" color="gray" data-soft-outline="none"
            className="min-h-11 min-w-11" aria-label={'删除第'+(i+1)+'步'}
            onClick={()=>{save(rows.filter((_,j)=>j!==i));select(Math.min(i,rows.length-2))}}>
            <Trash2 size={19} aria-hidden/>
          </IconButton>}
        </div>
        {issue && <p role="status" className="text-sm font-bold text-orange-800">{issue}</p>}
      </div>
    })}
    {expanded && <MathKeypad value={rows[selected]} question={question} equation needsUnit
      onChange={text=>write(selected,text)} close={()=>activate(false)}
      addRow={()=>{save([...rows,'']);select(rows.length)}}
      next={selected+1<rows.length?()=>select(selected+1):field.options?undefined:next}/>}
  </div>
}
