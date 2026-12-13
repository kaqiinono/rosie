'use client'

import { useEffect, useState } from 'react'
import { businessDate } from '@rosie/core/calendar'
import { AppDialog, LearningIcon, StickerCard } from '@rosie/ui'
import { Badge, Button, Select } from '@rosie/ui/themes'
import { freeTask } from '../tasks'
import { genres, supports, type Grade, type WorkSummary, type WritingTask, type WritingWork } from '../types'
import { assessmentPairs } from './assessments'
import { grades } from './catalog'
import { comparisonPrompts } from './comparisonPrompts'

export interface ComparisonProps {
  grade: Grade
  reportGrade?: Grade
  onReportGrade: (grade: Grade) => void
  works: WorkSummary[]
  onRead: (id: string) => Promise<WritingWork>
  onOpen: (id: string) => void
  onWrite: (task: WritingTask) => void
}

type Pair = ReturnType<typeof assessmentPairs>[number]
type Stage = Pair['stages'][number]

export default function AssessmentComparison({
  grade, reportGrade, onReportGrade, works, onRead, onOpen, onWrite,
}: ComparisonProps) {
  const years = grades.map(grade => {
    const pairs = assessmentPairs(grade, works)
    const stages = pairs.flatMap(pair => pair.stages)
    return {
      grade, pairs,
      count: stages.filter(stage => stage.editions.length).length,
      started: stages.some(stage => stage.editions.length || stage.draft),
    }
  })
  const preferred = years.find(year => year.grade === grade)!
  const year = years.find(item => item.grade === reportGrade) ??
    (preferred.started ? preferred : years.find(item => item.started) ?? preferred)

  return (
    <StickerCard as="section" className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-lg font-black">
          <LearningIcon name="focus" size={24} /> 阶段试写 · 比一比
        </h2>
        <Select.Root value={String(year.grade)} onValueChange={value => onReportGrade(Number(value) as Grade)}>
          <Select.Trigger aria-label="选择试写年级" />
          <Select.Content position="popper">
            {years.map(item => (
              <Select.Item key={item.grade} value={String(item.grade)}>
                G{item.grade} · 已收录 {item.count} / 4
              </Select.Item>
            ))}
          </Select.Content>
        </Select.Root>
      </div>
      <p className="text-text-secondary text-sm">同一组的两次试写都收录后，就能一起读。找找你现在能自己写清楚的地方。</p>
      <div className="grid gap-3 sm:grid-cols-2">
        {year.pairs.map(pair => (
          <StickerCard key={year.grade + pair.genre} tone={pair.genre === 'narrative' ? 'mint' : 'sky'}
            variant="soft" radius="md" size="sm" className="min-w-0">
            <div className="flex min-h-9 flex-wrap items-center justify-between gap-2">
              <h3 className="font-black">{genres[pair.genre]}文</h3>
              {pair.stages.length === 2 && pair.stages.every(stage => stage.editions.length > 0) && (
                <CompareButton grade={year.grade} pair={pair} onRead={onRead} onWrite={onWrite} />
              )}
            </div>
            <div className="divide-kid-line divide-y">
              {pair.stages.map(({ task, name, week, editions, draft }) => {
                const latest = editions[0]
                return (
                  <div key={task.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                    <div className="min-w-0 flex-1 basis-36">
                      <p className="text-sm font-bold">{name} · {week ? '建议第 ' + week + ' 周后' : '开课前'}</p>
                      <p className="text-text-secondary line-clamp-2 text-sm wrap-anywhere">{latest?.title ?? task.title}</p>
                      {latest && <p className="text-text-secondary text-xs">{latest.support.length ? '用过提示' : '未开提示'}</p>}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {latest && (
                        <Button size="2" variant="soft" color="violet" aria-label={'读' + name + '《' + latest.title + '》'}
                          onClick={() => onOpen(latest.id)}>读作品</Button>
                      )}
                      {(!latest || draft) && (
                        <Button size="2" variant="soft" color="green" onClick={() => onWrite(task)}
                          aria-label={(draft ? '继续写' : '去试写') + '《' + task.title + '》'}>
                          {draft ? '继续写' : '去试写'}
                        </Button>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          </StickerCard>
        ))}
      </div>
    </StickerCard>
  )
}

function CompareButton({ grade, pair, onRead, onWrite }: Pick<ComparisonProps, 'onRead' | 'onWrite'> & {
  grade: Grade
  pair: Pair
}) {
  const [open, setOpen] = useState(false)
  const { question, practice } = comparisonPrompts[grade][pair.genre]
  const label = 'G' + grade + ' · ' + genres[pair.genre] + '文'
  return (
    <AppDialog title={label + ' · 两篇一起读'} size="preview" mobileFullscreen open={open} onOpenChange={setOpen}
      trigger={<Button color="green" aria-label={label + ' · 两篇一起读'}>两篇一起读</Button>}>
      {open && (
        <div className="space-y-4">
          <p className="text-lg leading-7 font-bold">{question}</p>
          <div className="grid items-start gap-3 md:grid-cols-2">
            {pair.stages.map(stage => <StageReading key={stage.task.id} stage={stage} onRead={onRead} />)}
          </div>
          <StickerCard tone="mint" variant="soft" className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex-1 basis-56 space-y-1">
              <h3 className="font-black">下一步，自己试试</h3>
              <p className="leading-6">{practice}</p>
            </div>
            <Button color="green" size="3" onClick={() => {
              setOpen(false)
              onWrite({ ...freeTask, genre: pair.genre, title: label + '小练笔', goal: practice })
            }}>另开一页练习</Button>
          </StickerCard>
        </div>
      )}
    </AppDialog>
  )
}

function StageReading({ stage, onRead }: { stage: Stage; onRead: ComparisonProps['onRead'] }) {
  const { task, name, editions } = stage
  const [id, setId] = useState(editions[0].id)
  const edition = editions.find(item => item.id === id) ?? editions[0]
  return (
    <StickerCard as="article" tone="paper" className="min-w-0 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Badge color="violet" size="2" radius="full">{name}</Badge>
        {editions.length > 1 ? (
          <Select.Root value={edition.id} onValueChange={setId}>
            <Select.Trigger aria-label={'切换' + name + '的作品'} />
            <Select.Content position="popper">
              {editions.map((item, index) => (
                <Select.Item key={item.id} value={item.id}>
                  第 {editions.length - index} 篇 · {businessDate(item.updated_at)}
                </Select.Item>
              ))}
            </Select.Content>
          </Select.Root>
        ) : <span className="text-text-secondary text-sm">{businessDate(edition.updated_at)}</span>}
      </div>
      <h3 className="text-lg font-black wrap-anywhere">{edition.title}</h3>
      <Reading key={edition.id} id={edition.id} task={task} onRead={onRead} />
    </StickerCard>
  )
}

function Reading({ id, task, onRead }: { id: string; task: WritingTask; onRead: ComparisonProps['onRead'] }) {
  const [work, setWork] = useState<WritingWork | null>()
  const [retry, setRetry] = useState(0)
  useEffect(() => {
    let active = true
    void onRead(id).then(result => {
      if (!active) return
      const saved = result.content.task
      const matches = result.id === id && result.finished && saved.id === task.id &&
        saved.grade === task.grade && saved.genre === task.genre && saved.mode === task.mode
      setWork(matches ? result : null)
    }).catch(() => { if (active) setWork(null) })
    return () => { active = false }
  }, [id, task.id, task.grade, task.genre, task.mode, onRead, retry])

  if (work === undefined) return <p role="status">正在翻开作品…</p>
  if (work === null) return (
    <div role="alert" className="space-y-2">
      <p>这篇作品暂时打不开。</p>
      <Button variant="soft" onClick={() => { setWork(undefined); setRetry(value => value + 1) }}>再试一次</Button>
    </div>
  )
  const { body, support, task: saved } = work.content
  return (
    <>
      <p className="text-sm font-bold text-emerald-900">
        {support.length ? '打开过' + support.map(key => supports[key]).join('、') : '未打开提示'}
      </p>
      <details className="text-sm leading-6">
        <summary className="cursor-pointer py-1 font-bold">回看当时的题目</summary>
        <p>{saved.goal}</p>
        <p lang="en">{saved.prompt}</p>
      </details>
      <p lang="en" className="text-lg leading-8 whitespace-pre-wrap wrap-anywhere">{body}</p>
    </>
  )
}
