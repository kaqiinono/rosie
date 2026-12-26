'use client'

import Link from 'next/link'
import dynamic from 'next/dynamic'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useAuth } from '@rosie/core'
import { PendingEvolution } from './Celebrations'
import { SpiritCompanion, SpiritSprite, Talent } from '@rosie/spirit-pets'
import { PageShell, StickerCard, usePracticePulse } from '@rosie/ui'
import { RichText } from '@rosie/ui/RichText'
import { Badge, Button, Progress, Spinner, TextField } from '@rosie/ui/themes'
import { useSpiritPets } from '@/hooks/useSpiritPets'
import { questionCounts, subjectNames, type Activity, type Prompt, type Subject } from '@/lib/spirit-pets'
import { spiritRequest } from '@/lib/spirit-pets/request'
import { profileFor } from './personal'

const ChallengeCalc = dynamic(() => import('@rosie/calc/components/ChallengeStage'), { loading: () => <Spinner /> })
const ChallengeMath = dynamic(() => import('./ChallengeMath'), { loading: () => <Spinner /> })

type Props = { mode: 'challenge' | 'review'; id?: string; subject?: string; target?: string }
const petPage = '/spirit-pets?pet=pixiu'
const subjects = Object.keys(subjectNames) as Subject[]
const colors = { calc: 'violet', math: 'sky', english: 'jade', chinese: 'orange' } as const

export function ActivitySession(props: Props) {
  const { user } = useAuth()
  return <PageShell title={props.mode === 'challenge' ? '每日挑战' : '错题巩固'} tone="mint" backHref={petPage}>
    {user && <Session key={JSON.stringify([user.id, props])} {...props} owner={user.id} />}
  </PageShell>
}

function Session({ owner, mode, id, subject, target }: Props & { owner: string }) {
  const model = useSpiritPets()
  const { state, error, refresh } = model
  const [run, setRun] = useState<Activity>()
  const { pulse,respond,reset } = usePracticePulse()
  const lastSlot = useRef('')
  const [answer, setAnswer] = useState('')
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')
  const [picking, setPicking] = useState(false)
  const [unavailable, setUnavailable] = useState<string[]>([])
  const pending = useRef(false)
  const opened = useRef('')
  const { profile, nick, stage, progress, meter } = profileFor(state, 'pixiu')
  const daily = state?.daily
  const current = run?.deck[run.position]
  const practice = daily?.finished || (run?.mode === 'challenge' && run.finished) || run?.mode === 'practice'

  const send = useCallback(async (request: { verb: string; [field: string]: unknown }) => {
    if (pending.current) return
    pending.current = true
    setBusy(true)
    setProblem('')
    try {
      const result = await spiritRequest<Activity>(owner, 'activity', request)
      if (request.verb === 'start') {
        reset()
        lastSlot.current = ''
      }
      if (request.verb === 'answer' && typeof request.slot === 'number') {
        const outcome = result.results[request.slot]
        const key = result.id + '/' + request.slot
        if (outcome && lastSlot.current !== key) {
          lastSlot.current = key
          respond(outcome.ok, result.mode === 'review' || outcome.helped)
        }
      }
      setRun(result)
      setPicking(false)
      if (request.verb !== 'hint' || request.slot !== result.position) setAnswer('')
      if (result.finished || result.position === 1) void refresh()
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : '进度没有确认，请重试。'
      if (message.includes('题目暂时不够') && typeof request.subject === 'string') {
        const name = request.subject
        setUnavailable(old => name === 'random' ? subjects : [...old, name])
      }
      setProblem(message)
      if (message.includes('题单已更新')) {
        await refresh()
        opened.current = ''
        setAnswer('')
        setRun(undefined)
        setPicking(false)
      }
    } finally {
      pending.current = false
      setBusy(false)
    }
  }, [owner, refresh, respond, reset])

  const resume = mode === 'review' ? id : daily?.id
  const start = useCallback(() => {
    if (resume) return send({ verb: 'resume', id: resume })
    if (mode === 'review') return send({ verb: 'start', mode, subject: subject ?? 'all', target })
  }, [resume, mode, subject, target, send])
  useEffect(() => {
    if (!state || run || picking || (mode === 'challenge' && !resume)) return
    const key = resume ?? 'review'
    if (opened.current === key) return
    opened.current = key
    void start()
  }, [mode, state, run, picking, resume, start])

  function choose(s: Subject | 'random') {
    void send({ verb: 'start', mode: 'challenge', subject: s })
  }
  function pickAgain() {
    setAnswer('')
    setProblem('')
    setPicking(true)
    setRun(undefined)
  }
  function submit(value: string) {
    if (!run || !value.trim() || busy) return
    void send({ verb: 'answer', id: run.id, slot: run.position, answer: value })
  }

  if (!state) return <StickerCard>{error ? <Button onClick={() => void refresh()}>重新读取进度</Button> : <Spinner />}</StickerCard>
  const choosing = !run && mode === 'challenge' && (picking || !resume)
  const slotKey = run && run.id + ':' + run.position
  const submitLabel = run && run.position + 1 === run.total ? '提交并看成绩' : '提交，下一题'
  const hintButton = run && <Button variant="soft" color="amber" disabled={busy || run.helped}
    onClick={() => void send({ verb: 'hint', id: run.id, slot: run.position })}>给我提示</Button>
  const switchButton = run && !run.position && run.mode !== 'review' &&
    <Button variant="outline" disabled={busy} onClick={pickAgain}>换一科</Button>
  return <div className="mx-auto grid max-w-2xl gap-4 pb-8">
    <StickerCard tone="warning" className="flex items-center gap-3">
      {run && state.preferences.mode !== 'off' ? <SpiritCompanion id="pixiu" stage={stage} nick={nick}
        outfit={profile?.outfit} prefs={state.preferences} subject={current?.subject ?? run.deck[0]?.subject ?? 'calc'}
        silent={!!current && current.kind !== 'choice' && !!answer}
        pulse={run.finished ? { signal:'practice_completed',serial:pulse.serial+1,streak:0 } : pulse} /> :
        <SpiritSprite id="pixiu" outfit={profile?.outfit} stage={stage} size={88}
          paused={state.preferences.mode === 'off' || state.preferences.reduce} />}
      <div className="grid min-w-0 flex-1 gap-1">
        <div className="flex flex-wrap items-center gap-2">
          <strong className="wrap-anywhere text-xl">{nick}</strong>
          <Badge color="amber">Lv.{progress.stage}</Badge>
          <span className="text-sm">{progress.full ? '已满级' : meter.text}</span>
        </div>
        {run?.finished && run.mode === 'review' && run.results.some(answer => answer.ok) && state.preferences.actions && state.preferences.mode !== 'off' &&
          <Talent id="pixiu" outfit={profile?.outfit} reduce={state.preferences.reduce} />}
        <Progress aria-label="貔貅成长进度" value={meter.percent} color="amber" />
        <p className="text-sm">{run?.mode === 'review' || (!run && mode === 'review')
          ? '首次改对 +1，隔天独立答对 +5，再收一颗知识宝石。每天超过 10 点后减半，最多 15 点。'
          : practice && !run?.finished ? '今天的挑战奖励已领取，还可以继续练习。'
          : '完成挑战得 10 点基础经验，和错题巩固合计每天最多 15 点。'}</p>
      </div>
    </StickerCard>

    {choosing && <StickerCard className="grid gap-4">
      <h2 className="text-xl font-bold">{practice ? '想再练哪一科？' : '今天选一科，和我一起挑战吧！'}</h2>
      <div className="grid grid-cols-2 gap-3">
        {subjects.map(s => <Button key={s} color={colors[s]} size="4" variant="soft"
          className="min-h-20" disabled={busy || unavailable.includes(s)} onClick={() => choose(s)}>
          {subjectNames[s]} · {unavailable.includes(s) ? '题量不足' : questionCounts[s] + ' 题'}
        </Button>)}
      </div>
      <Button size="3" color="teal" disabled={busy || unavailable.length >= subjects.length}
        onClick={() => choose('random')}>帮我随机选</Button>
      <p className="text-text-secondary text-sm">{practice ? '普通练习不重复发放挑战经验。' :
        '提交第一题后锁定科目。逐题保存，北京时间零点后未完成的题单转为普通练习。'}</p>
    </StickerCard>}

    {run && run.day !== state.day && mode === 'challenge' && <StickerCard size="sm" tone="warning">
      <p>新的一天开始啦！昨天没做完的题可以继续当作普通练习。</p>
      <Button disabled={busy} onClick={pickAgain}>选择今天的挑战</Button>
    </StickerCard>}
    {run && current && !run.finished && <StickerCard className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Badge size="3" color={colors[current.subject]}>{subjectNames[current.subject]} · {
          run.mode === 'review' ? '错题巩固' : run.mode === 'practice' || run.day !== state.day ? '普通练习' : '每日挑战'}</Badge>
        <strong>第 {run.position + 1} / {run.total} 题</strong>
      </div>
      <Progress color="teal" value={run.position} max={run.total} aria-label="已完成题数" />
      {current.subject === 'math' ? (
        <ChallengeMath key={slotKey} run={run} question={current} answer={answer} onChange={setAnswer}
          onSubmit={submit} busy={busy} error={problem} hintButton={hintButton}
          switchButton={switchButton} submitLabel={submitLabel} />
      ) : current.subject === 'calc' && current.calcKind ? (
        <ChallengeCalc key={slotKey} display={current.prompt} kind={current.calcKind}
          input={answer} onChange={setAnswer} onSubmit={submit} disabled={busy} />
      ) : <form key={slotKey} className="grid gap-4" onSubmit={event => {
        event.preventDefault()
        submit(answer)
      }}>
        <div className="text-xl leading-relaxed font-bold wrap-anywhere"><QuestionText question={current} /></div>
        {current.label && <div className="text-text-secondary">{current.label}</div>}
        {current.kind === 'choice' ? <div className="grid gap-2 sm:grid-cols-2">
          {current.choices?.map(choice => <Button key={choice} type="button" color="teal" size="3"
            style={{ minHeight: 56, height: 'auto', paddingBlock: 12, whiteSpace: 'normal' }}
            variant={answer === choice ? 'solid' : 'surface'} disabled={busy}
            aria-pressed={answer === choice} onClick={() => setAnswer(choice)}>{choice}</Button>)}
        </div> : <TextField.Root aria-label="你的答案" value={answer} size="3"
          inputMode={current.kind === 'number' ? 'decimal' : 'text'} autoComplete="off"
          autoCapitalize="none" spellCheck={false} placeholder="写下你的答案" disabled={busy}
          onChange={e => setAnswer(e.target.value)} maxLength={160} />}
        <Button size="4" type="submit" loading={busy} disabled={!answer.trim() || busy}>
          {submitLabel}
        </Button>
      </form>}
      {run.helped && <p role="status" className="font-bold text-amber-900">{current.hint}</p>}
      <div className="flex flex-wrap items-center justify-between gap-2">
        {hintButton}
        {switchButton}
      </div>
      <p className="text-text-secondary text-sm">用了提示也能完成这题，但不计入独立答对。</p>
    </StickerCard>}

    {run?.finished && <StickerCard className="grid gap-4">
      <div role="status" className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-xl font-bold">{run.mode === 'challenge' ? '挑战完成！' : '练习完成！'}</h2>
        <Badge color="amber" size="3">{nick} +{run.gain} EXP</Badge>
      </div>
      {run.mode === 'challenge' && run.subject === 'math' && state.preferences.actions && state.preferences.mode !== 'off' &&
        <Talent id="xuanwu" outfit={state.pets.xuanwu?.outfit} reduce={state.preferences.reduce} />}
      <PendingEvolution model={model} pet="pixiu" />
      <strong>独立答对 {run.score} / {run.total} 题</strong>
      {run.deck.map((q, i) => {
        const result = run.results[i]
        return <div key={i} className="grid gap-1 wrap-anywhere">
          <div><Badge color={result.ok && !result.helped ? 'green' : 'orange'}>{i + 1} · {
            result.ok ? result.helped ? '提示后答对' : '独立答对' : '再想想'}</Badge></div>
          <QuestionText question={q} />
          {(!result.ok || result.helped) && <p className="font-bold text-teal-800">参考答案　{q.answer}</p>}
        </div>
      })}
      <div className="flex flex-wrap gap-2">
        {run.results.some(a => !a.ok) && <Button color="teal" size="3" loading={busy} onClick={() =>
          void send({ verb: 'start', mode: 'review', subject: run.subject, retry: run.id })}>订正错题</Button>}
        {mode === 'challenge' && <Button size="3" variant="soft" disabled={busy} onClick={pickAgain}>再练一科</Button>}
        <Button asChild size="3" variant="outline"><Link href={petPage}>看看{nick}</Link></Button>
      </div>
    </StickerCard>}
    {busy && !run && <p role="status" className="flex gap-2"><Spinner />正在取题…</p>}
    {problem && <StickerCard size="sm" tone="warning" className="flex flex-wrap items-center gap-3">
      <p role="alert">{problem}</p>
      {!run && !choosing && <Button disabled={busy} onClick={() => void start()}>重试</Button>}
      <Button variant="soft" asChild><Link href="/mistakes">打开错题本</Link></Button>
    </StickerCard>}
    {!current && !busy && <div className="flex flex-wrap gap-2">
      {state.unfinished && state.unfinished !== run?.id && <Button variant="soft" asChild>
        <Link href={'/spirit-pets/review?id=' + state.unfinished}>继续上次练习</Link></Button>}
      {choosing && <Button variant="soft" asChild><Link href="/spirit-pets/review">去巩固错题</Link></Button>}
      {mode === 'review' && <Button variant="soft" asChild><Link href="/spirit-pets/challenge">每日挑战</Link></Button>}
    </div>}
  </div>
}

function QuestionText({ question }: { question: Prompt }) {
  return question.subject === 'math'
    ? <RichText format="problem" html={question.prompt} />
    : <span className="whitespace-pre-line">{question.prompt}</span>
}
