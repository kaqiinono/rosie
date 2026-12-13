'use client'

import { LearningIcon, LinkButton, StickerCard } from '@rosie/ui'
import { Badge, Button, Progress } from '@rosie/ui/themes'
import { assessments } from './course/assessments'
import { grades, yearProgress } from './course/catalog'
import { baselineTask, lessons, lessonTask, placements, suggestPractice, traitQuestions } from './tasks'
import {
  genres,
  modes,
  traits,
  type Genre,
  type Trait,
  type WorkSummary,
  type WritingTask,
} from './types'

interface ReportProps {
  works: WorkSummary[]
  onOpen: (id: string) => void
  onWrite: (task: WritingTask) => void
}

export default function WritingReport({ works, onOpen, onWrite }: ReportProps) {
  const completed = works.filter((work) => work.finished)
  const baseline = completed.find((work) => work.mode === 'baseline')
  const trial = works.find((work) => work.mode === 'baseline' && !work.finished)
  const placement = baseline?.placement ? placements[baseline.placement] : null
  const firstLesson = lessons.find((lesson) => lesson.id === placement?.next)
  const course = works.filter((work) => work.mode === 'lesson' || work.mode === 'transfer')
  const firstDraft = course.find((work) => !work.finished && work.task_key === firstLesson?.id)

  return (
    <div className="space-y-4">
      <StickerCard as="section" className="space-y-4">
        <h2 className="text-lg font-black">每日课 · 我的脚印</h2>
        {grades.map(grade => {
          const progress = yearProgress(grade, works)
          const samples = assessments(grade).map(({ task, name }) => ({
            name, sample: completed.find(work => work.task_key === task.id),
          }))
          return (
            <div key={grade} className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <strong>G{grade} · {progress.completed} / {progress.total} 课</strong>
                <span className="text-text-secondary text-sm">
                  学了 {progress.dates.size} 天 · 收录 {progress.finished} 篇
                </span>
              </div>
              <Progress
                aria-label={'G' + grade + ' 每日课程进度'} color={grade === 1 ? 'green' : 'blue'}
                value={progress.completed * 100 / progress.total}
              />
              <div className="flex flex-wrap gap-2">
                {samples.map(({ name, sample }) => sample && (
                  <Button key={name} size="2" color="violet" variant="soft" onClick={() => onOpen(sample.id)}>
                    {name} · {sample.support.length ? '用过提示' : '未开提示'}
                  </Button>
                ))}
              </div>
            </div>
          )
        })}
      </StickerCard>
      <StickerCard as="section" tone="mint" className="space-y-3">
        <h2 className="flex items-center gap-2 text-lg font-black">
          <LearningIcon name="learn" size={24} /> 我的起点
        </h2>
        {baseline ? (
          <div className="space-y-2">
            <p className="text-sm break-words">
              最近的试写《{baseline.title}》{' '}
              <Badge color="green" radius="full">
                {baseline.support.length ? '打开过提示' : '未打开提示'}
              </Badge>
            </p>
            {placement && firstLesson ? (
              <>
                <p className="font-bold">我的自评 · {placement.label}</p>
                <p className="text-sm">
                  建议从 G{firstLesson.grade}《{firstLesson.title}》开始。{placement.reason}
                </p>
              </>
            ) : (
              <p className="text-sm">这次还没有自评。和家人读一读，找找你最满意的一段。</p>
            )}
          </div>
        ) : (
          <p>用英语写一次忘不了的经历。收录时选一选自己写到了哪一步，看看可以从哪一课开始。</p>
        )}
        <div className="flex flex-wrap items-center gap-3">
          {trial || !firstLesson ? (
            <Button color="green" onClick={() => (trial ? onOpen(trial.id) : onWrite(baselineTask))}>
              {trial ? '继续试写' : baseline ? '再试写一次' : '去试写'}
            </Button>
          ) : (
            <Button
              color="green"
              onClick={() => (firstDraft ? onOpen(firstDraft.id) : onWrite(lessonTask(firstLesson)))}
            >
              {firstDraft ? '继续推荐课' : '试试推荐课'}
            </Button>
          )}
          {baseline && <LinkButton onClick={() => onOpen(baseline.id)}>读读我的试写</LinkButton>}
          {firstLesson && !trial && <LinkButton onClick={() => onWrite(baselineTask)}>再试写一次</LinkButton>}
        </div>
      </StickerCard>

      <StickerCard as="section">
        <h2 className="text-lg font-black">七种文体，我写过哪些？</h2>
        <p className="text-text-secondary my-2 text-sm">
          这里只统计「文体专项」里已收录的跟写和换题作品。每日课程和阶段试写单独记录。
        </p>
        <ul className="divide-kid-line divide-y-2">
          {(Object.keys(genres) as Genre[]).map((genre) => {
            const rows = course.filter((work) => work.genre === genre)
            const finished = rows.filter((work) => work.finished)
            const draft = rows.find((work) => !work.finished)
            const transfers = finished.filter((work) => work.mode === 'transfer')
            const helped = transfers.filter((work) => work.support.length > 0).length
            const next = suggestPractice(genre, finished, placement?.next)
            const action = draft
              ? '接着写'
              : next.grade
                ? `G${next.grade} · ${modes[next.mode]}`
                : '自由写作'
            return (
              <li
                key={genre}
                className="grid grid-cols-[1fr_auto] items-center gap-2 py-3 sm:grid-cols-[6rem_1fr_auto]"
              >
                <strong>{genres[genre]}</strong>
                <div className="text-text-secondary col-span-2 row-start-2 flex flex-wrap gap-x-3 text-sm tabular-nums sm:col-span-1 sm:row-start-auto">
                  <span>跟写 {finished.length - transfers.length} 篇</span>
                  <span>换题用过提示 {helped} 篇</span>
                  <span>换题未开提示 {transfers.length - helped} 篇</span>
                </div>
                <Button
                  variant="soft"
                  color={draft ? 'green' : 'blue'}
                  aria-label={`${genres[genre]} · ${action} · ${draft?.title ?? next.title}`}
                  onClick={() => (draft ? onOpen(draft.id) : onWrite(next))}
                >
                  {action}
                </Button>
              </li>
            )
          })}
        </ul>
      </StickerCard>

      <StickerCard as="section">
        <h2 className="text-lg font-black">我给自己打过的勾</h2>
        <p className="text-text-secondary mt-1 mb-3 text-sm">
          每篇作品的自评项会有所不同。收录时勾选做到了哪几项，就能在这里找到那篇作品。
        </p>
        <div className="grid gap-2 sm:grid-cols-2">
          {(Object.keys(traits) as Trait[]).map((trait) => {
            const marked = completed.filter((work) => work.traits.includes(trait))
            const latest = marked[0]
            return (
              <StickerCard key={trait} tone="paper" variant="soft" radius="md" size="sm">
                <div className="flex items-center justify-between gap-2">
                  <strong>{traits[trait]}</strong>
                  {latest && (
                    <Badge radius="full" color="green">
                      {marked.length} 篇
                    </Badge>
                  )}
                </div>
                <p className="text-text-secondary mt-1 text-sm">{traitQuestions[trait]}</p>
                {latest && (
                  <LinkButton onClick={() => onOpen(latest.id)}>
                    <span className="line-clamp-1 break-all">读《{latest.title}》</span>
                  </LinkButton>
                )}
              </StickerCard>
            )
          })}
        </div>
      </StickerCard>
    </div>
  )
}
