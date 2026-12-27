'use client'

import { useState } from 'react'
import { AppDialog, StickerCard } from '@rosie/ui'
import { Button } from '@rosie/ui/themes'
import { allUnits } from '../final-review/guide'
import { LessonRangeFields } from './SpecialScopeFields'
import { specialLessonOptions, type WorkbookRange } from './selection'

export const fullRange: WorkbookRange = { book: 'g2a', units: allUnits }
const storageKey = (owner: string) => 'rosie:chinese:g2a:workbook-range:' + owner

export function readWorkbookRange(owner: string): WorkbookRange {
  try {
    const value = JSON.parse(localStorage.getItem(storageKey(owner)) ?? 'null')
    if (!Array.isArray(value?.units)) return fullRange
    const units = allUnits.filter(n => value.units.includes(n))
    if (!units.length) return fullRange
    if (!value.lessonKeys) return { book: 'g2a', units }
    if (!Array.isArray(value.lessonKeys)) return fullRange
    const lessonKeys = specialLessonOptions('g2a', units).map(row => row.value).filter(key => value.lessonKeys.includes(key))
    return lessonKeys.length ? { book: 'g2a', units, lessonKeys } : fullRange
  } catch { return fullRange }
}

export function isLimited(range: WorkbookRange) {
  return range.units.length < allUnits.length || !!range.lessonKeys
}

export default function WorkbookRangeFilter({ owner, range, disabled, onChange }: {
  owner: string
  range: WorkbookRange
  disabled: boolean
  onChange: (range: WorkbookRange) => void
}) {
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState(range)
  const names = range.lessonKeys && specialLessonOptions('g2a', range.units)
    .filter(lesson => range.lessonKeys?.includes(lesson.value)).map(lesson => lesson.label)
  const summary = names ? names.length > 2 ? names.slice(0, 2).join('、') + ' 等 ' + names.length + ' 课' : names.join('、')
    : isLimited(range) ? '第 ' + range.units.join('、') + ' 单元' : '全册'
  function apply(next: WorkbookRange) {
    try { localStorage.setItem(storageKey(owner), JSON.stringify(next)) } catch { /* 本次选择仍可使用。 */ }
    onChange(next)
    setOpen(false)
  }
  return <StickerCard size="sm" className="flex flex-wrap items-center gap-3">
    <div className="min-w-36 flex-1">
      <h3 className="font-black">练习范围</h3>
      <p className="mt-1 text-sm text-text-secondary" role="status">{summary}</p>
    </div>
    {isLimited(range) && <Button variant="ghost" color="gray" disabled={disabled} onClick={() => apply(fullRange)}>恢复全册</Button>}
    <AppDialog title="选择单元和课次" presentation="bottom-drawer" size="form"
      open={open} onOpenChange={value => { if (value) setDraft(range); setOpen(value) }}
      trigger={<Button color="orange" variant="soft" size="3" disabled={disabled}>筛选范围</Button>}
      footer={<div className="flex flex-wrap items-center justify-between gap-3">
        <Button variant="soft" color="gray" onClick={() => apply(fullRange)}>恢复全册</Button>
        <Button color="orange" size="3" disabled={!draft.units.length || draft.lessonKeys?.length === 0}
          onClick={() => apply(draft)}>应用范围</Button>
      </div>}>
      <div className="space-y-4 pb-4">
        <p className="text-sm text-text-secondary">手写和综合练习可跨单元多选。看图写话按原卷顺序练习。</p>
        <LessonRangeFields scope={draft} disabled={false} onChange={setDraft} />
      </div>
    </AppDialog>
  </StickerCard>
}
