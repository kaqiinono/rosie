'use client'

import Link from 'next/link'
import dynamic from 'next/dynamic'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useAuth } from '@rosie/core'
import { QuizBlankText } from '@rosie/chinese/quiz-blank'
import { PendingEvolution } from './Celebrations'
import { SpiritCompanion, SpiritSprite, Talent } from '@rosie/spirit-pets'
import { PageShell, StickerCard, usePracticePulse } from '@rosie/ui'
import { RichText } from '@rosie/ui/RichText'
import { Badge, Button, Progress, Spinner, TextField } from '@rosie/ui/themes'
import { useSpiritPets } from '@/hooks/useSpiritPets'
import { subjects, scopeLabel, type Settings } from '@/lib/spirit-pets/challenge-rules'
import { hasAnswerFeedback, isChallengeChoice, subjectNames, type Activity, type Prompt, type Subject } from '@/lib/spirit-pets'
import { spiritRequest } from '@/lib/spirit-pets/request'
import { profileFor } from './personal'

const ChallengeCalc = dynamic(() => import('@rosie/calc/components/ChallengeStage'), { loading: () => <Spinner /> })
const ChallengeEnglish = dynamic(() => import('./ChallengeEnglish'), { loading: () => <Spinner /> })
const ChallengeMath = dynamic(() => import('./ChallengeMath'), { loading: () => <Spinner /> })

type Props = { mode: 'challenge' | 'review'; id?: string; subject?: string; target?: string }
const petPage = '/spirit-pets?pet=pixiu'
const ChallengeWriting = dynamic(() => import('./ChallengeWriting'), { loading: () => <Spinner /> })
const ChallengeImage = dynamic(() => import('./ChallengeImage'), { loading: () => <Spinner /> })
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
  const [choiceResult, setChoiceResult] = useState<Activity>()
  const { pulse,respond,reset } = usePracticePulse()
  const lastSlot = useRef('')
  const [answer, setAnswer] = useState('')
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')
  const [picking, setPicking] = useState(false)
  const [unavailable, setUnavailable] = useState<string[]>([])
  const [settings,setSettings] = useState<Settings>()
  const [reload,setReload] = useState(0)
  const [scopeError,setScopeError] = useState(false)
  const enabled = subjects.filter(s => settings?.rules[s].enabled)
  const pending = useRef(false)
  const opened = useRef('')
  const { profile, nick, stage, progress, meter } = profileFor(state, 'pixiu')
  const daily = state?.daily
  const current = run?.deck[run.position]
  const instant = !!run && !!current && isChallengeChoice(run.mode, current)
  const feedback = run && choiceResult?.results[run.position]
  const correctChoice = run && choiceResult?.deck[run.position]?.answer
  const awaitingChoice = (instant || !!current?.english) && !!answer && !feedback
  const roundGain = choiceResult?.gain ?? run?.gain ?? 0

  const advanceChoice = useCallback(() => {
    if (!choiceResult) return
    setRun(choiceResult)
    setChoiceResult(undefined)
    setAnswer('')
    setProblem('')
  }, [choiceResult])

  useEffect(() => {
    if (!feedback?.ok) return
    const timer = window.setTimeout(advanceChoice, 400)
    return () => window.clearTimeout(timer)
  }, [advanceChoice, feedback?.ok])

  useEffect(() => {
    if (mode !== 'challenge' || run) return
    let ignore = false
    spiritRequest<Settings>(owner,'challenge',{ verb:'read' }).then(value => {
      if (!ignore) { setSettings(value); setScopeError(false); setUnavailable([]) }
    }).catch(() => { if (!ignore) setScopeError(true) })
    return () => { ignore = true }
  },[owner,mode,run,reload])

  const send = useCallback(async (request: { verb: string; [field: string]: unknown }) => {
    if (pending.current) return
    pending.current = true
    setBusy(true)
    setProblem('')
    try {
      const result = await spiritRequest<Activity>(owner, 'activity', request)
      // Only start/resume include the full snapshot. A toggle patches one slot.
      if (run && result.id === run.id) {
        result.deck.forEach((question, i) => {
          question.favorite ??= run.deck[i]?.favorite
        })
      }
      if (request.verb === 'favorite' && choiceResult) {
        // Keep the pending next question and its own favorite state intact.
        setRun(previous => previous && ({
          ...previous,
          deck: previous.deck.map((q, i) => i === request.slot ? { ...q, favorite: result.deck[i].favorite } : q),
        }))
        return
      }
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
        if (outcome && result.position === request.slot + 1 && run && hasAnswerFeedback(result.mode, run.deck[request.slot])) {
          setChoiceResult(result)
          if (result.finished || result.position === 1 || outcome.gain) void refresh()
          return
        }
      }
      setRun(result)
      setPicking(false)
      if (!['hint','favorite'].includes(request.verb) || request.slot !== result.position) setAnswer('')
      if (result.finished || result.position === 1 || (request.verb === 'answer' && result.mode === 'challenge')) void refresh()
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : '进度没有确认，请重试。'
      if (message.includes('题目暂时不够') && typeof request.subject === 'string') {
        const name = request.subject
        setUnavailable(old => name === 'random' ? subjects : [...old, name])
      }
      setProblem(message)
      if (message.includes('题单已更新')) {
        setReload(n => n+1)
        await refresh()
        opened.current = ''
        setChoiceResult(undefined)
        setAnswer('')
        setRun(undefined)
        setPicking(false)
      }
    } finally {
      pending.current = false
      setBusy(false)
    }
  }, [owner, refresh, respond, reset, choiceResult, run])

  const resume = mode === 'review' ? id : daily?.finished ? undefined : daily?.id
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
    setChoiceResult(undefined)
    setAnswer('')
    setProblem('')
    setPicking(true)
    setRun(undefined)
  }
  function submit(value: string) {
    if (!run || !value.trim() || busy || pending.current || feedback) return
    if (current?.english) setAnswer(value)
    const checkVariant = current?.english?.hasVariants && !current.choices?.includes(value)
    void send({ verb: 'answer', id: run.id, slot: run.position, answer: value, checkVariant })
  }

  if (!state) return <StickerCard>{error ? <Button onClick={() => void refresh()}>重新读取进度</Button> : <Spinner />}</StickerCard>
  const choosing = !run && mode === 'challenge' && (picking || !resume)
  const slotKey = run && run.id + ':' + run.position
  const submitLabel = run && run.position + 1 === run.total ? '提交并看成绩' : '提交，下一题'
  const hintButton = run && !feedback && <Button variant="soft" color="amber" disabled={busy || awaitingChoice || run.helped}
    onClick={() => void send({ verb: 'hint', id: run.id, slot: run.position })}>给我提示</Button>
  const switchButton = run && current && run.mode !== 'review' && <>
    <Button variant="soft" color="amber" aria-pressed={!!current.favorite} disabled={busy || awaitingChoice || feedback?.ok}
      onClick={() => void send({ verb:'favorite',id:run.id,slot:run.position,saved:!current.favorite })}>
      {current.favorite ? '已收藏' : '收藏本题'}
    </Button>
    {!feedback && !run.position && enabled.length > 1 && <Button variant="outline" disabled={busy || awaitingChoice} onClick={pickAgain}>换一科</Button>}
  </>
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
          : run?.mode === 'practice' ? '这是普通练习，不再结算挑战经验。'
          : '独立答对，按学科逐题加经验。同一道题每天只奖励一次。'}</p>
        <div className="flex flex-wrap gap-2 text-sm">
          {run?.mode === 'challenge' && <Badge color="amber">本轮 +{roundGain} EXP</Badge>}
          <span>今日挑战与巩固共 {profile?.dailyGain ?? 0} / 15 EXP</span>
        </div>
      </div>
    </StickerCard>

    {choosing && <StickerCard className="grid gap-4">
      <h2 className="text-xl font-bold">{daily?.finished ? '下一轮挑战哪一科？' : '今天选一科，和我一起挑战吧！'}</h2>
      <div className="grid grid-cols-2 gap-3">
        {scopeError ? <Button onClick={() => setReload(n => n+1)}>重读挑战范围</Button> : !settings ? <Spinner /> : enabled.map(s => <Button key={s} color={colors[s]} size="4" variant="soft"
          className="min-h-20" disabled={busy || unavailable.includes(s)} onClick={() => choose(s)}>
          <span className="grid gap-1 whitespace-normal">
            <span>{subjectNames[s]} · {unavailable.includes(s) ? '题量不足' : settings.rules[s].count + ' 题'}</span>
            <span className="text-sm">{scopeLabel(s,settings.rules[s])}</span>
          </span>
        </Button>)}
      </div>
      {!scopeError && enabled.length > 1 && <Button size="3" color="teal" disabled={busy || enabled.every(s => unavailable.includes(s))}
        onClick={() => choose('random')}>帮我随机选</Button>}
      {!!unavailable.length && <Button variant="soft" onClick={() => { setReload(n => n+1); setProblem('') }}>重新读取范围</Button>}
      {daily?.finished && <Button variant="soft" disabled={busy} onClick={() => void send({ verb:'resume', id:daily.id })}>
        查看上一轮 · {subjectNames[daily.subject]} +{daily.gain} EXP
      </Button>}
      <p className="text-text-secondary text-sm">每天可挑战多轮，前 10 点全额计入，之后减半。每轮提交首题后锁定科目，北京时间零点后未完成的题单转为普通练习。</p>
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
      {current.english ? (
        <ChallengeEnglish key={slotKey} question={current} busy={busy} submitted={answer}
          correct={feedback?.ok} solution={correctChoice} last={!!choiceResult?.finished}
          onSubmit={submit} onNext={advanceChoice} />
      ) : current.subject === 'math' && current.kind === 'number' ? (
        <ChallengeMath key={slotKey} run={run} question={current} answer={answer} onChange={setAnswer}
          onSubmit={submit} busy={busy} error={problem} hintButton={hintButton}
          switchButton={switchButton} submitLabel={submitLabel} />
      ) : current.subject === 'calc' && current.calc ? (
        <ChallengeCalc key={slotKey} display={current.prompt} formula={current.calc}
          input={answer} onChange={setAnswer} onSubmit={submit} disabled={busy} />
      ) : <form key={slotKey} className="grid gap-4" onSubmit={event => {
        event.preventDefault()
        if (!instant) submit(answer)
      }}>
        <div className="text-xl leading-relaxed font-bold wrap-anywhere"><QuestionText question={current} selection={answer} /></div>
        {current.image && <ChallengeImage key={slotKey} owner={owner} image={current.image} />}
        {current.label && <div className="text-text-secondary">{current.label}</div>}
        {current.kind === 'choice' ? <div className="grid gap-2 sm:grid-cols-2">
          {current.choices?.map(choice => {
            const selected = answer === choice
            const right = feedback?.ok ? selected : correctChoice === choice
            return <Button key={choice} type="button" size="3"
              color={right ? 'green' : feedback && selected ? 'red' : 'teal'}
              style={{ minHeight: 56, height: 'auto', paddingBlock: 12, whiteSpace: 'normal' }}
              variant={selected || right ? 'solid' : 'surface'} aria-disabled={busy || awaitingChoice || !!feedback}
              aria-pressed={selected} onClick={() => {
                if (busy || pending.current || awaitingChoice || feedback) return
                setAnswer(choice)
                if (instant) submit(choice)
              }}>{choice}</Button>
          })}
        </div> : current.subject === 'chinese' ? <ChallengeWriting value={answer} change={setAnswer} busy={busy} />
          : <TextField.Root aria-label="你的答案" value={answer} size="3"
          inputMode={current.kind === 'number' ? 'decimal' : 'text'} autoComplete="off"
          autoCapitalize="none" spellCheck={false} placeholder="写下你的答案" disabled={busy}
          onChange={e => setAnswer(e.target.value)} maxLength={160} />}
        {!instant && <Button size="4" type="submit" loading={busy} disabled={!answer.trim() || busy}>
          {submitLabel}
        </Button>}
        {awaitingChoice && (busy ? <Spinner aria-label="正在确认答案" /> :
          <Button type="button" size="4" onClick={() => submit(answer)}>重新提交所选答案</Button>)}
        {feedback && <p role="status" className={feedback.ok ? 'font-bold text-green-800' : 'font-bold text-red-800'}>
          {feedback.ok ? '答对啦！' : <>正确答案是 <strong className="text-green-800">{correctChoice}</strong></>}
        </p>}
        {feedback && !feedback.ok && <Button type="button" size="4" disabled={busy} onClick={advanceChoice}>
          {choiceResult?.finished ? '查看成绩' : '下一题'}
        </Button>}
      </form>}
      {run.helped && <p role="status" className="font-bold text-amber-900">{current.hint}</p>}
      <div className="flex flex-wrap items-center justify-between gap-2">
        {hintButton}
        {switchButton}
      </div>
      {!feedback && <p className="text-text-secondary text-sm">用了提示也能完成这题，但不计入独立答对。</p>}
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
            result.ok ? result.helped ? '提示后答对' : '独立答对' : '再想想'}</Badge>
            {result.gain !== undefined && <span className="ml-2 text-sm font-bold">
              +{result.gain} EXP{result.credit === 'duplicate' ? ' · 今天已计奖' : result.credit === 'limit' ? ' · 已达上限' : ''}
            </span>}
          </div>
          <QuestionText question={q} selection={q.answer} />
          {(!result.ok || result.helped || (q.subject === 'english' && q.kind === 'word')) && <p className="font-bold text-teal-800">参考答案　{q.answer}</p>}
        </div>
      })}
      <div className="flex flex-wrap gap-2">
        {run.results.some(a => !a.ok) && <Button color="teal" size="3" loading={busy} onClick={() =>
          void send({ verb: 'start', mode: 'review', subject: run.subject, retry: run.id })}>订正错题</Button>}
        {mode === 'challenge' && <Button size="3" variant="soft" disabled={busy} onClick={pickAgain}>再挑战一轮</Button>}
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

function QuestionText({ question, selection }: { question: Prompt; selection?: string }) {
  if (question.subject === 'chinese') return <span className="whitespace-pre-line"><QuizBlankText display={question.prompt} selection={selection} /></span>
  return question.subject === 'math'
    ? <RichText format="problem" html={question.prompt} />
    : <span className="whitespace-pre-line">{question.prompt}</span>
}
