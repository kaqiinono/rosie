'use client'

import Image from 'next/image'
import { useState } from 'react'
import { useTodayStr } from '@rosie/core'
import { businessDate } from '@rosie/core/calendar'
import { LearningIcon, PageShell, StickerCard } from '@rosie/ui'
import { Badge, Button, Progress, Tabs } from '@rosie/ui/themes'
import SkillPractice from './SkillPractice'
import WritingReport from './WritingReport'
import { currentGrade } from './course/catalog'
import { AssessmentShelf, CourseMap, CourseToday } from './course/CourseShelf'
import {
  dailyTask, diaryTask, freeTask, grades, lessons, lessonTask, pictureTask, suggestToday,
} from './tasks'
import { genres, modes, stages, workLabel, type Grade, type WorkSummary, type WritingTask } from './types'

const panels = { today: '今天', class: '课堂', library: '作品集', report: '成长' }
export type Panel = keyof typeof panels
interface Props {
  works: WorkSummary[]
  panel: Panel
  grade: Grade
  onGrade: (grade: Grade) => void
  onPanel: (panel: Panel) => void
  onOpen: (id: string) => void
  onWrite: (task: WritingTask) => void
}

export default function WritingHome(props: Props) {
  const { panel, onPanel } = props
  return (
    <PageShell title="英语作文" width="narrow" showAccount>
      <Tabs.Root value={panel} onValueChange={tab => onPanel(tab as Panel)}>
        <Tabs.List size="2" color="green" aria-label="我的作文本">
          {Object.entries(panels).map(([id, label]) => (
            <Tabs.Trigger key={id} value={id} style={{ flex: 1 }}>{label}</Tabs.Trigger>
          ))}
        </Tabs.List>
        <div className="pt-4">
          <Tabs.Content value="today"><Today {...props} /></Tabs.Content>
          <Tabs.Content value="class"><Classroom {...props} /></Tabs.Content>
          <Tabs.Content value="library"><Library {...props} /></Tabs.Content>
          <Tabs.Content value="report"><WritingReport {...props} /></Tabs.Content>
        </div>
      </Tabs.Root>
    </PageShell>
  )
}

const choices = [
  { task: freeTask, hint: '从空白页开始', art: '/math-adventure/notes.webp', tone: 'violet' },
  { task: diaryTask, hint: '记下今天的一刻', art: '/english-adventure/plan.webp', tone: 'peach' },
  { task: pictureTask, hint: '看看门里藏着谁', art: '/home-stickers/story-house.webp', tone: 'sky' },
] as const

function Today({ works, onOpen, onWrite, onPanel, grade, onGrade }: Props) {
  const day = useTodayStr()
  const dailyGrade = grade === 1 || grade === 2 ? grade : currentGrade(works)
  const draft = works.find(work => !work.finished && !work.task_key.startsWith('ws-v1-g'))
  const nextTask = suggestToday(works)
  const warmup = dailyTask(day)
  const daily = works.find(work => work.task_key === warmup.id)
  const pictureDraft = works.find(work => !work.finished && work.task_key === pictureTask.id)

  return (
    <div className="space-y-5">
      <CourseToday
        grade={dailyGrade} works={works} onGrade={onGrade} onWrite={onWrite} onOpen={onOpen}
        onMap={() => { onGrade(dailyGrade); onPanel('class') }}
      />
      {(draft || nextTask.mode !== 'baseline') && (
        <StickerCard tone="sky" className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="text-text-secondary text-sm">{draft ? '上次写到 · ' + stages[draft.stage] : '文体专项'}</p>
            <h2 className="line-clamp-2 text-lg font-black wrap-anywhere">{draft?.title ?? nextTask.title}</h2>
          </div>
          <Button color="blue" variant="soft" onClick={() => draft ? onOpen(draft.id) : onWrite(nextTask)}>
            {draft ? '接着写' : '去练习'}
          </Button>
        </StickerCard>
      )}

      <StickerCard as="section" className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0 flex-1 basis-48">
          <div className="mb-1 flex flex-wrap items-center gap-2">
            <Badge color="amber" radius="full">每日练笔</Badge>
            <h2 className="text-lg font-black">{warmup.title}</h2>
          </div>
          <p className="text-text-secondary text-sm">{warmup.goal}</p>
        </div>
        <Button size="3" variant="soft" onClick={() => daily ? onOpen(daily.id) : onWrite(warmup)}>
          {daily ? daily.finished ? '读读作品' : '继续练笔' : '写几句'}
        </Button>
      </StickerCard>

      <section>
        <h2 className="mb-3 text-xl font-black">我想自己写</h2>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {choices.map(({ task, hint, art, tone }, index) => (
            <StickerCard
              key={task.id} tone={tone} elevation="sm" as="article"
              className={index === 0 ? 'col-span-2 flex flex-row-reverse items-center justify-between gap-2 sm:col-span-1 sm:flex-col sm:items-start' : 'flex flex-col items-start justify-between gap-2'}
            >
              <Image src={art} alt="" width={64} height={64} unoptimized className="size-14 self-end object-contain" />
              <div>
                <h3 className="text-lg font-black">{modes[task.mode]}</h3>
                <p className="text-text-secondary mt-0.5 mb-3 text-sm">{hint}</p>
                <Button variant="soft" color="gray" onClick={() => onWrite(task)}>
                  {task.mode === 'picture' && pictureDraft ? '接着写' : '新写一篇'}
                </Button>
              </div>
            </StickerCard>
          ))}
        </div>
      </section>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button variant="soft" color="green" onClick={() => onPanel('class')}>
          <LearningIcon name="focus" />选一节 Write Source 课
        </Button>
        <Button variant="ghost" color="gray" onClick={() => onPanel('library')}>
          已收录 {works.filter(work => work.finished).length} 篇
        </Button>
      </div>
    </div>
  )
}

function Classroom({ grade, onGrade, works, onWrite, onOpen }: Props) {
  const [section, setSection] = useState('daily')
  const courseGrade = grade === 1 || grade === 2 ? grade : null
  const showUnits = !courseGrade || section === 'units'
  const units = lessons.filter(lesson => lesson.grade === grade)
  const finished = new Set(works.filter(w => w.finished).map(w => w.task_key))
  const drafts = new Set(works.filter(w => !w.finished).map(w => w.task_key))
  const count = units.filter(lesson => finished.has(lesson.id)).length
  return (
    <div className="space-y-4">
      <StickerCard tone="mint" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-xl font-black text-emerald-950">Write Source</h2>
          {showUnits && <span className="text-sm font-bold text-emerald-900">跟写已完成 {count} / {units.length}</span>}
        </div>
        <div role="group" aria-label="选择年级" className="grid grid-cols-3 gap-2 sm:grid-cols-6">
          {grades.map(value => (
            <Button
              key={value} color="green" size="3" aria-pressed={grade === value}
              variant={grade === value ? 'solid' : 'soft'} onClick={() => onGrade(value)}
            >
              G{value}
            </Button>
          ))}
        </div>
        {courseGrade && (
          <div className="flex flex-wrap gap-2" role="group" aria-label="学习方式">
            {Object.entries({ daily: '每日课表', units: '文体专项', check: '阶段试写' }).map(([key, label]) => (
              <Button
                key={key} aria-pressed={section === key} onClick={() => setSection(key)}
                color="violet" variant={section === key ? 'solid' : 'soft'}
              >{label}</Button>
            ))}
          </div>
        )}
        {showUnits && (
          <>
            <Progress aria-label="本册跟写完成进度" value={count * 100 / units.length} color="green" />
            <p className="text-sm text-emerald-950">跟着范例学一种写法，再换个题目自己试。可以从任意一课开始。</p>
          </>
        )}
      </StickerCard>
      {courseGrade && section === 'daily' && (
        <CourseMap key={grade} grade={courseGrade} works={works} onOpen={onOpen} onWrite={onWrite} />
      )}
      {courseGrade && section === 'check' && (
        <AssessmentShelf grade={courseGrade} works={works} onOpen={onOpen} onWrite={onWrite} />
      )}
      {showUnits && (
        <>
          <details>
            <summary className="cursor-pointer py-2 font-bold text-emerald-900">写作训练营 · 先练一句或一段</summary>
            <SkillPractice grade={grade} onWrite={onWrite} />
          </details>
          <h2 className="text-xl font-black">G{grade} · 写作课堂</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            {units.map(lesson => {
              const transfer = lessonTask(lesson, true)
              return (
                <StickerCard key={lesson.id} as="article" className="flex flex-col items-start gap-2">
                  <div className="flex items-center gap-2">
                    <Badge color="green" radius="full">{genres[lesson.genre]}</Badge>
                    <span className="text-text-secondary text-xs">教材第 {lesson.pages} 页</span>
                  </div>
                  <h3 className="text-lg font-bold">{lesson.title}</h3>
                  <p className="text-text-secondary mb-2 text-sm leading-6">{lesson.goal}</p>
                  <div className="mt-auto flex flex-wrap gap-2">
                    <Button color="green" onClick={() => onWrite(lessonTask(lesson))}>
                      {drafts.has(lesson.id) ? '继续跟写' : finished.has(lesson.id) ? '再跟写一次' : '跟着写'}
                    </Button>
                    <Button color="violet" variant="soft" onClick={() => onWrite(transfer)}>
                      {drafts.has(transfer.id) ? '继续换题' : finished.has(transfer.id) ? '再试一次' : '换题写'}
                    </Button>
                  </div>
                </StickerCard>
              )
            })}
          </div>
        </>
      )}
    </div>
  )
}

function Library({ works, onOpen, onWrite }: Props) {
  const [filter, setFilter] = useState<'all' | 'draft' | 'done'>('all')
  const filtered = works.filter(w => filter === 'all' || w.finished === (filter === 'done'))
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-black">我的作品集</h2>
        <div className="flex gap-2" role="group" aria-label="筛选作品">
          {(['all', 'draft', 'done'] as const).map(value => (
            <Button
              key={value} color="green" variant={filter === value ? 'solid' : 'soft'}
              aria-pressed={filter === value} onClick={() => setFilter(value)}
            >
              {{ all: '全部', draft: '草稿', done: '已收录' }[value]}
            </Button>
          ))}
        </div>
      </div>
      {!filtered.length && (
        <StickerCard tone="paper" variant="dashed" className="space-y-3 text-center">
          <p>{works.length ? '这里暂时没有作品。' : '你的第一篇作品，会从哪句话开始呢？'}</p>
          <Button color="green" onClick={() => onWrite(freeTask)}>新写一篇</Button>
        </StickerCard>
      )}
      {filtered.map(work => (
        <StickerCard key={work.id} as="article" className="flex items-center justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <Badge radius="full" color={work.finished ? 'green' : 'amber'}>
                {work.finished ? '已收录' : '草稿 · ' + stages[work.stage]}
              </Badge>
              <span className="text-text-secondary text-xs">
                {workLabel(work.task_key, work.mode)} · {businessDate(work.updated_at)}
              </span>
            </div>
            <h3 className="line-clamp-2 text-lg font-bold wrap-anywhere">{work.title}</h3>
          </div>
          <Button variant="soft" color="green" className="shrink-0" onClick={() => onOpen(work.id)}>
            {work.finished ? '读一读' : '接着写'}
          </Button>
        </StickerCard>
      ))}
    </div>
  )
}
