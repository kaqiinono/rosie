'use client'

import { Button, SegmentedControl } from '@rosie/ui/themes'
import { getChineseBook } from '../utils/chinese-books'
import { specialOrderLabels, type SpecialScope } from './selection'
import { specialKindLabels, specialKinds } from './types'

const kindOptions = specialKinds.map(value => ({ value, label: specialKindLabels[value] }))

function PracticeSelection<T extends string | number>({ title, options, selected, onChange, disabled }: {
  title: string
  options: { value: T; label: string }[]
  selected: T[]
  onChange: (selection: T[]) => void
  disabled: boolean
}) {
  const values = options.map(option => option.value)
  const allSelected = values.every(value => selected.includes(value))
  const action = allSelected ? '取消全选' : '全选'
  return <fieldset disabled={disabled} aria-label={title}>
    <legend className="mb-3 w-full">
      <span className="flex items-center justify-between gap-2">
        <span className="text-lg font-extrabold">{title} <span className="text-sm font-normal text-text-secondary">可多选</span></span>
        <Button type="button" size="3" variant="outline" disabled={disabled} aria-label={`${title}，${action}`}
          onClick={() => onChange(allSelected ? [] : values)}>{action}</Button>
      </span>
    </legend>
    <div className="flex flex-wrap gap-2">
      {options.map(({ value, label }) => {
        const checked = selected.includes(value)
        return <Button type="button" key={value} size="3" aria-pressed={checked} variant={checked ? 'solid' : 'soft'}
          onClick={() => onChange(values.filter(item => item === value ? !checked : selected.includes(item)))}>{label}</Button>
      })}
    </div>
  </fieldset>
}

export default function SpecialScopeFields({ scope, disabled, onChange }: {
  scope: SpecialScope
  disabled: boolean
  onChange: (scope: SpecialScope) => void
}) {
  const { book, units, kinds, order } = scope
  const meta = getChineseBook(book)!

  return (
    <>
      <PracticeSelection title="选择单元" disabled={disabled} selected={units}
        options={meta.units.map(unit => ({ value: unit.unit, label: unit.title.split(/[·・]/)[0] }))}
        onChange={next => onChange({ ...scope, units: next })} />
      <PracticeSelection title="练习内容" disabled={disabled} selected={kinds} options={kindOptions}
        onChange={next => onChange({ ...scope, kinds: next })} />
      <fieldset disabled={disabled} className="space-y-2">
        <legend className="mb-2 text-lg font-extrabold">练习顺序</legend>
        <SegmentedControl.Root size="3" value={order} disabled={disabled} aria-label="练习顺序"
          onValueChange={value => {
            if (value === 'lesson' || value === 'kind') onChange({ ...scope, order: value })
          }}>
          <SegmentedControl.Item value="lesson">{specialOrderLabels.lesson}</SegmentedControl.Item>
          <SegmentedControl.Item value="kind">{specialOrderLabels.kind}</SegmentedControl.Item>
        </SegmentedControl.Root>
        <p className="text-sm text-text-secondary" aria-live="polite">
          {order === 'lesson' ? '练完一课选中的题型，再进入下一课。' : '练完所有选中课次的同一题型，再换下一种题型。'}
        </p>
      </fieldset>
    </>
  )
}
