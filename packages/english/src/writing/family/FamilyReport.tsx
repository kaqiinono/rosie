'use client'

import { useEffect, useMemo, useState } from 'react'
import { businessDate } from '@rosie/core/calendar'
import { FormSelect, StickerCard } from '@rosie/ui'
import { Badge, Button } from '@rosie/ui/themes'
import { grades, yearProgress } from '../course/catalog'
import { ChallengeActions } from '../independence/ChallengePanel'
import { challengeList } from '../independence/challenges'
import { genreWorks, latestTopics, suggestedFocus } from '../independence/practice'
import { genres, traits, type Grade, type WorkSummary, type WritingTask } from '../types'
import { familySamples, observe } from './observations'
import { readDrafts } from '../works'

interface Props {
  owner: string
  grade: Grade
  works: WorkSummary[]
  onWrite: (task: WritingTask) => void
  onOpen: (id: string) => void
}

export default function FamilyReport(props: Props & { onReportGrade: (grade: Grade) => void }) {
  const [open, setOpen] = useState(false)
  return (
    <StickerCard as="section" tone="paper" className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-black">家长成长报告</h2>
        <Button variant="soft" color="green" aria-expanded={open} onClick={() => setOpen(!open)}>
          {open ? '收起报告' : '和孩子一起看'}
        </Button>
      </div>
      {!open && <p className="text-text-secondary text-sm">选一册，看孩子怎样换题、改稿，接下来可以练什么。展开时按需读取最近的作品，在本机分析。</p>}
      {open && (
        <>
          <FormSelect ariaLabel="报告年级" value={String(props.grade)}
            options={grades.map(value => ({ label: 'G' + value, value: String(value) }))}
            onValueChange={value => props.onReportGrade(Number(value) as Grade)} />
          <GradeReport key={props.owner + '-' + props.grade} {...props} />
        </>
      )}
    </StickerCard>
  )
}

function GradeReport({ grade, works, onOpen, onWrite, owner }: Props) {
  const progress = yearProgress(grade, works)
  const challenges = challengeList(grade, works)
  const finished = latestTopics(genreWorks(works, grade))
  const transfers = finished.filter(work => work.mode !== 'lesson')
  const independent = transfers.filter(work => !work.support.length)
  const firsts = challenges.filter(item => item.first)
  const samples = useMemo(() => familySamples(grade, works), [grade, works])
  const focus = suggestedFocus(works, grade)
  return (
    <div className="space-y-4 text-sm leading-6">
      <div className="space-y-1">
        <h3 className="text-base font-bold">G{grade} · 从跟写到自己写</h3>
        <p>每日课已学 {progress.completed} / {progress.total} 课，共 {progress.dates.size} 天。</p>
        <p>{transfers.length ? '换题写收录 ' + transfers.length + ' 题，其中 ' + independent.length +
          ' 题未打开站内提示。' : '还没有换题作品。先挑一篇喜欢的跟写，再试一个新题。'}</p>
        <p>跟写和换题每题看最近一次收录，换题包含隔几天再写的题目。打开提示的次数不能说明写作水平。</p>
        <p>独立挑战已收录 {firsts.length} / {challenges.length} 种文体。首篇和重写分开统计。</p>
      </div>
      {(finished.length > 0 || challenges.some(item => item.first || item.draft)) && (
        <div className="divide-kid-line divide-y">
          {challenges.map(item => {
            const { genre, first, draft } = item
            const items = transfers.filter(work => work.genre === genre)
            const guided = finished.filter(work => work.genre === genre && work.mode === 'lesson')
            if (!first && !items.length && !guided.length && !draft) return null
            return (
              <div key={genre} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span className="mr-auto"><strong>{genres[genre]}</strong> · 跟写 {guided.length} · 换题 {items.length}</span>
                <ChallengeActions item={item} onOpen={onOpen} onWrite={onWrite} />
              </div>
            )
          })}
        </div>
      )}
      {focus && focus.source.practiceFocus === focus.skill && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <strong>孩子自己想练 · {traits[focus.skill]}</strong>
          <Button variant="soft" color="green" onClick={() => focus.draft ? onOpen(focus.draft.id) : onWrite(focus.task)}>
            {focus.draft ? '接着练' : '按这个目标练'}
          </Button>
        </div>
      )}
      {samples.length ? <Recent {...{ grade, works, onOpen, onWrite, owner, samples }} /> :
        <p>收录这册的每日作品、跟写、换题、阶段试写或独立挑战后，就能一起回看修改过程。</p>}
    </div>
  )
}

function Recent({ grade, works, owner, onOpen, onWrite, samples }: Props & { samples: WorkSummary[] }) {
  const [result, setResult] = useState<ReturnType<typeof observe>>()
  const [failed, setFailed] = useState(false)
  const [refresh, setRefresh] = useState(0)
  useEffect(() => {
    let active = true
    readDrafts(owner, samples.map(work => work.id)).then(drafts => {
      if (!active) return
      if (drafts.length !== samples.length) throw new Error('Incomplete selection')
      setResult(observe(samples, drafts, grade, works))
    }).catch(() => { if (active) setFailed(true) })
    return () => { active = false }
  }, [grade, works, owner, refresh, samples])

  if (failed) return <p role="alert">最近的作品暂时读不全。
    <Button variant="soft" onClick={() => { setFailed(false); setRefresh(n => n + 1) }}>重试</Button>
  </p>
  if (!result) return <p role="status">正在对照初稿和定稿…</p>
  const { count, comparable, changed, findings } = result
  return (
    <div className="space-y-3">
      <h3 className="text-base font-bold">最近 {count} 个不同题目的作品</h3>
      <p className="text-text-secondary">最多取 8 题。独立挑战看第一篇，其他题看最近一次收录。自由创作、厚海和专项练习不参加这次对照。</p>
      {comparable.length ? (
        <details>
          <summary className="cursor-pointer font-bold">有初稿 {comparable.length} 篇 · 正文有改动 {changed} 篇</summary>
          <p>改得多或写得长都不一定更好。挑一篇问孩子，改完以后，读者多知道了什么？</p>
          {comparable.map(({ work, changed, before, after }) => (
            <div key={work.id} className="flex flex-wrap items-center justify-between gap-2 py-1">
              <span className="min-w-0 flex-1 wrap-anywhere">{businessDate(work.updated_at)} · 《{work.title}》
                {changed ? ' · ' + before + ' → ' + after + ' 词' : ' · 保留原文'}</span>
              <Button variant="soft" color="gray" onClick={() => onOpen(work.id)}>看两稿</Button>
            </div>
          ))}
        </details>
      ) : <p>还没有可比较的初稿和定稿。</p>}
      <h3 className="font-bold">下一次可以留意</h3>
      {!findings.length && <p>{count < 2 ? '再收录一个不同题目，才能观察反复出现的写法。' :
        '暂时没发现反复出现的用词、句首或书写现象。可以请孩子读出最满意的一句，说说为什么喜欢。'}</p>}
      {findings.map(({ code, label, evidence, task, previous, draft }) => (
        <StickerCard key={code} variant="soft" tone="mint" size="sm" className="space-y-2">
          <p className="font-bold">{label} · {evidence.length} 篇</p>
          <p>先跟孩子确认是不是有意这样写。{task.goal}</p>
          {evidence.map(({ work, phrase }) => (
            <div key={work.id} className="flex flex-wrap items-center gap-2">
              <Badge color="violet" className="wrap-anywhere">{phrase}</Badge>
              <span className="min-w-0 flex-1 wrap-anywhere">{work.title}</span>
              <Button variant="soft" color="gray" onClick={() => onOpen(work.id)}>看原文</Button>
            </div>
          ))}
          <Button color="green" variant="soft" onClick={() => draft ? onOpen(draft.id) : previous ? onOpen(previous.id) : onWrite(task)}>
            {draft ? '继续练习' : previous ? '回看已完成的练习' : '练一练 · ' + task.title}
          </Button>
        </StickerCard>
      ))}
    </div>
  )
}
