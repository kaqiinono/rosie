'use client'

import { useMemo } from 'react'
import type { WeeklyPlan, WordEntry } from '@rosie/core'
import { Button } from '@rosie/ui/themes'
import { compareStages, dailyLessonKey } from '../../../utils/english-helpers'
import { cmpNatural } from '../english-weekly-plan-shared'
import FilterChip from './FilterChip'
import './daily-plan-range-filter.css'

type Selection = NonNullable<WeeklyPlan['dailySelection']>
type Unit = Selection['units'][number]
type Lesson = Selection['lessons'][number]

const unitKey = ({ stage, unit }: Unit) => JSON.stringify([stage, unit])
const stageLabel = (stage: string) => stage || '未分词库'
const unitLabel = (unit: string) => unit || '未分单元'
const chooseHint = { stage: '请选择词库', unit: '请选择单元', lesson: '请选择课程' }

function SelectionRow<T>({ label, tone, options, selected, getKey, getLabel, wordCount, onChange }: {
  label: string
  tone: 'stage' | 'unit' | 'lesson'
  options: T[]
  selected: T[]
  getKey: (option: T) => string
  getLabel: (option: T) => string
  wordCount?: number
  onChange: (selected: T[]) => void
}) {
  const keys = new Set(selected.map(getKey))
  const count = options.filter(option => keys.has(getKey(option))).length
  const allSelected = count > 0 && count === options.length
  if (!options.length) return null
  return (
    <div role="group" aria-label={label} className="daily-plan-range__row">
      <div className="daily-plan-range__header">
        <span className="daily-plan-range__title">{label}</span>
        <span className="daily-plan-range__hint" aria-live="polite">
          {count ? `已选 ${count}/${options.length}${wordCount === undefined ? '' : ` · ${wordCount} 词`}` : chooseHint[tone]}
        </span>
        <Button type="button" size="1" color="gray" variant="ghost"
          className="daily-plan-range__all"
          aria-pressed={allSelected ? true : count > 0 ? 'mixed' : false}
          aria-label={`${allSelected ? '取消全选' : '全选'} ${label}`}
          onClick={() => onChange(allSelected ? [] : options)}>
          <svg aria-hidden="true" width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5">
            <rect x="1.75" y="1.75" width="12.5" height="12.5" rx="3" />
            {allSelected ? <path d="m4.5 8 2.2 2.3 4.8-4.8" /> : count > 0 && <path d="M4.5 8h7" />}
          </svg>
          {allSelected ? '取消全选' : '全选'}
        </Button>
      </div>
      <div className="daily-plan-range__options">
        {options.map(option => {
          const key = getKey(option)
          const active = keys.has(key)
          const text = getLabel(option)
          return (
            <FilterChip key={key} tone={tone} active={active} onClick={() => onChange(
              active ? selected.filter(item => getKey(item) !== key) : [...selected, option],
            )}>
              <span data-long-label={text.length > 10 || undefined}>{text}</span>
            </FilterChip>
          )
        })}
      </div>
    </div>
  )
}

export default function DailyPlanRangeFilter({ vocab, selection, onChange }: {
  vocab: WordEntry[]
  selection: Selection
  onChange: (selection: Selection) => void
}) {
  const catalog = useMemo(() => {
    const stages = new Set<string>()
    const units = new Map<string, Unit>()
    const lessons = new Map<string, Lesson>()
    const wordCounts = new Map<string, number>()
    for (const entry of vocab) {
      const stage = entry.stage ?? ''
      const unit = { stage, unit: entry.unit }
      const lesson = { ...unit, lesson: entry.lesson }
      const key = dailyLessonKey(lesson)
      stages.add(stage)
      units.set(unitKey(unit), unit)
      lessons.set(key, lesson)
      wordCounts.set(key, (wordCounts.get(key) ?? 0) + 1)
    }
    const compareUnits = (a: Unit, b: Unit) => compareStages(a.stage, b.stage) || cmpNatural(a.unit, b.unit)
    return {
      stages: [...stages].sort(compareStages),
      units: [...units.values()].sort(compareUnits),
      lessons: [...lessons.values()].sort((a, b) => compareUnits(a, b) || cmpNatural(a.lesson, b.lesson)),
      wordCounts,
    }
  }, [vocab])
  const stages = new Set(selection.stages)
  const units = new Set(selection.units.map(unitKey))
  const visibleUnits = catalog.units.filter(unit => stages.has(unit.stage))
  const visibleLessons = catalog.lessons.filter(lesson => stages.has(lesson.stage) && units.has(unitKey(lesson)))
  const wordCount = selection.lessons.reduce((n, lesson) => n + (catalog.wordCounts.get(dailyLessonKey(lesson)) ?? 0), 0)

  return (
    <div className="daily-plan-range">
      <div className="mx-auto flex max-w-[800px] flex-col gap-4">
        <SelectionRow label="Stage" tone="stage" options={catalog.stages} selected={selection.stages}
          getKey={stage => stage} getLabel={stageLabel} onChange={next => {
            const keep = new Set(next)
            onChange({
              stages: next,
              units: selection.units.filter(unit => keep.has(unit.stage)),
              lessons: selection.lessons.filter(lesson => keep.has(lesson.stage)),
            })
          }} />
        <SelectionRow label="Unit" tone="unit" options={visibleUnits} selected={selection.units}
          getKey={unitKey} getLabel={u => stages.size > 1 ? `${stageLabel(u.stage)} · ${unitLabel(u.unit)}` : unitLabel(u.unit)}
          onChange={next => {
            const keep = new Set(next.map(unitKey))
            onChange({ ...selection, units: next, lessons: selection.lessons.filter(lesson => keep.has(unitKey(lesson))) })
          }} />
        <SelectionRow label="Lesson" tone="lesson" wordCount={wordCount} options={visibleLessons} selected={selection.lessons}
          getKey={dailyLessonKey} getLabel={l => [
            ...(stages.size > 1 ? [stageLabel(l.stage)] : []),
            ...(units.size > 1 ? [unitLabel(l.unit)] : []),
            l.lesson || '未分课次',
          ].join(' · ')}
          onChange={lessons => onChange({ ...selection, lessons })} />
      </div>
    </div>
  )
}
