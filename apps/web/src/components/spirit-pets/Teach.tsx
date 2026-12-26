'use client'

import Link from 'next/link'
import { useRef, useState } from 'react'
import { useAuth } from '@rosie/core'
import { InlineHandwritingPad, PageShell, StickerCard, type HandwritingStroke } from '@rosie/ui'
import { Badge, Button, Checkbox, Progress, Spinner, TextArea, TextField } from '@rosie/ui/themes'
import { ids, SpiritSprite, type PetId } from '@rosie/spirit-pets'
import { useSpiritPets } from '@/hooks/useSpiritPets'
import { subjectNames, type Prompt, type Subject } from '@/lib/spirit-pets'
import { partners, profileFor, type SpiritModel } from './personal'
import { LessonPrompt } from './LessonPrompt'
import { spiritRequest } from './spiritRequest'

const modes = { guide: '一步步教', correct: '帮它改错', explain: '写一写、画一画' }
type Mode = keyof typeof modes
type Lesson = { id: string; total: number; position: number; finished: boolean; ok: boolean | null
  question: (Prompt & { guess?: string }) | null }
const subjects = Object.keys(subjectNames) as Subject[]
const steps = {
  calc: ['先看看运算符号和括号', '直接把数字加起来'],
  math: ['找出已知条件和要求的问题', '把题目中最大的数写下来'],
  english: ['读题，想想单词的意思和拼写', '只看单词的长度'],
  chinese: ['读一读这个字，想想声调', '只看这个字的笔画数'],
}
const suggested = (id: PetId) => subjects.find(key => partners[key] === id) ?? 'calc'

type Requested = { subject: Subject; key: string }

export function Teach({ initial, requested }: { initial?: PetId; requested?: Requested }) {
  const { user } = useAuth()
  const model = useSpiritPets()
  const state = model.state
  const first = initial && state?.pets[initial] ? initial : state?.companion ?? ids.find(id => state?.pets[id])
  return <PageShell title="教教我的灵宠" backHref="/spirit-pets" tone="mint"
    subtitle="用学过的题当小老师，作品会收入成长相册。">
    {!user || !state ? model.error ? <Button onClick={() => void model.refresh()}>重新读取伙伴</Button> : <Spinner /> :
      !first ? <Button asChild><Link href="/spirit-pets">先领养一位伙伴</Link></Button> :
      <Classroom key={user.id + ':' + requested?.key} requested={requested} owner={user.id} initial={first} model={model} />}
  </PageShell>
}

function Classroom({ owner, initial, model, requested }: { requested?: Requested; owner: string; initial: PetId; model: SpiritModel }) {
  const [pet,setPet] = useState(initial)
  const [subject,setSubject] = useState<Subject>(requested?.subject ?? suggested(initial))
  const [specific,setSpecific] = useState(!!requested)
  const target = specific && requested?.subject === subject ? requested.key : undefined
  const [mode,setMode] = useState<Mode>('guide')
  const [count,setCount] = useState(1)
  const [mistakes,setMistakes] = useState(false)
  const [lesson,setLesson] = useState<Lesson>()
  const [busy,setBusy] = useState(false)
  const ongoing = useRef(false)
  const [error,setError] = useState('')
  const { nick, profile, stage } = profileFor(model.state,pet)
  const current = lesson?.question
  async function run(input: object) {
    if (ongoing.current) return
    ongoing.current = true
    setBusy(true)
    setError('')
    try {
      const result = await spiritRequest<Lesson>(owner,'teach',input)
      setLesson(result)
      if (result.ok === false) setError('我们再想一想。' + (result.question?.hint ?? ''))
      if (result.finished) void model.refresh()
    } catch (err) { setError(err instanceof Error ? err.message : '请稍后重试。') }
    finally { ongoing.current = false; setBusy(false) }
  }
  return <div className="mx-auto grid max-w-2xl gap-4">
    <StickerCard tone="mint" className="flex flex-wrap items-center gap-4">
      <SpiritSprite id={pet} stage={stage} outfit={profile?.outfit} size={106} />
      <div className="grid min-w-0 flex-1 basis-40 gap-2">
        <strong className="wrap-anywhere">{nick}</strong>
        <p role="status">{lesson?.finished ? '学会啦！谢谢你教我。' : current ?
          (lesson.position ? '上一题学会了！' : '') + (mode === 'correct' ? '我猜是「' + current.guess + '」，你能帮我改正吗？' :
            mode === 'guide' ? '先做哪一步呢？' : '你是怎么想的？写下来或画给我看吧。') :
          '今天你想教我什么呢？'}</p>
        {lesson && <><span>已教会 {lesson.position} / {lesson.total} 题</span>
          <Progress aria-label="教学进度" value={lesson.position} max={lesson.total} /></>}
      </div>
    </StickerCard>
    {!lesson ? <StickerCard className="grid gap-4">
      <h2 className="font-bold">选一位学生</h2>
      <div className="flex flex-wrap gap-2">{ids.filter(id => model.state?.pets[id]).map(id =>
        <Button key={id} disabled={busy} aria-pressed={id === pet} variant={pet === id ? 'solid' : 'soft'}
          onClick={() => { setPet(id); if (!target) setSubject(suggested(id)); setError('') }}>{profileFor(model.state,id).nick}</Button>)}</div>
      <h2 className="font-bold">教哪一科？</h2>
      <div className="flex flex-wrap gap-2">{subjects.map(s =>
        <Button key={s} disabled={busy} aria-pressed={s === subject} variant={s === subject ? 'solid' : 'soft'}
          onClick={() => { setSubject(s); setError('') }}>{subjectNames[s]}</Button>)}</div>
      {requested?.subject === subject && <label className="flex items-center gap-2">
        <Checkbox checked={specific} disabled={busy} onCheckedChange={v => { setSpecific(v === true); setError('') }} />
        {subject === 'chinese' ? '教刚才认读的字' : '教刚才做对的题'}
      </label>}
      {!target && <label className="flex items-center gap-2"><Checkbox checked={mistakes} disabled={busy}
        onCheckedChange={v => { setMistakes(v === true); setError('') }} />只教已经掌握的错题</label>}
      <h2 className="font-bold">怎么教？</h2>
      <div className="flex flex-wrap gap-2">{(Object.keys(modes) as Mode[]).map(m =>
        <Button key={m} disabled={busy} aria-pressed={m === mode} variant={mode === m ? 'solid' : 'soft'}
          onClick={() => setMode(m)}>{modes[m]}</Button>)}</div>
      {!target && <div className="flex flex-wrap items-center gap-2">最多 {[1,2,3].map(n =>
        <Button key={n} disabled={busy} aria-pressed={n === count} variant={n === count ? 'solid' : 'soft'}
          onClick={() => setCount(n)}>{n} 题</Button>)}</div>}
      <p className="text-text-secondary text-sm">避开待巩固和正在挑战的题目。教学不计分，不消耗挑战机会，不增加经验。</p>
      <Button size="4" loading={busy} disabled={busy || !profile}
        onClick={() => void run({ verb: 'start', pet, subject, count:target ? 1 : count, mode, mistakes:!target && mistakes, target })}>开始上课</Button>
    </StickerCard> : current ? <Exercise key={lesson.id + lesson.position} mode={mode} question={current}
      busy={busy} submit={work => void run({ verb: 'answer', id: lesson.id, slot: lesson.position, ...work })} /> :
      <StickerCard className="grid gap-3 text-center">
        <strong>教会了 {lesson.total} 道{subjectNames[subject]}题</strong>
        <p>作品已放进成长相册。累计教学 {model.state?.taught} 次。</p>
        <Button onClick={() => setLesson(undefined)}>再教一次</Button>
        <Button asChild variant="soft"><Link href="/spirit-pets">回到我的伙伴</Link></Button>
      </StickerCard>}
    {error && <p role="alert" className="text-red-800">{error}</p>}
  </div>
}

function Exercise({ question, mode, busy, submit }: {
  question: Prompt; mode: Mode; busy: boolean; submit: (work: object) => void
}) {
  const [answer,setAnswer] = useState('')
  const [note,setNote] = useState('')
  const [lines,setLines] = useState<readonly HandwritingStroke[]>([])
  const [drawing,setDrawing] = useState(false)
  const [choice,setChoice] = useState<number>()
  const guide = mode === 'guide'
  const order = question.prompt.length % 2 ? [0,1] : [1,0]
  const ready = (!guide || choice === 0) && !!answer.trim() && (mode !== 'explain' || !!note.trim() || !!lines.length)
  return <StickerCard className="grid gap-4">
    <Badge>{subjectNames[question.subject]} · {modes[mode]}</Badge>
    <LessonPrompt {...question} selection={answer} />
    {guide && <>
      <strong>第一步，选个方法</strong>
      {order.map(i => <Button key={i} size="3" disabled={busy} variant={choice === i ? 'solid' : 'soft'}
        onClick={() => setChoice(i)}>{steps[question.subject][i]}</Button>)}
      {choice === 1 && <p role="status">这个办法容易漏掉重要信息，换一个试试。</p>}
      {choice === 0 && <p role="status">明白啦！{question.hint}</p>}
    </>}
    {mode === 'explain' && <>
      <TextArea rows={3} aria-label="我的讲解" placeholder="我先……然后……" maxLength={240}
        value={note} disabled={busy} onChange={e => setNote(e.target.value)} />
      <InlineHandwritingPad label="画给伙伴看" canvasSize={{ width:400,height:200 }} fullWidth maxStrokes={60}
        readOnly={busy} strokes={lines} onDrawingChange={setDrawing} onChange={setLines} />
      <p className="text-text-secondary text-sm">文字和图画会保留在相册里，只核对下面的答案。</p>
    </>}
    {(!guide || choice === 0) && <>
      <strong>{guide ? '第二步，' : ''}告诉它正确答案</strong>
      {question.choices?.length ? question.choices.map(v =>
        <Button key={v} size="3" disabled={busy} style={{ height:'auto', minHeight:44, whiteSpace:'normal' }}
          variant={answer === v ? 'solid' : 'soft'} onClick={() => setAnswer(v)}>{v}</Button>) :
        <TextField.Root aria-label="正确答案" placeholder="写下答案" size="3" value={answer}
          maxLength={160} disabled={busy} onChange={e => setAnswer(e.target.value)} />}
      <Button disabled={!ready || busy || drawing} loading={busy} size="4" onClick={() => submit({
        answer, note: guide ? steps[question.subject][0] : note,
        lines: lines.map(line => line.length <= 256 ? line :
          Array.from({length:256},(_,i) => line[Math.round(i*(line.length-1)/255)])),
      })}>教给它</Button>
    </>}
  </StickerCard>
}
