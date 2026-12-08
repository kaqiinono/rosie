'use client'

import { useId, useRef, useState, type ReactNode } from 'react'
import { AppDialog } from '@rosie/ui'
import { Button, Checkbox, Flex, Select, Switch, Text, TextArea, TextField } from '@rosie/ui/themes'
import {
  EMPTY_HOMEWORK,
  HOMEWORK_CYCLES,
  HOMEWORK_SUBJECTS,
  HOMEWORK_WEEKDAYS,
  HOMEWORK_WEEKDAY_ORDER,
  MAX_HOMEWORK_MINUTES,
  HOMEWORK_PRIORITIES,
  describeNextHomeworkDates,
  homeworkIncludesWeekends,
  needsCycleStart,
  supportsPeriodMode,
  usesCycleCount,
  validateHomework,
  withCycle,
  type Homework,
  type HomeworkCycle,
  type HomeworkCompletionMode,
  type HomeworkInput,
  type HomeworkPriority,
  type HomeworkSubject,
} from '../../homework'
import PracticeEntryPicker from './PracticeEntryPicker'
import { localDate } from '../../time'
import { defaultPracticeProgression, practiceAmountCalculation, suggestedPracticeAmount, validatePracticeProgression } from '../../practiceProgression'
import { hasPeriodCourse, periodCourseGroups, refreshPracticeBinding } from '../../periodCourseGroups'
import { usePracticeEntries } from '../../usePracticeEntries'
import type { PracticeBinding, PracticeProgression } from '../../practiceEntries'
import { homeworkDateAt, homeworkDayCount, homeworkPeriod, homeworkScheduleSnapshot, nextHomeworkDate, shiftHomeworkDate } from '../../homeworkSchedule'

type Props = {
  /** 传入表示编辑；缺省为新增。 */
  homework?: Homework
  describeNextCourseStart?: (homework: Homework) => string
  onSave: (input: HomeworkInput) => Promise<void>
  onClose: () => void
}

function customWindowDraft(input: HomeworkInput): HomeworkInput {
  if (input.cycle !== 'custom') return input
  if (input.subject === 'life') return { ...input, times_per_week: 1, completion_mode: null }
  const binding = input.practice_binding
  const rule = binding?.progression
  let practice = binding
  if (binding?.rows.length && !rule) {
    practice = { ...binding, progression: { ...defaultPracticeProgression(localDate()), amountSource: 'auto' } }
  } else if (binding && rule?.mode === 'homework') {
    practice = { ...binding, progression: { ...rule, mode: 'daily' } }
  }
  return { ...input, times_per_week: null, times_per_cycle: null,
    completion_mode: binding?.rows.length ? 'checklist' : 'count',
    practice_binding: practice,
  }
}

function toInput(homework?: Homework): HomeworkInput {
  if (!homework) return { ...EMPTY_HOMEWORK, schedule_include_weekends: false }
  return {
    name: homework.name,
    subject: homework.subject,
    cycle: homework.cycle,
    completion_mode: homework.completion_mode ?? null,
    include_weekends: homework.include_weekends ?? true,
    schedule_include_weekends: homeworkIncludesWeekends(homework),
    times_per_week: homework.times_per_week,
    times_per_cycle: homework.times_per_cycle,
    priority: homework.priority,
    start_weekday: homework.start_weekday,
    end_weekday: homework.end_weekday,
    start_date: homework.start_date,
    end_date: homework.end_date,
    estimated_minutes: homework.estimated_minutes,
    notes: homework.notes,
    enabled: homework.enabled,
    practice_binding: homework.practice_binding ?? null,
  }
}

function defaultPeriodMode(binding?: PracticeBinding | null): HomeworkCompletionMode {
  return binding && hasPeriodCourse(binding.rows) ? 'checklist' : 'count'
}

function progressionChanged(previous: PracticeBinding | null | undefined, binding: PracticeBinding, rule: PracticeProgression) {
  const old = previous?.progression
  return !previous || !old || previous.key !== binding.key || previous.startId !== binding.startId ||
    rule.enabled !== old.enabled || rule.mode !== old.mode || (rule.amount ?? 1) !== (old.amount ?? 1) ||
    rule.weekday !== old.weekday || rule.skipWeekends !== old.skipWeekends ||
    JSON.stringify(rule.schedule) !== JSON.stringify(old.schedule ? homeworkScheduleSnapshot(old.schedule) : undefined)
}

/** Convert an existing row start when the user adopts course-level progression. */
function periodBinding(binding?: PracticeBinding | null): PracticeBinding | null {
  if (!binding?.rows.length) return binding ?? null
  const group = periodCourseGroups(binding.rows).find(item => item.rows.some(row => row.id === binding.startId))
  const previous = binding.progression
  const manual = previous?.amountSource === 'manual' || (!previous?.amountSource && (previous?.amount ?? 1) > 1)
  return {
    ...binding,
    startId: group?.rows[0].id ?? null,
    progression: {
      ...defaultPracticeProgression(localDate(), true),
      amountSource: manual ? 'manual' : 'auto',
      ...(manual ? { amount: previous?.amount } : {}),
    },
  }
}

function checklistDailyHint(input: HomeworkInput, today: string) {
  const binding = input.practice_binding
  if (!binding?.startId) return '选好起始课程后，这里会显示周期内每日建议完成量。'
  const amount = binding.progression?.amount ?? 1
  if (!Number.isSafeInteger(amount) || amount < 1) return null
  const startWeekday = input.start_weekday
  if (input.cycle === 'weekly' && (startWeekday == null || input.end_weekday == null)) return null
  if (needsCycleStart(input.cycle) && (!input.start_date || !Number.isFinite(Date.parse(input.start_date)))) return null

  const window = homeworkPeriod(input, input.start_date ?? today)
  if (!window || window.span < 1) return null
  const groups = periodCourseGroups(binding.rows, binding.startId)
  const start = groups.findIndex(group => group.rows.some(row => row.id === binding.startId))
  if (start < 0) return null
  const batches = binding.progression?.enabled && binding.progression.mode === 'weekly' ? Math.ceil(window.span / 7) : 1
  const selected = groups.slice(start, start + batches * amount)
  const rows = selected.flatMap(group => group.rows)
  let unit = '项'
  let total = selected.length
  if (rows.every(row => row.values.problemId)) {
    unit = '题'
    total = new Set(rows.map(({ values }) => JSON.stringify([values.grade, values.seq, values.section, values.problemId]))).size
  } else if (rows.every(row => row.values.sentenceId)) {
    unit = '句'
    total = new Set(rows.map(({ values }) => JSON.stringify([values.key, values.sentenceId]))).size
  } else if (rows.every(row => row.values.word)) {
    unit = '词'
    total = new Set(rows.map(row => row.values.word)).size
  }

  const includeWeekends = homeworkIncludesWeekends(input)
  const span = homeworkDayCount(window.start, window.end, includeWeekends)
  if (span === 0) return null
  const prefix = `每日建议完成量（按所选起点估算） · ${span} 天共 ${total} ${unit}`
  const perDay = Math.floor(total / span)
  const extraDays = total % span
  if (!extraDays) return `${prefix}，每天 ${perDay} ${unit}。`
  if (input.cycle === 'weekly' && startWeekday != null) {
    const daily = Array.from({ length: span }, (_, index) => {
      const count = Math.ceil(total * (index + 1) / span) - Math.ceil(total * index / span)
      const weekday = new Date(`${homeworkDateAt(window.start, index, includeWeekends)}T12:00Z`).getUTCDay()
      return `${HOMEWORK_WEEKDAYS[weekday]} ${count} ${unit}`
    }).join('、')
    return `${prefix}。${daily}。`
  }
  return `${prefix}，其中 ${extraDays} 天每天 ${perDay + 1} ${unit}，其余 ${span - extraDays} 天每天 ${perDay} ${unit}。`
}

function practiceResetStartDate(input: HomeworkInput, today: string) {
  let date = input.start_date && input.start_date > today ? input.start_date : today
  if ((needsCycleStart(input.cycle) && !input.start_date) ||
    (input.cycle === 'custom' && (!input.start_date || !input.end_date || date > input.end_date)) ||
    (input.cycle === 'weekly' && (input.start_weekday == null || input.end_weekday == null))) return null

  const includeWeekends = homeworkIncludesWeekends(input)
  if (input.cycle === 'daily') return nextHomeworkDate(date, includeWeekends)
  const window = homeworkPeriod(homeworkScheduleSnapshot(input), date)
  if (!window) return null
  date = nextHomeworkDate(date, includeWeekends)
  if (date <= window.end) return date
  if (input.cycle !== 'weekly') return input.cycle === 'custom' ? null : date
  const next = nextHomeworkDate(shiftHomeworkDate(window.start, 7), includeWeekends)
  return next <= shiftHomeworkDate(window.end, 7) ? next : null
}

function Row({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <Flex direction="column" gap="1">
      <Text as="label" size="2" weight="bold">
        {label}
        {hint && (
          <Text size="1" color="gray" weight="regular">
            {' '}
            {hint}
          </Text>
        )}
      </Text>
      {children}
    </Flex>
  )
}

export default function HomeworkEditor({ homework, describeNextCourseStart, onSave, onClose }: Props) {
  const editing = !!homework
  const formId = useId()
  const [draft, setDraft] = useState<HomeworkInput>(() => {
    const input = customWindowDraft(toInput(homework))
    const binding = input.practice_binding
    const rule = binding?.progression
    if (input.cycle === 'custom' && !homework?.completion_mode && binding && rule?.enabled && rule.amountSource === 'auto') {
      const amount = suggestedPracticeAmount(binding, homeworkScheduleSnapshot(input), localDate())
      return { ...input, practice_binding: { ...binding, progression: { ...rule, amount } } }
    }
    return input
  })
  const [minutes, setMinutes] = useState(
    String(homework?.estimated_minutes ?? EMPTY_HOMEWORK.estimated_minutes),
  )
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const catalog = usePracticeEntries(draft.subject !== 'life')
  const [resetDraftEntry, setResetDraftEntry] = useState<string | null>(null)
  const modeChosen = useRef(!!homework?.completion_mode)
  const eligible = supportsPeriodMode(draft)
  const period = eligible && !!draft.completion_mode
  const weekly = draft.cycle === 'weekly'
  const countLabel = `${HOMEWORK_CYCLES[draft.cycle]}完成次数`
  const custom = draft.cycle === 'custom' && draft.subject !== 'life'
  const minutesLabel = period || custom ? '整周期预计耗时' : weekly ? '整周预计耗时' : '预计耗时'
  const nextDates = describeNextHomeworkDates(draft)
  const input: HomeworkInput = {
    ...draft,
    ...(period && draft.completion_mode === 'checklist' ? (weekly ? { times_per_week: 1 } : { times_per_cycle: 1 }) : {}),
    estimated_minutes: draft.subject === 'life'
      ? homework?.estimated_minutes ?? EMPTY_HOMEWORK.estimated_minutes
      : minutes.trim() === '' ? Number.NaN : Number(minutes),
    practice_binding: draft.subject === 'life' ? null : draft.practice_binding,
  }
  const binding = input.practice_binding
  const rule = binding?.progression
  const resetPending = !!binding && resetDraftEntry === binding.entryId
  const resetStartDate = resetPending && input.enabled ? practiceResetStartDate(input, localDate()) : null
  const dailyHint = period && input.completion_mode === 'checklist' ? checklistDailyHint(input, localDate()) : null
  const amountCalculation = binding && rule?.enabled ? practiceAmountCalculation(binding, homeworkScheduleSnapshot(input),
    rule.amountSource === 'auto' && binding === homework?.practice_binding && (!custom || homework?.completion_mode)
      ? rule.anchorDate : localDate()) : null
  let courseStartHint: string | undefined
  if (!resetPending && describeNextCourseStart && period && input.enabled && binding && rule?.enabled && rule.mode === 'homework' &&
      amountCalculation && Number.isSafeInteger(rule.amount ?? 1) && (rule.amount ?? 1) > 0) {
    const today = localDate()
    const progression = { ...rule, skipWeekends: !homeworkIncludesWeekends(input), schedule: homeworkScheduleSnapshot(input) }
    const changed = homework?.completion_mode !== input.completion_mode ||
      progressionChanged(homework?.practice_binding, binding, progression)
    const key = changed ? 'draft:' + binding.key : binding.key
    courseStartHint = describeNextCourseStart({
      id: 'draft', user_id: '', created_at: today, updated_at: today, ...homework, ...input,
      practice_binding: { ...binding, key, progression: { ...progression, anchorDate: changed ? today : rule.anchorDate } },
    })
  }
  const patch = (next: Partial<HomeworkInput>) => {
    setDraft((prev) => {
      const updated = customWindowDraft({ ...prev, ...next })
      const binding = updated.practice_binding
      const rule = binding?.progression
      if (!binding || !rule?.enabled || rule.amountSource !== 'auto') return updated
      const schedule = homeworkScheduleSnapshot(updated)
      if (binding === prev.practice_binding && JSON.stringify(schedule) === JSON.stringify(homeworkScheduleSnapshot(prev))) return updated
      const amount = suggestedPracticeAmount(binding, schedule, localDate())
      return { ...updated, practice_binding: { ...binding, progression: { ...rule, amount } } }
    })
    setError('')
  }

  function changeCycle(cycle: HomeworkCycle) {
    if (cycle === draft.cycle) return
    const next = withCycle(draft, cycle, localDate())
    if (!supportsPeriodMode(next)) {
      patch({ ...next, completion_mode: null })
    } else if (period) {
      patch(next)
    } else {
      modeChosen.current = false
      patch({ ...next, completion_mode: defaultPeriodMode(next.practice_binding), practice_binding: periodBinding(next.practice_binding) })
    }
  }

  function changeSubject(subject: HomeworkSubject) {
    setResetDraftEntry(null)
    if (subject === draft.subject) return
    const next = { ...draft, subject, practice_binding: null }
    const mode = supportsPeriodMode(next) ? 'count' : null
    modeChosen.current = false
    patch({ ...next, completion_mode: mode })
  }

  function changeMode(mode: HomeworkCompletionMode | 'legacy') {
    modeChosen.current = true
    if (mode === 'legacy') {
      setResetDraftEntry(null)
      patch({ completion_mode: null, practice_binding: homework?.practice_binding ?? null })
    } else {
      patch({ completion_mode: mode, practice_binding: period ? draft.practice_binding : periodBinding(draft.practice_binding) })
    }
  }

  function changeBinding(practice_binding: PracticeBinding | null, reset = false) {
    const changedEntry = practice_binding?.entryId !== draft.practice_binding?.entryId
    if (reset || changedEntry) setResetDraftEntry(reset ? practice_binding?.entryId ?? null : null)
    if (period && changedEntry && !practice_binding?.rows.length) {
      modeChosen.current = false
      patch({ practice_binding, completion_mode: 'count' })
      return
    }
    patch({
      practice_binding,
      ...(period && !modeChosen.current && changedEntry ? { completion_mode: defaultPeriodMode(practice_binding) } : {}),
    })
  }

  async function submit() {
    const binding = input.practice_binding
    if (binding?.rows.length && !binding.rows.some((row) => row.id === binding.startId)) {
      setError(period ? '请选择起始课程。' : '请逐级选择到具体开始项。')
      return
    }
    const message = validateHomework(input)
    if (message) {
      setError(message)
      return
    }
    setSaving(true)
    setError('')
    try {
      let practice_binding = input.practice_binding
      const previous = homework?.practice_binding
      const explicitReset = !!practice_binding && resetDraftEntry === practice_binding.entryId
      if (explicitReset && practice_binding) {
        const entry = await catalog.readLatest(practice_binding.entryId)
        if (entry.subject !== input.subject) throw new Error('练习入口的科目已修改，请重新选择。')
        practice_binding = refreshPracticeBinding(practice_binding, entry, period)
        if (practice_binding.rows.length && !practice_binding.startId) {
          changeBinding(practice_binding, true)
          throw new Error('最新清单中找不到所选起始句，请重新选择后保存。')
        }
      }
      if (input.completion_mode === 'checklist' && !practice_binding?.rows.length)
        throw new Error('内容清单需要选择有内容的练习入口和起始课程。')
      const changedMode = (homework?.completion_mode ?? null) !== (input.completion_mode ?? null)
      const keepCursor = !changedMode && !period && previous && previous.key === practice_binding?.key &&
        previous.startId === practice_binding?.startId && !previous.progression && !practice_binding?.progression
      if (practice_binding?.rows.length && !keepCursor) {
        const progression: PracticeProgression = {
          ...(practice_binding.progression ?? defaultPracticeProgression(localDate(), period)),
          skipWeekends: !homeworkIncludesWeekends(input),
        }
        const customScheduleChanged = custom && (!homework || homework.completion_mode !== input.completion_mode ||
          homework.start_date !== input.start_date || homework.end_date !== input.end_date ||
          homeworkIncludesWeekends(homework) !== homeworkIncludesWeekends(input))
        if (explicitReset || custom && progression.amountSource === 'auto' &&
          (customScheduleChanged || previous !== practice_binding || !previous?.progression)) {
          progression.amount = suggestedPracticeAmount({ ...practice_binding, progression }, homeworkScheduleSnapshot(input), localDate())
        }
        const automaticWindow = progression.enabled && progression.amountSource === 'auto' && input.cycle !== 'daily'
        progression.schedule = custom || period || progression.mode === 'homework' || automaticWindow ? homeworkScheduleSnapshot(input) : undefined
        const changed = changedMode || progressionChanged(previous, practice_binding, progression)
        if (changed) {
          const today = localDate()
          progression.anchorDate = (custom || automaticWindow || (explicitReset && !period)) && progression.mode !== 'homework' &&
            input.start_date && input.start_date > today ? input.start_date : today
        }
        validatePracticeProgression(progression)
        const key = changed ? crypto.randomUUID() : practice_binding.key
        practice_binding = {
          ...practice_binding, key, progression,
          checklistResetKey: explicitReset && input.completion_mode === 'checklist' ? key : practice_binding.checklistResetKey,
        }
      } else if (practice_binding && changedMode) {
        practice_binding = {
          ...practice_binding, key: crypto.randomUUID(),
          ...(practice_binding.progression ? { progression: { ...practice_binding.progression, anchorDate: localDate() } } : {}),
        }
      }
      await onSave({ ...input, practice_binding })
      onClose()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '保存失败，请重试。')
    } finally {
      setSaving(false)
    }
  }

  return (
    <AppDialog
      open
      size="form"
      title={editing ? '编辑作业' : '新增作业'}
      closeDisabled={saving}
      description="设置作业的科目、周期和预计耗时。"
      onOpenChange={(open) => {
        if (!open && !saving) onClose()
      }}
      footer={
        <Flex direction="column" gap="2">
          {error && (
            <Text role="alert" size="2" color="red">
              {error}
            </Text>
          )}
          <Flex justify="end" gap="2">
            <Button type="button" variant="soft" color="gray" disabled={saving} onClick={onClose}>
              取消
            </Button>
            <Button type="submit" form={formId} loading={saving} disabled={saving}>
              保存
            </Button>
          </Flex>
        </Flex>
      }
    >
      <form
        id={formId}
        noValidate
        onSubmit={(e) => {
          e.preventDefault()
          if (!saving) void submit()
        }}
      >
        <Flex direction="column" gap="4" pb="1">
          <Row label="作业名称" hint="必填">
            <TextField.Root
              aria-label="作业名称"
              required
              maxLength={120}
              placeholder="例如：每日阅读"
              value={draft.name}
              onChange={(e) => patch({ name: e.target.value })}
            />
          </Row>

          <Flex gap="3" wrap="wrap">
            <Flex direction="column" gap="1" flexGrow="1" flexBasis="10rem" minWidth="0">
              <Text size="2" weight="bold">
                所属科目
                <Text size="1" color="gray" weight="regular">
                  {' '}
                  必填
                </Text>
              </Text>
              <Select.Root
                value={draft.subject}
                onValueChange={(value) => changeSubject(value as HomeworkSubject)}
              >
                <Select.Trigger aria-label="所属科目" />
                <Select.Content>
                  {Object.entries(HOMEWORK_SUBJECTS).map(([value, label]) => (
                    <Select.Item key={value} value={value}>
                      {label}
                    </Select.Item>
                  ))}
                </Select.Content>
              </Select.Root>
            </Flex>
            <Flex direction="column" gap="1" flexGrow="1" flexBasis="10rem" minWidth="0">
              <Text size="2" weight="bold">
                优先级
              </Text>
              <Select.Root
                value={draft.priority}
                onValueChange={(value) => patch({ priority: value as HomeworkPriority })}
              >
                <Select.Trigger aria-label="优先级" />
                <Select.Content>
                  {HOMEWORK_PRIORITIES.map((priority) => (
                    <Select.Item key={priority} value={priority}>
                      {priority}
                    </Select.Item>
                  ))}
                </Select.Content>
              </Select.Root>
            </Flex>
          </Flex>

          <Flex gap="3" wrap="wrap" align="end">
            <Flex direction="column" gap="1" flexGrow="1" flexBasis="10rem" minWidth="0">
              <Text size="2" weight="bold">
                作业周期
                <Text size="1" color="gray" weight="regular">
                  {' '}
                  必填
                </Text>
              </Text>
              <Select.Root
                value={draft.cycle}
                onValueChange={(value) => changeCycle(value as HomeworkCycle)}
              >
                <Select.Trigger aria-label="作业周期">{HOMEWORK_CYCLES[draft.cycle]}</Select.Trigger>
                <Select.Content>
                  {Object.entries(HOMEWORK_CYCLES).filter(([value]) => value !== 'monthly').map(([value, label]) => (
                    <Select.Item key={value} value={value}>
                      {label}
                    </Select.Item>
                  ))}
                </Select.Content>
              </Select.Root>
            </Flex>
            <Flex asChild align="center" gap="2" flexShrink="0" pb="1">
              <label>
                <Checkbox
                  checked={homeworkIncludesWeekends(draft)}
                  disabled={saving}
                  onCheckedChange={(checked) => patch({ schedule_include_weekends: checked === true, include_weekends: checked === true })}
                />
                <Text size="2" className="whitespace-nowrap">包含周末</Text>
              </label>
            </Flex>
            {eligible && <Flex direction="column" gap="1" flexGrow="1" flexBasis="10rem">
              <Text size="2" weight="bold">完成方式</Text>
              <Select.Root value={draft.completion_mode ?? 'legacy'} onValueChange={value => changeMode(value as HomeworkCompletionMode | 'legacy')}>
                <Select.Trigger aria-label="完成方式" />
                <Select.Content>
                  {homework && !homework.completion_mode && supportsPeriodMode(homework) && draft.subject === homework.subject &&
                    <Select.Item value="legacy">沿用原安排</Select.Item>}
                  <Select.Item value="count">按次数完成</Select.Item>
                  <Select.Item value="checklist">按内容清单完成</Select.Item>
                </Select.Content>
              </Select.Root>
            </Flex>}
            {period && draft.completion_mode === 'count' && <Flex direction="column" gap="1" flexGrow="1" flexBasis="10rem">
              <Text size="2" weight="bold">{countLabel}</Text>
              <TextField.Root aria-label={countLabel} type="number" min={1} step={1}
                value={(weekly ? draft.times_per_week : draft.times_per_cycle) ?? ''}
                onChange={event => patch({ [weekly ? 'times_per_week' : 'times_per_cycle']: event.target.value ? Number(event.target.value) : null })} />
            </Flex>}
            {!period && weekly && (
              <Flex direction="column" gap="1" flexGrow="1" flexBasis="10rem" minWidth="0">
                <Text size="2" weight="bold">
                  每周计划组数<Text size="1" color="gray" weight="regular"> 随作业推进时使用</Text>
                </Text>
                <Select.Root
                  value={String(draft.times_per_week ?? 1)}
                  onValueChange={(value) => patch({ times_per_week: Number(value) })}
                >
                  <Select.Trigger aria-label="每周计划组数" />
                  <Select.Content>
                    {[1, 2, 3, 4, 5, 6, 7].map((n) => (
                      <Select.Item key={n} value={String(n)}>
                        {n} 组
                      </Select.Item>
                    ))}
                  </Select.Content>
                </Select.Root>
              </Flex>
            )}
            {!period && usesCycleCount(draft.cycle) && (
              <Flex direction="column" gap="1" flexGrow="1" flexBasis="10rem" minWidth="0">
                <Text size="2" weight="bold">
                  每周期完成次数
                  {draft.cycle === 'monthly' && (
                    <Text size="1" color="gray" weight="regular">
                      {' '}
                      按自然月计算
                    </Text>
                  )}
                </Text>
                <TextField.Root
                  aria-label="每周期完成次数"
                  type="number"
                  min={1}
                  step={1}
                  required
                  value={draft.times_per_cycle ?? ''}
                  onChange={(e) => patch({ times_per_cycle: e.target.value === '' ? null : Number(e.target.value) })}
                />
              </Flex>
            )}
          </Flex>

          {draft.cycle === 'weekly' && (
            <Flex gap="3" wrap="wrap">
              <Flex direction="column" gap="1" flexGrow="1" minWidth="10rem">
                <Text size="2" weight="bold">
                  开始星期
                </Text>
                <Select.Root
                  value={String(draft.start_weekday ?? 1)}
                  onValueChange={(value) => patch({ start_weekday: Number(value) })}
                >
                  <Select.Trigger aria-label="开始星期" />
                  <Select.Content>
                    {HOMEWORK_WEEKDAY_ORDER.map((day) => (
                      <Select.Item key={day} value={String(day)}>
                        {HOMEWORK_WEEKDAYS[day]}
                      </Select.Item>
                    ))}
                  </Select.Content>
                </Select.Root>
              </Flex>
              <Flex direction="column" gap="1" flexGrow="1" minWidth="10rem">
                <Text size="2" weight="bold">
                  结束星期
                </Text>
                <Select.Root
                  value={String(draft.end_weekday ?? 0)}
                  onValueChange={(value) => patch({ end_weekday: Number(value) })}
                >
                  <Select.Trigger aria-label="结束星期" />
                  <Select.Content>
                    {HOMEWORK_WEEKDAY_ORDER.map((day) => (
                      <Select.Item key={day} value={String(day)}>
                        {HOMEWORK_WEEKDAYS[day]}
                      </Select.Item>
                    ))}
                  </Select.Content>
                </Select.Root>
              </Flex>
            </Flex>
          )}

          <Flex gap="3" wrap="wrap">
            {(draft.cycle === 'custom' || needsCycleStart(draft.cycle)) && (
              <Flex direction="column" gap="1" flexGrow="1" flexBasis="10rem" minWidth="0">
                <Text size="2" weight="bold">
                  开始日期
                </Text>
                <TextField.Root
                  aria-label="开始日期"
                  type="date"
                  required
                  value={draft.start_date ?? ''}
                  onChange={(e) => patch({ start_date: e.target.value || null })}
                />
              </Flex>
            )}
            {draft.subject !== 'life' && (
              <Flex direction="column" gap="1" flexGrow="1" flexBasis="10rem" minWidth="0">
                <Text size="2" weight="bold">
                  {minutesLabel}
                  <Text size="1" color="gray" weight="regular">
                    {' '}
                    0–{MAX_HOMEWORK_MINUTES} 分钟{period || custom ? '' : '，填 0 可点击气泡直接完成'}
                  </Text>
                </Text>
                <TextField.Root
                  aria-label={`${minutesLabel}（分钟）`}
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={MAX_HOMEWORK_MINUTES}
                  step={1}
                  required
                  value={minutes}
                  onChange={(e) => {
                    setMinutes(e.target.value)
                    setError('')
                  }}
                >
                  <TextField.Slot side="right">分钟</TextField.Slot>
                </TextField.Root>
              </Flex>
            )}
          </Flex>

          {draft.cycle === 'custom' && (
            <Row label="结束日期">
              <TextField.Root
                aria-label="结束日期"
                type="date"
                required
                min={draft.start_date ?? undefined}
                value={draft.end_date ?? ''}
                onChange={(e) => patch({ end_date: e.target.value || null })}
              />
            </Row>
          )}

          {nextDates && <Text as="p" size="2" aria-live="polite">{nextDates}</Text>}

          {period && input.completion_mode === 'checklist' &&
            <Text as="p" size="2" color="gray" aria-live="polite">{dailyHint}</Text>}

          {draft.subject !== 'life' && <PracticeEntryPicker key={draft.subject} subject={draft.subject}
            period={period} customWindow={custom} catalog={catalog} value={draft.practice_binding ?? null}
            amountCalculation={amountCalculation} courseStartHint={courseStartHint}
            resetPending={resetPending} resetStartDate={resetStartDate} enabled={input.enabled} onChange={changeBinding} />}

          <Row label="备注" hint="可选">
            <TextArea
              aria-label="备注"
              maxLength={2000}
              rows={3}
              placeholder="补充要求、材料位置等"
              value={draft.notes}
              onChange={(e) => patch({ notes: e.target.value })}
            />
          </Row>

          <Text as="label" size="2">
            <Flex align="center" gap="2">
              <Switch
                checked={draft.enabled}
                onCheckedChange={(enabled) => patch({ enabled })}
                aria-label="启用作业"
              />
              <Text weight="bold">{draft.enabled ? '已启用' : '已停用'}</Text>
            </Flex>
          </Text>
        </Flex>
      </form>
    </AppDialog>
  )
}
