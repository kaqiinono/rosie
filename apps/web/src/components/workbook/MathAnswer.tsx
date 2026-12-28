import { useEffect, useState } from 'react'
import { InlineHandwritingPad } from '@rosie/ui'
import { Badge, Button, TextArea, TextField } from '@rosie/ui/themes'
import type { ReviewField, ReviewQuestion } from '@rosie/workbook'
import type { Entry } from '../workbook-preview/practice'
import { Paddle } from '../workbook-preview/paddle'
import { MathFigure, RulerGuide, rulerSize } from './MathFigure'

const blank: Entry = {text:'',strokes:[]}
const size = {width:1400,height:400}

function Fill({field,entry,change,paddle,locked}:{field:ReviewField;entry:Entry;change:(entry:Entry)=>void;paddle:Paddle;locked:boolean}) {
  const [ink,setInk] = useState(!!entry.strokes.length)
  const [drawing,setDrawing] = useState(false)
  const [notice,setNotice] = useState('')
  const [job,setJob] = useState<AbortController>()
  useEffect(()=>()=>job?.abort(),[job])
  const open = field.kind==='open'
  const equation = field.kind==='equation'
  const limit = open ? 120 : 40
  function type(text:string) {
    setNotice('')
    change({...entry,text:text.slice(0,limit)})
  }
  async function read() {
    const request = new AbortController()
    setJob(request)
    const rows = await paddle.read([entry.strokes],true,request.signal)
    if (request.signal.aborted) return
    setJob(undefined)
    const text = rows.map(row=>row[0]?.text ?? '').join('').trim()
    if (text) type(text)
    setNotice(text ? '请核对识别结果，可以直接改字。' : '没有认清，请重写或直接输入。')
  }
  const placeholder = open ? '写出问题和解答' : equation ? (field.answer.includes('（')?'算式和单位':'写出完整算式') : '填一填'
  return <div className="space-y-2">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <strong>{field.label}</strong>
      {!locked && <Button size="2" color="indigo" variant="soft" aria-expanded={ink}
        disabled={drawing || !!job} onClick={()=>setInk(!ink)}>{ink?'收起手写':'手写'}</Button>}
    </div>
    {ink && <div className="space-y-2">
      <InlineHandwritingPad fullWidth crossGuides compactTools guide={<g/>} canvasSize={open?{width:1400,height:640}:size}
        label={field.label} readOnly={locked || !!job} onDrawingChange={setDrawing}
        strokes={entry.strokes} onChange={strokes=>{setNotice('');change({strokes,text:''})}}/>
      {!locked && <div className="flex flex-wrap items-center gap-2">
        <Button color="indigo" variant="soft" loading={!!job} disabled={drawing || !entry.strokes.length || !!job}
          onClick={()=>void read()}>识别笔迹</Button>
        <span className="text-sm" role="status">{notice || '写完这一栏再识别，重写会清空本栏文字。'}</span>
      </div>}
    </div>}
    {open ? <TextArea aria-label={field.label} value={entry.text} placeholder={placeholder} readOnly={locked || !!job}
      maxLength={limit} onChange={e=>type(e.target.value)}/> :
      <TextField.Root size="3" aria-label={field.label} value={entry.text} placeholder={placeholder}
        inputMode={/^\d+$/.test(field.answer)?'numeric':'text'} readOnly={locked || !!job}
        maxLength={limit} onChange={e=>type(e.target.value)}/>}
    {!locked && (open || equation) && <div className="flex flex-wrap gap-2">
      {['×','÷','＝','（','）'].map(char=><Button key={char} size="3" color="gray" variant="soft" disabled={!!job}
        onClick={()=>type(entry.text+char)}>{char}</Button>)}
    </div>}
  </div>
}

export function MathAnswer({q,entries,edit,choose,locked,paddle,errors}:{
  q:ReviewQuestion;entries:(Entry|undefined)[];edit:(entries:Record<number,Entry>)=>void
  choose:(letter:string)=>void;locked:boolean;paddle:Paddle;errors:number[]
}) {
  const values = entries.map(e=>e??blank)
  const [category,setCategory] = useState(0)
  const figure = q.figure
  if (figure?.kind==='ruler') {
    return <div className="space-y-2">
      <p className="text-sm text-text-secondary">用图中的尺子定位，直接在刻度线上方画图。</p>
      <InlineHandwritingPad fullWidth crossGuides compactTools guide={<RulerGuide/>} canvasSize={rulerSize}
        label="画图" strokes={values[0].strokes} readOnly={locked} onDrawingChange={()=>{}}
        onChange={strokes=>edit([{text:'',strokes}])}/>
    </div>
  }
  if (figure?.kind==='animals') {
    const selected = values.map(v=>v.text.split('、').filter(Boolean))
    return <div className="space-y-3">
      {!locked && <p className="text-sm">先选一类，再点动物。再点一次可以取消。</p>}
      <div className="flex flex-wrap gap-2">
        {q.fields.map((f,j)=><Button key={j} size="3" color="indigo" disabled={locked} aria-pressed={category===j}
          variant={category===j?'solid':'soft'} onClick={()=>setCategory(j)}>{f.label}</Button>)}
      </div>
      <div className="grid grid-cols-5 gap-2">
        {figure.animals.map((animal,i)=>{
          const n = String(i+1)
          const owner = selected.findIndex(list=>list.includes(n))
          return <div key={i} className="flex flex-col items-center gap-1">
            <span className="text-sm">{n}</span>
            <Button size="3" variant={owner===category?'solid':'soft'} color={owner<0?'gray':'indigo'}
              style={{paddingInline:4,width:'100%',maxWidth:64,minHeight:46}}
              aria-label={'编号'+n+animal} aria-pressed={owner===category} disabled={locked}
              onClick={()=>edit(selected.map((list,j)=>{
                const next = list.filter(value=>value!==n)
                if (j===category && owner!==category) next.push(n)
                return {text:next.sort((a,b)=>Number(a)-Number(b)).join('、'),strokes:[]}
              }))}><span className="text-2xl">{animal}</span></Button>
            <span className="text-xs">{owner<0?'未分':q.fields[owner].label.slice(0,2)}</span>
          </div>
        })}
      </div>
      {q.fields.map((f,i)=><p key={i}>{f.label}　{values[i].text || '—'} {errors.includes(i) && <Badge color="orange">再看看</Badge>}</p>)}
    </div>
  }
  return <div className="space-y-4">
    <MathFigure figure={figure}/>
    {q.choices ? <div className="grid gap-3">{q.choices.map((text,i)=>{
      const letter = 'ABC'[i]
      const active = values[0].text===letter
      return <Button key={letter} size="3" color={active?'indigo':'gray'} variant={active?'solid':'soft'}
        aria-pressed={active} disabled={locked && !active} style={{whiteSpace:'normal',height:'auto',minHeight:48,paddingBlock:10,justifyContent:'start',textAlign:'left'}}
        onClick={()=>{if (!locked) choose(letter)}}>{letter}. {text}</Button>
    })}</div> : q.fields.map((field,j)=><div key={j} className="space-y-1">
      <Fill field={field} entry={values[j]} locked={locked} paddle={paddle}
        change={value=>edit({[j]:value})}/>
      {errors.includes(j) && <Badge color="orange">这一栏再想想</Badge>}
    </div>)}
  </div>
}
