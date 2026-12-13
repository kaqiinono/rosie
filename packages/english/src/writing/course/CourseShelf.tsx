'use client'

import Image from 'next/image'
import { useState } from 'react'
import { useTodayStr } from '@rosie/core'
import { LearningIcon, StickerCard } from '@rosie/ui'
import { Badge, Button, Progress } from '@rosie/ui/themes'
import type { WorkSummary, WritingTask } from '../types'
import { assessments } from './assessments'
import { courseTask, dayAt, daysPerWeek, grades, weeksPerTerm, yearProgress } from './catalog'
import { dayKinds, type CourseGrade } from './types'

type ShelfProps = {
  grade: CourseGrade
  works: WorkSummary[]
  onWrite: (task: WritingTask) => void
  onOpen: (id: string) => void
}

export function CourseToday({
  grade, works, onWrite, onGrade, onMap, onOpen,
}: ShelfProps & { onGrade: (value: CourseGrade) => void; onMap: () => void }) {
  const today = useTodayStr()
  const { next, completed, total, projects } = yearProgress(grade, works)
  const current = next && dayAt(next.project, next.completed)
  const todayCount = projects.flatMap(item => item.dates).filter(date => date === today).length
  const checkpoint = assessments(grade).filter(item => item.week * daysPerWeek <= completed).at(-1)
  const trial = works.find(item => item.task_key === checkpoint?.task.id)
  return (
    <section className="space-y-3">
      <StickerCard tone="mint" elevation="lg" className="relative isolate overflow-hidden sm:p-7">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-sm font-black text-emerald-900">Write Source · 每日写作</span>
          <div role="group" aria-label="每日课程年级" className="flex gap-1.5">
            {grades.map(value => (
              <Button
                key={value} color="green" aria-pressed={grade === value}
                variant={value === grade ? 'solid' : 'soft'} onClick={() => onGrade(value)}
              >
                G{value}
              </Button>
            ))}
          </div>
        </div>
        <div className="my-4 flex min-h-38 items-center">
          <div className="min-w-0 flex-1 space-y-2">
            <Badge color="green" radius="full" size="2">
              {todayCount ? '今天已学 ' + todayCount + ' 课' : current ? '第 ' + current.number + ' 周 · 第 ' + (current.dayIndex + 1) + ' 天' : '学年完成'}
            </Badge>
            <h2 className="text-2xl leading-tight font-black text-emerald-950 sm:text-3xl">
              {current ? current.day[0] : '我的 G' + grade + ' 作品书'}
            </h2>
            <p className="text-sm leading-relaxed font-semibold text-emerald-900 sm:text-base">
              {current ? current.week.title + ' · ' + dayKinds[current.day[3]] : '这一册学完了，翻翻你最早的作品吧。'}
            </p>
            {next ? (
              <Button size="3" color="green" onClick={() => onWrite(courseTask(next.project))}>
                <LearningIcon name="learn" />
                {todayCount ? '再学一课' : next.work ? '接着学' : completed ? '开始今天的课' : '开始第一课'}
              </Button>
            ) : (
              <Button color="green" size="3" onClick={onMap}>回看课程</Button>
            )}
          </div>
          <div className="relative w-[34%] max-w-48 shrink-0">
            <span aria-hidden className="absolute inset-0 -z-10 rounded-full bg-emerald-100" />
            <Image src="/english-adventure/rosie-reading.webp" width={210} height={210} alt="" unoptimized />
          </div>
        </div>
        <div className="flex items-center justify-between gap-2 pb-2">
          <span className="text-sm font-bold text-emerald-950 tabular-nums">{completed} / {total} 课</span>
          <Button variant="ghost" color="green" onClick={onMap}>查看 36 周课表</Button>
        </div>
        <Progress color="green" value={completed * 100 / total} aria-label={'G' + grade + ' 每日课进度'} />
      </StickerCard>
      {checkpoint && !trial?.finished && (
        <div className="flex flex-wrap items-center justify-between gap-3 px-1">
          <p className="text-text-secondary text-sm">可选 · {checkpoint.name}《{checkpoint.task.title}》</p>
          <Button variant="soft" color="violet" onClick={() => trial ? onOpen(trial.id) : onWrite(checkpoint.task)}>
            {trial ? '继续试写' : '独立写一段'}
          </Button>
        </div>
      )}
    </section>
  )
}

export function CourseMap({ grade, works, onWrite, onOpen }: ShelfProps) {
  const { next, projects, total, completed } = yearProgress(grade, works)
  const firstWeek = next ? dayAt(next.project, next.completed).number : 36
  const [term, setTerm] = useState(Math.floor((firstWeek - 1) / weeksPerTerm))
  const rows = projects.flatMap(item => item.project.weeks.map((week, index) => ({
    ...item, week, number: item.project.firstWeek + index, offset: index * daysPerWeek,
  })))
  const visible = rows.slice(term * weeksPerTerm, (term + 1) * weeksPerTerm)
  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-black">每日课程 · 36 周</h2>
        <span className="text-sm font-bold text-emerald-900">已学 {completed} / {total} 课</span>
      </div>
      <p className="text-text-secondary text-sm leading-relaxed">
        每周 5 课。选一篇喜欢的作品，从第一步开始写。写到哪儿，下次就从哪儿继续。
      </p>
      <div className="grid grid-cols-4 gap-1.5" role="group" aria-label="选择课表周次">
        {[0, 1, 2, 3].map(value => (
          <Button
            key={value} color="green" aria-pressed={term === value}
            variant={term === value ? 'solid' : 'soft'} onClick={() => setTerm(value)}
          >
            {value * weeksPerTerm + 1}–{(value + 1) * weeksPerTerm} 周
          </Button>
        ))}
      </div>
      {visible.map(({ project, week, number, offset, work, completed: done }) => {
        const count = Math.max(0, Math.min(daysPerWeek, done - offset))
        const active = number === firstWeek && next
        const current = !work?.finished && dayAt(project, done)
        const action = !current ? '读作品'
          : current.number !== number ? '从第 ' + current.number + ' 周' + (work ? '继续' : '开始')
            : work ? '接着写' : '开始'
        return (
          <StickerCard key={number} tone={active ? 'mint' : 'white'} as="article" elevation="sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0 flex-1 basis-44">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge radius="full" color={active ? 'green' : 'gray'}>第 {number} 周</Badge>
                  <span className="text-text-secondary text-xs">已学 {count} / 5 课</span>
                </div>
                <h3 className="mt-1 text-base font-black">{week.title}</h3>
              </div>
              <Button
                color="green" variant={active ? 'solid' : 'soft'}
                onClick={() => work ? onOpen(work.id) : onWrite(courseTask(project))}
              >
                {action}
              </Button>
            </div>
            <details open={active ? true : undefined} className="text-sm">
              <summary className="cursor-pointer pt-2 font-semibold text-emerald-900">
                作品《{week.project}》
              </summary>
              <ol className="mt-2 space-y-2">
                {week.days.map(([title, , , kind], i) => (
                  <li key={i} className="flex items-center gap-2">
                    <Badge radius="full" color={i < count ? 'green' : 'gray'}>
                      {i < count ? '已学' : '第 ' + (i + 1) + ' 天'}
                    </Badge>
                    <span className="flex-1">{title}</span>
                    <span className="text-text-secondary">{dayKinds[kind]}</span>
                  </li>
                ))}
              </ol>
              <p className="text-text-secondary mt-3 text-xs">
                Write Source G{grade} · {week.pages} · {week.warmup[0]}
              </p>
            </details>
          </StickerCard>
        )
      })}
    </section>
  )
}

export function AssessmentShelf({ grade, works, onWrite, onOpen }: ShelfProps) {
  return (
    <section className="space-y-3">
      <h2 className="text-lg font-black">G{grade} · 四次独立写作</h2>
      <p className="text-text-secondary text-sm leading-relaxed">
        按 Assessment 的写作题型另编。第一次和最后一次写经历，中间两次写步骤。可以对照前后作品，看看哪些话已经会自己写。
      </p>
      {assessments(grade).map(({ week, name, task }) => {
        const latest = works.find(work => work.task_key === task.id)
        const previous = works.find(work => work.finished && work.task_key === task.id)
        return (
          <StickerCard as="article" key={name} className="space-y-2">
            <Badge radius="full" color="violet">{name} · {week ? '建议第 ' + week + ' 周后' : '开始前'}</Badge>
            <h3 className="font-black">{task.title}</h3>
            <p className="text-sm">{task.goal}</p>
            <div className="flex flex-wrap gap-2">
              <Button color="green" onClick={() => onWrite(task)}>
                {!latest ? '去试写' : latest.finished ? '再写一次' : '继续试写'}
              </Button>
              {previous && (
                <Button variant="soft" color="violet" onClick={() => onOpen(previous.id)}>
                  读上次作品 · {previous.support.length ? '用过提示' : '未开提示'}
                </Button>
              )}
            </div>
          </StickerCard>
        )
      })}
    </section>
  )
}
