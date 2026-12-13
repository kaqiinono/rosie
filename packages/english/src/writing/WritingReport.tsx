'use client'

import { useTodayStr } from '@rosie/core'
import { LearningIcon, LinkButton, StickerCard } from '@rosie/ui'
import { Badge, Button, Progress } from '@rosie/ui/themes'
import AssessmentComparison, { type ComparisonProps } from './course/AssessmentComparison'
import IndependenceReport from './independence/IndependenceReport'
import { delayedPractice, genreWorks, isCurriculumWork, latestTopics } from './independence/practice'
import FamilyReport from './family/FamilyReport'
import { grades, yearProgress } from './course/catalog'
import type { LessonHelp } from './coach/types'
import { baselineTask, lessons, lessonTask, placements, traitQuestions } from './tasks'
import {
  genres,
  traits,
  workLabel,
  type Trait,
} from './types'

export type ReportProps = ComparisonProps

export default function WritingReport(props: ReportProps & { owner: string }) {
  const { works, onOpen, onWrite } = props
  const grade = props.reportGrade ?? props.grade
  const today = useTodayStr()
  const later = delayedPractice(works, grade, today)
  const completed = works.filter((work) => work.finished)
  const trials = works.filter(work => work.task_key === baselineTask.id &&
    work.mode === baselineTask.mode && work.genre === baselineTask.genre)
  const baseline = trials.find(work => work.finished)
  const trial = trials.find(work => !work.finished)
  const placement = baseline?.placement ? placements[baseline.placement] : null
  const firstLesson = lessons.find((lesson) => lesson.id === placement?.next)
  const course = genreWorks(works, grade)
  const startingWorks = works.filter(work => work.task_key === firstLesson?.id && isCurriculumWork(work))
  const firstDraft = startingWorks.find(work => !work.finished)
  const collected = startingWorks.find(work => work.finished)

  return (
    <div className="space-y-4">
      <FamilyReport {...props} grade={grade} />
      <AssessmentComparison {...props} reportGrade={grade} />
      <IndependenceReport works={works} onOpen={onOpen} />
      <StickerCard as="section" className="space-y-4">
        <h2 className="text-lg font-black">每日课 · 我的脚印</h2>
        {grades.map(grade => {
          const progress = yearProgress(grade, works)
          const recorded = progress.projects
            .flatMap(item => item.work?.lesson_help?.slice(0, item.completed) ?? [])
            .filter((help): help is LessonHelp => !!help)
          const unassisted = recorded.filter(help => !help.model && !help.hints && !help.reviews && !help.material).length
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
              {recorded.length > 0 && (
                <details className="text-sm leading-6">
                  <summary className="cursor-pointer py-1 font-semibold text-emerald-900">
                    {recorded.length} 课有记录，其中 {unassisted} 课未打开额外帮助
                  </summary>
                  <p>看示例 {recorded.filter(help => help.model).length} 课 ·
                    本课提示 {recorded.reduce((n, help) => n + help.hints, 0)} 条 ·
                    AI 反馈 {recorded.reduce((n, help) => n + help.reviews, 0)} 次 ·
                    翻素材本 {recorded.filter(help => help.material).length} 课
                  </p>
                  <p className="text-text-secondary">只统计已完成课程里的可选帮助。必读材料和没有记录的旧课不计入。</p>
                </details>
              )}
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
                  {collected ? `已收录 G${firstLesson.grade}《${firstLesson.title}》。` :
                    `建议从 G${firstLesson.grade}《${firstLesson.title}》开始。${placement.reason}`}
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
              onClick={() => firstDraft ? onOpen(firstDraft.id) : collected ? onOpen(collected.id) : onWrite(lessonTask(firstLesson))}
            >
              {firstDraft ? '继续推荐课' : collected ? '读推荐课作品' : '试试推荐课'}
            </Button>
          )}
          {baseline && <LinkButton onClick={() => onOpen(baseline.id)}>读读我的试写</LinkButton>}
          {firstLesson && !trial && <LinkButton onClick={() => onWrite(baselineTask)}>再试写一次</LinkButton>}
        </div>
      </StickerCard>

      <StickerCard as="section">
        <h2 className="text-lg font-black">G{grade} · 七种文体，我写过哪些？</h2>
        <p className="text-text-secondary my-2 text-sm">
          跟写和换题每题只看最近一次收录。换题包括立即换题和隔几天再写的题目。
        </p>
        <ul className="divide-kid-line divide-y-2">
          {lessons.filter(lesson => lesson.grade === grade).map(lesson => {
            const { genre } = lesson
            const rows = course.filter((work) => work.genre === genre)
            const finished = latestTopics(rows)
            const draft = rows.find((work) => !work.finished)
            const transfers = finished.filter((work) => work.mode !== 'lesson')
            const helped = transfers.filter((work) => work.support.length > 0).length
            const next = !finished.some(work => work.mode === 'lesson') ? lessonTask(lesson)
              : !finished.some(work => work.mode === 'transfer') ? lessonTask(lesson, true)
                : later.find(item => item.ready && item.task.genre === genre)?.task
            const action = draft ? '接着写' : next ? workLabel(next.id, next.mode) : '读最近一篇'
            return (
              <li
                key={genre}
                className="grid grid-cols-[1fr_auto] items-center gap-2 py-3 sm:grid-cols-[6rem_1fr_auto]"
              >
                <strong>{genres[genre]}</strong>
                <div className="text-text-secondary col-span-2 row-start-2 flex flex-wrap gap-x-3 text-sm tabular-nums sm:col-span-1 sm:row-start-auto">
                  <span>跟写 {finished.length - transfers.length} 题</span>
                  <span>换题用过提示 {helped} 题</span>
                  <span>换题未开提示 {transfers.length - helped} 题</span>
                </div>
                <Button
                  variant="soft"
                  color={draft ? 'green' : 'blue'}
                  aria-label={`${genres[genre]} · ${action} · ${(draft ?? next ?? finished[0]).title}`}
                  onClick={() => draft ? onOpen(draft.id) : next ? onWrite(next) : onOpen(finished[0].id)}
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
