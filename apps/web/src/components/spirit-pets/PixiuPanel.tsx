'use client'

import Link from 'next/link'
import { useRef, useState } from 'react'
import { useAuth } from '@rosie/core'
import { QuizBlankText } from '@rosie/chinese/quiz-blank'
import { SpiritSprite } from '@rosie/spirit-pets/SpiritSprite'
import { AppDialog, StickerCard } from '@rosie/ui'
import { RichText } from '@rosie/ui/RichText'
import { Badge, Button, Progress } from '@rosie/ui/themes'
import { useSpiritPets } from '@/hooks/useSpiritPets'
import { subjectNames, type Mistake, type Prompt, type SpiritState, type Subject } from '@/lib/spirit-pets'
import { spiritRequest } from '@/lib/spirit-pets/request'
import { dateLabel, profileFor } from './personal'
import { HomeChallenge } from './SpiritEntryView'

const challenge = '/spirit-pets/challenge'
const review = '/spirit-pets/review'
const stages = ['待订正', '已订正', '待巩固', '已掌握'] as const
const tips = [
  '第一次改对，金宝最多得到 1 点经验。',
  '明天再来独立答一次，试试看能不能收集宝石。',
  '不看提示独立答对，收集知识宝石和最多 5 点经验。',
  '每颗知识宝石都记着一道你学会的题。点开看看吧！',
]
function step(m: Mistake) {
  return m.mastered ? 3 : m.due ? 2 : m.corrected ? 1 : 0
}

export function DailySummary({ state, home = false, paused }: { state: SpiritState; home?: boolean; paused?: boolean }) {
  const { daily } = state
  const { nick, profile, stage } = profileFor(state, 'pixiu')
  const summary = daily
    ? subjectNames[daily.subject] + (daily.finished
      ? ' · 上轮独立答对 ' + daily.score + '/' + daily.total + ' · +' + daily.gain + ' EXP'
      : ' · 已完成 ' + daily.position + '/' + daily.total + ' 题 · +' + daily.gain + ' EXP')
    : '每天可挑战多轮，独立答对逐题加经验'
  if (home) return (
    <HomeChallenge href={challenge} nick={nick} summary={summary}
      sprite={<SpiritSprite id="pixiu" stage={stage} outfit={profile?.outfit} size={80} paused={paused} />}
      action={daily ? daily.finished ? '再挑战' : '继续' : '去挑战'} />
  )
  return <div className="flex min-w-0 flex-wrap items-center gap-3">
    <div className="grid min-w-0 flex-1 basis-36 gap-1">
      <strong>{nick}的每日挑战</strong>
      <p className="text-text-secondary text-sm">{summary}</p>
      {daily && <Progress aria-label="今日挑战进度" color="amber" max={daily.total} value={daily.position} />}
    </div>
    <Button asChild color="amber" size="4" className="w-full sm:w-auto"><Link href={challenge}>
      {daily ? daily.finished ? '再挑战' : '继续挑战' : '挑战一下'}
    </Link></Button>
  </div>
}

export function DailyChallengeCard() {
  const { state } = useSpiritPets()
  const { user } = useAuth()
  if (!user || !state) return null
  return <StickerCard key={user.id} tone="warning" size="sm" className="flex flex-wrap items-center gap-3">
    <SpiritSprite id="pixiu" stage={profileFor(state, 'pixiu').stage} size={68} />
    <div className="min-w-0 flex-1 basis-56">
      <DailySummary state={state} />
    </div>
  </StickerCard>
}

export function PixiuPanel({ state }: { state: SpiritState }) {
  const [tab, setTab] = useState<number | null>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const counts = stages.map((_, i) => state.mistakes.filter(m => step(m) === i).length)
  return <div className="grid gap-3">
    <DailySummary state={state} />
    <div className="flex flex-wrap gap-2">
      {stages.map((label, i) => <Button key={label} variant="soft" color={i === 3 ? 'violet' : 'teal'}
        onClick={e => { trigger.current = e.currentTarget; setTab(i) }} aria-haspopup="dialog">
        {i === 3 && '💎 '}{label} {counts[i]}
      </Button>)}
    </div>
    <div className="flex flex-wrap gap-2">
      {counts[0] + counts[2] > 0 && <Button asChild color="teal" size="3">
        <Link href={review}>去巩固</Link>
      </Button>}
      <Button variant="outline" size="3" color="violet" onClick={e => {
        trigger.current = e.currentTarget
        setTab(3)
      }}>藏宝箱 · {counts[3]}</Button>
      {state.unfinished && <Button variant="soft" asChild><Link href={review + '?id=' + state.unfinished}>继续上次练习</Link></Button>}
    </div>
    <AppDialog title="金宝的藏宝箱" presentation="bottom-drawer" centerBottomDrawerOnDesktop
      open={tab !== null} returnFocusRef={trigger} onOpenChange={v => { if (!v) setTab(null) }}>
      {tab !== null && <Collection items={state.mistakes} tab={tab} setTab={setTab} />}
    </AppDialog>
  </div>
}

function Collection({ items, tab, setTab }: { items: Mistake[]; tab: number; setTab: (i: number) => void }) {
  const [subject, setSubject] = useState<Subject | 'all'>('all')
  const rows = items.filter(m => step(m) === tab)
  const shown = rows.filter(m => subject === 'all' || m.subject === subject)
  return <div className="grid gap-3">
    <div className="flex flex-wrap gap-2">
      {stages.map((label, i) => <Button key={label} variant={i === tab ? 'solid' : 'soft'}
        aria-pressed={i === tab} onClick={() => setTab(i)}>{label}</Button>)}
    </div>
    <div className="flex flex-wrap gap-2">
      {(['all', 'calc', 'math', 'english', 'chinese'] as const).map(s =>
        <Button key={s} variant={subject === s ? 'solid' : 'soft'} color="teal"
          aria-pressed={subject === s} onClick={() => setSubject(s)}>
          {s === 'all' ? '全部' : subjectNames[s]} {s === 'all' ? rows.length : rows.filter(m => m.subject === s).length}
        </Button>)}
    </div>
    <p className="text-text-secondary text-sm">{tips[tab]}</p>
    {shown.length > 0 && (tab === 0 || tab === 2) && <Button asChild size="3">
      <Link href={review + '?subject=' + subject}>开始巩固 · 优先复测，最多 5 题</Link>
    </Button>}
    {!shown.length && <p>这里暂时没有题目。</p>}
    {shown.map(m => <RecordCard key={m.subject + ':' + m.key} item={m} />)}
  </div>
}

function RecordCard({ item }: { item: Mistake }) {
  const { user } = useAuth()
  const [question, setQuestion] = useState<Prompt>()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  async function recall() {
    if (!user || busy) return
    setBusy(true)
    setError('')
    try {
      const result = await spiritRequest<{ question: Prompt | null }>(user.id, 'activity', {
        verb: 'treasure', mode: 'review', subject: item.subject, target: item.key,
      })
      if (result.question) setQuestion(result.question)
      else setError('原题暂时不可用，宝石已保留。')
    } catch { setError('暂时无法打开原题，请重试。') }
    finally { setBusy(false) }
  }
  const title = question?.prompt ?? item.title ?? item.key
  return <StickerCard size="sm" className="grid min-w-0 gap-2 wrap-anywhere">
    <div><Badge color="amber">{subjectNames[item.subject]}</Badge></div>
    {item.subject === 'math' ? <RichText format="problem" html={title} /> : <strong>
      {item.subject === 'chinese' ? <QuizBlankText display={title} selection={question?.answer} /> : title}
    </strong>}
    <p className="text-text-secondary text-sm">
      首次答错 {dateLabel(item.wrong)}
      {item.corrected && ' · 订正 ' + dateLabel(item.corrected)}
      {item.mastered && ' · 掌握 ' + dateLabel(item.mastered)}
    </p>
    {item.mastered ? question ? <p>参考答案　{question.answer}</p> :
      <Button loading={busy} onClick={() => void recall()}>回顾原题</Button> :
      (!item.corrected || item.due) && <Button asChild variant="soft">
        <Link href={review + '?subject=' + item.subject + '&target=' + encodeURIComponent(item.key)}>
          {item.due ? '独立复测' : '去订正'}
        </Link>
      </Button>}
    {error && <p role="alert">{error}</p>}
  </StickerCard>
}
