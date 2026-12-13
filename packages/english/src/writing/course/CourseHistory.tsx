'use client'

import { useState } from 'react'
import { Badge, Button } from '@rosie/ui/themes'
import type { WorkSummary, WritingWork } from '../types'
import CoachResponse from '../coach/CoachResponse'
import { dayAt, daysPerWeek, projectKey, years } from './catalog'
import type { CourseDay, CourseProject, CourseJournal } from './types'

export interface EarlierWorkProps {
  project: CourseProject
  works: WorkSummary[]
  onRead: (id: string) => Promise<WritingWork>
}

// Read a second manuscript only on request. The current editor stays mounted.
export function EarlierWork({ project, works, onRead, lookBack }: EarlierWorkProps & {
  lookBack: NonNullable<CourseDay[4]>
}) {
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(false)
  const [text, setText] = useState<string>()
  const note = lookBack === 'previousNote'
  const earlier = years[project.grade].filter(item => item.firstWeek < project.firstWeek)
  const source = note ? earlier.at(-1) : earlier.find(item =>
    works.some(work => work.finished && work.task_key === projectKey(item)))
  const work = source && works.find(item => item.finished && item.task_key === projectKey(source))
  if (!work) return note ? null : (
    <p className="text-text-secondary text-sm">也可以找一篇以前写在纸上的作品，或回想自己最早会写的一句话。</p>
  )
  async function read(id: string) {
    setLoading(true)
    setError(false)
    try {
      const { content } = await onRead(id)
      const excerpt = note ? content.journal?.entries.at(-1) : content.body
      if (excerpt) setText(excerpt)
      else setError(true)
    } catch {
      setError(true)
    } finally {
      setLoading(false)
    }
  }
  return (
    <div className="space-y-2">
      <Button variant="soft" color="violet" loading={loading} aria-expanded={Boolean(text)}
        onClick={() => text ? setText(undefined) : read(work.id)}>
        <span className="line-clamp-1">{text ? '收起' : '回看'}{note ? '上周的回应卡' : '《' + work.title + '》'}</span>
      </Button>
      {text && <p className="leading-7 whitespace-pre-wrap wrap-anywhere">{text}</p>}
      {error && <p role="alert" className="text-sm">暂时没有读到，可以重试，也可以接着写今天的想法。</p>}
    </div>
  )
}

export default function CourseHistory({ project, journal, dates }: {
  project: CourseProject
  journal: CourseJournal
  dates: string[]
}) {
  if (!journal.entries.length) return null
  return (
    <details className="text-sm leading-6">
      <summary className="cursor-pointer py-2 font-bold text-emerald-900">
        看以前的想法和正文 · {journal.entries.length} 课
      </summary>
      <ol className="space-y-2">
        {journal.entries.map((text, index) => {
          const { day, number, dayIndex, week, offset } = dayAt(project, index)
          const attempts = journal.choices[offset]
          const record = journal.coach?.[index]
          return (
            <li key={index} className="border-kid-line border-t-2 py-2">
              <div className="flex flex-wrap items-center gap-2">
                <Badge color="green" radius="full">{number} 周 · 第 {dayIndex + 1} 天</Badge>
                <strong>{day[0]}</strong>
                <span className="text-text-secondary text-xs">{dates[index]}</span>
                {journal.examples.includes(index) && <Badge color="violet" radius="full">读过示例</Badge>}
                {!!record?.hints && <Badge color="blue" radius="full">看过 {record.hints} 条提示</Badge>}
                {!!record?.reviews && <Badge color="violet" radius="full">AI 反馈 {record.reviews} 次</Badge>}
                {journal.materialViews?.includes(index) && <Badge color="violet" radius="full">翻过素材本</Badge>}
              </div>
              {dayIndex === 0 && (week.reading || journal.entries.length >= (offset + 1) * daysPerWeek) && (
                <details>
                  <summary className="cursor-pointer py-1 font-semibold text-emerald-900">
                    {week.reading ?? '重读本周示例'}
                  </summary>
                  <p lang="en" className="whitespace-pre-wrap">{week.model}</p>
                  <p>{week.notice}</p>
                </details>
              )}
              {dayIndex === 0 && attempts?.length > 0 && (
                <p className="text-text-secondary mt-1">
                  热身 · {attempts[0] === week.warmup[3] ? '第一次答对' : '第一次答错'} · {week.warmup[4]}
                </p>
              )}
              <p className="text-text-secondary mt-1">{day[1]}</p>
              <p className="text-text-secondary mt-1" lang="en">{day[2]}</p>
              <p className="mt-1 text-base leading-7 whitespace-pre-wrap wrap-anywhere">{text}</p>
              {record?.feedback && (
                <details className="mt-1">
                  <summary className="cursor-pointer py-1 font-semibold text-emerald-900">回看这课最后一次反馈</summary>
                  <CoachResponse feedback={record.feedback} changed={record.changed} />
                </details>
              )}
            </li>
          )
        })}
      </ol>
    </details>
  )
}
