'use client'

import { useMemo, useState } from 'react'
import { useHomeworkData } from '@rosie/tasks'
import { Check, ChevronDown, LearningIcon, Play, StickerCard, type LearningIconName } from '@rosie/ui'
import { Badge, Button, Flex, IconButton, Text } from '@rosie/ui/themes'
import { bubbleSubject, type SubjectKey } from '@/components/tree-demo/garden/model'
import { dayOf, isInstantHomework, timing, type TreeAction, type TreeData, type WorkStep } from '@/lib/time-tree/types'
import { cycleAvailableFrom, cycleHomeworkProgress, homeworkCycleKey, isCycleHomework } from '@/lib/time-tree/cycleHomework'
import { flowerQuestionProgress, usesCountFlowers, weeklyHomeworkStart } from '@/lib/time-tree/flowers'
import { homeworkContentRows, previewPractice } from '@/lib/time-tree/practicePreview'
import { availableCourseContent, periodicProgressLabel } from './kidStepCopy'
import { completionPreview, type TaskCompletions } from './useTaskCompletions'
import { nextBubbleDay } from './sceneState'
import TaskLearningContent from './TaskLearningContent'
import HomeworkReadingScope, { HomeworkReadingAction } from './HomeworkReadingScope'
import { dayPlanLabel, type HomeworkDayPlans } from '@/components/homework-board/dailyPlan'

const SUBJECT_ICON = {
  chinese: 'focus',
  math: 'calculator',
  english: 'wordCards',
  life: 'plan',
} satisfies Record<SubjectKey, LearningIconName>
const CHIP: Record<SubjectKey, string> = {
  chinese: 'bg-red-100',
  math: 'bg-amber-100',
  english: 'bg-blue-100',
  life: 'bg-green-100',
}
const ACTION_COLOR = { chinese: 'red', math: 'amber', english: 'blue', life: 'green' } as const
const SUBJECT_TONE = { chinese: 'danger', math: 'warning', english: 'sky', life: 'mint' } as const
const shortDate = (date: string) => date.slice(5).split('-').map(Number).join('/')

function taskMood(step: WorkStep, today: string, planDay?: string): { label: string; color: 'gray' | 'green' | 'amber' | 'orange' | 'blue'; available?: boolean } {
  if (step.skipped) return { label: '今天跳过', color: 'gray' }
  if (step.end && step.flowers) return { label: step.flowers.complete ? '整份做完' : '本次已收工', color: 'green' }
  if (step.end) return { label: '已完成', color: 'green' }
  if (step.subject === 'life' && step.scheduled !== today)
    return { label: step.scheduled > today ? '等待排期' : '已过期', color: 'gray' }
  if (step.flowers?.availableFrom && step.flowers.availableFrom > today) return { label: '等待排期', color: 'gray' }
  if (step.start) return { label: '进行中', color: 'amber', available: true }
  if (!step.planned) return { label: '先放着', color: 'gray' }
  if (isCycleHomework(step) && step.deadline < today) return { label: '可以补做', color: 'orange', available: true }
  if (homeworkCycleKey(step) && cycleAvailableFrom(step) > today) return { label: '等待排期', color: 'gray' }
  if (!homeworkCycleKey(step) && (planDay ?? step.planned) < today) return { label: '可以补做', color: 'orange', available: true }
  return { label: '待开始', color: 'blue', available: true }
}

function dayCompletion(step: WorkStep, today: string, questions: ReturnType<typeof flowerQuestionProgress>): { label: string; action?: TreeAction } {
  const progress = step.periodic
  if (progress?.mode === 'count') {
    const count = progress.repetitions.length
    if (count >= progress.target || (progress.groups.length && !progress.groups.some(group => group.availableFrom <= today)))
      return { label: '当前无法记录次数' }
    return { label: `完成第 ${count + 1} 次`, action: { kind: 'periodicProgress',
      periodicEdit: usesCountFlowers(step) ? 'saveRepeat' : 'repeat', expectedCount: count } }
  }
  if (progress) {
    const ready = progress.groups.find(group => group.availableFrom <= today && !progress.completed.includes(group.id) &&
      group.rowIds.length > 0 && group.rowIds.every(id => progress.checked.includes(id)))
    return ready ? { label: `完成${ready.label}`, action: { kind: 'periodicProgress', periodicEdit: 'finishGroup', rowId: ready.id } }
      : { label: '请先在任务卡片里勾完本课清单' }
  }
  if (step.flowers) {
    if (questions && questions.done < questions.total) return { label: '请先在任务卡片里完成本次题目' }
    return { label: weeklyHomeworkStart(step) ? '完成整份周作业' : '完成整份作业', action: { kind: 'collectFlowers', flowerSelection: { complete: true } } }
  }
  if (step.start) return { label: '结束计时并完成', action: { kind: 'finish', popOnFinish: step.slot !== null } }
  if (step.subject === 'life' || isInstantHomework(step)) return { label: '直接完成', action: { kind: 'pop' } }
  return { label: '直接完成', action: { kind: 'completeUntimed', popOnFinish: true } }
}

function taskAction(step: WorkStep, day: string, today: string): string {
  if (step.end || step.skipped) return '看看记录'
  if (step.crown) return '戳破完成'
  if (step.flowers?.availableFrom && step.flowers.availableFrom > today) return '查看进度'
  if (step.start) return '接着做'
  if (isCycleHomework(step) && step.deadline < today) return '补上它'
  if (homeworkCycleKey(step)) return cycleAvailableFrom(step) > today ? '查看进度' : '开始吧'
  if (!step.planned) return '选一天'
  if (day < today) return '补上它'
  if (day > today) return '先做做看'
  return '开始吧'
}

export type TaskCardListProps = {
  tree: TreeData
  steps: WorkStep[]
  onSelect: (id: string) => void
  completions: TaskCompletions
  busy: boolean
  cycles: ReturnType<typeof cycleHomeworkProgress>
  box?: 'wilt'
  day?: string
  plans?: HomeworkDayPlans
}

export default function TaskCardList({ tree, day: selectedDay, plans, steps, onSelect, completions, busy, cycles, box }: TaskCardListProps) {
  const homework = useHomeworkData()
  const [expandedId, setExpandedId] = useState<string | null>(null)
  const [refreshing, setRefreshing] = useState(false)
  const [refreshError, setRefreshError] = useState(false)
  const templates = useMemo(() => new Map(homework.data.map((item) => [item.id, item])), [homework.data])
  async function retryContents() {
    setRefreshing(true)
    setRefreshError(false)
    try { await homework.refresh() }
    catch { setRefreshError(true) }
    finally { setRefreshing(false) }
  }
  return <>
    {steps.map((step) => {
      const subject = bubbleSubject(step)
      const day = selectedDay ?? step.planned ?? step.scheduled
      const plan = plans?.get(step.id)
      const slice = plan?.days.get(day)
      const next = box && nextBubbleDay(step, tree.today)
      const attempt = completions.attemptFor(step)
      const preview = completionPreview(step, attempt)
      const dayComplete = slice ? slice.done === slice.total : preview.complete
      const saving = attempt?.status === 'saving' || attempt?.status === 'checking'
      const needsRetry = attempt?.status === 'unconfirmed' || attempt?.status === 'failed'
      const done = !!step.end || !!step.skipped
      const expanded = expandedId === step.id
      const detailsId = `day-task-details-${step.id}`
      const toggleLabel = `${expanded ? '收起' : '展开'}任务详情`
      const needsFlowerPreview = !!step.flowers && !step.periodic && !done && step.practice === undefined
      const practice = expanded || needsFlowerPreview ? previewPractice(tree, step, templates.get(step.occurrence.split('/')[0])) : null
      const content = expanded ? availableCourseContent(step, practice, tree.today) : null
      const needsTemplate = (expanded || needsFlowerPreview) && !done && step.practice === undefined && !tree.steps.some((peer) => peer.occurrence === step.occurrence && peer.practice !== undefined)
      const contentLoading = needsTemplate && (homework.isLoading || refreshing)
      const contentError = needsTemplate && (!!homework.error || refreshError)
      const questions = flowerQuestionProgress(step, step.practice ?? practice)
      const cycle = homeworkCycleKey(step)
      const progress = cycle && cycles.get(cycle)
      const badge = dayComplete && !step.end && !step.start ? { label: '当日已完成', color: 'green' as const, available: false }
        : taskMood(step, tree.today, slice ? day : undefined)
      const showStart = badge.available && (box === 'wilt' || (!step.start && step.subject !== 'life' && !isInstantHomework(step)))
      const makeupLabel = step.start ? '继续补做' : '补做'
      const planAction: TreeAction | undefined = slice?.available.length && !step.start
        ? { kind: 'boardProgress', boardProgress: { unitIds: slice.available, complete: true } } : undefined
      const completion = plan && !step.start ? { label: planAction ? '完成当日计划量' : badge.label, action: planAction }
        : !badge.available ? { label: badge.label, action: undefined }
        : needsFlowerPreview && (contentLoading || contentError) ? { label: '请先加载作业内容', action: undefined }
        : dayCompletion(step, tree.today, questions)
      const action = step.subject === 'life' && !badge.available ? '看看记录' : taskAction(step, day, tree.today)
      const retryAction = attempt?.status === 'unconfirmed' ? attempt.action : completion.action
      return (
        <StickerCard key={step.id} tone={step.crown ? 'violet' : SUBJECT_TONE[step.subject]} size="none" elevation="sm" radius="md">
          <div className="flex min-h-12 items-center gap-1 px-2 py-2 sm:gap-2 sm:px-3">
            <IconButton type="button" variant="ghost" color="gray" radius="full" className="shrink-0"
              style={{ width: 36, height: 36, margin: 0 }}
              title={completion.label} aria-label={`${completion.label}：${step.name}`}
              disabled={busy || saving || needsRetry || !completion.action}
              onClick={() => { if (completion.action) void completions.complete(step, completion.action) }}>
              <span aria-hidden="true" className={`grid size-5 place-items-center rounded-full border-2 ${dayComplete ? 'border-green-600 bg-green-100 text-green-800' : 'border-gray-400 bg-white'}`}>
                {dayComplete && <Check size={14} strokeWidth={3} />}
              </span>
            </IconButton>
            <span aria-hidden="true" className={`grid size-8 shrink-0 place-items-center rounded-full ${step.crown ? 'bg-violet-100' : CHIP[step.subject]}`}>
              {step.crown ? <LearningIcon name="crown" /> : <LearningIcon name={SUBJECT_ICON[step.subject]} />}
            </span>
            <div className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-x-2">
              <span className={`wrap-anywhere font-bold line-through motion-safe:transition-colors ${dayComplete ? 'text-text-secondary decoration-current' : 'decoration-transparent'}`}>{step.name}</span>
              <Text size="2" color="gray">
                {plan ? dayPlanLabel(plan, day, tree.today) : step.periodic ? periodicProgressLabel(step, 'detail', preview.count) : step.subject === 'life' ? '不计时' : `${weeklyHomeworkStart(step) ? '周目标 ' : ''}${step.minutes} 分钟`}
              </Text>
              {box && <Text size="1" color="gray" className="w-full">
                {step.priority} · {next && `${shortDate(next)} 可做 · `}{step.deadline === tree.today ? '今天' : shortDate(step.deadline)}截止
              </Text>}
            </div>
            {saving || attempt?.status === 'unconfirmed' ? <Badge role="status" color="gray" variant="soft" radius="full">
                {attempt.status === 'saving' ? '保存中' : attempt.status === 'checking' ? '核对中' : '待确认'}
              </Badge>
              : showStart && box === 'wilt' ? <Button type="button" color="blue" variant="solid" radius="full" size="2" className="shrink-0"
                aria-label={`${makeupLabel}：${step.name}，打开任务卡片`} onClick={() => onSelect(step.id)}>
                {makeupLabel}
              </Button>
              : showStart ? <IconButton type="button" color="blue" variant="solid" radius="full" size="2" className="shrink-0"
              title="开始" aria-label={`开始：${step.name}，打开任务卡片`} onClick={() => onSelect(step.id)}>
              <Play aria-hidden="true" size={15} fill="currentColor" />
            </IconButton> : <Badge variant="soft" radius="full" color={badge.color} className="shrink-0">{badge.label}</Badge>}
            <IconButton type="button" color="gray" variant="ghost" radius="full" size="2" className="shrink-0" style={{ margin: 0 }}
              title={toggleLabel} aria-label={`${toggleLabel}：${step.name}`} aria-expanded={expanded}
              aria-controls={expanded ? detailsId : undefined} onClick={() => setExpandedId(expanded ? null : step.id)}>
              <ChevronDown aria-hidden="true" size={16} className={`motion-safe:transition-transform ${expanded ? 'rotate-180' : ''}`} />
            </IconButton>
          </div>
          {needsRetry && <Flex align="center" gap="2" className="px-3 pb-2">
            <Text role="status" size="2" color="orange">
              {attempt.status === 'unconfirmed' ? '暂时无法确认是否已保存。' : '尚未查到这次进度。'}
            </Text>
            {retryAction && <Button type="button" size="2" radius="full" variant="soft" color="orange" disabled={busy}
              onClick={() => void completions.complete(step, retryAction)} aria-label={`重试保存：${step.name}`}>重试</Button>}
          </Flex>}
          {expanded && <HomeworkReadingScope rows={homeworkContentRows(contentLoading || contentError ? null : content)} disabled={busy}>
            <Flex id={detailsId} direction="column" gap="3" className="px-3 pb-3">
              <Text size="2" color="gray">{subject.label}{step.flowers && ` · ${step.periodic ? '时间花' : '🌸'} ${step.flowers.collected} 朵`}{questions && ` · ${questions.done}/${questions.total}`}</Text>
              {!step.periodic && progress && <Text size="2" color="gray">本周期完成 {progress.done}/{progress.total} 次</Text>}
              {step.end && <Text size="2" color="gray">完成于 {dayOf(step.end)} · {timing(step)}</Text>}
              <TaskLearningContent step={step} content={content} loading={contentLoading} error={contentError} />
              {contentError && <Button variant="soft" loading={refreshing} onClick={() => void retryContents()}>再翻开一次</Button>}
              <HomeworkReadingAction />
              {!showStart && !saving && <Button
                size="3"
                className="w-full"
                color={done ? 'gray' : step.crown ? 'pink' : ACTION_COLOR[step.subject]}
                variant={done ? 'soft' : 'solid'}
                disabled={busy}
                onClick={() => step.crown && completion.action ? void completions.complete(step, completion.action) : onSelect(step.id)}
                aria-label={`${action}：${step.name}`}
              >
                {action}
              </Button>}
            </Flex>
          </HomeworkReadingScope>}
        </StickerCard>
      )
    })}
  </>
}
