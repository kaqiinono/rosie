'use client'

import { useState } from 'react'
import { AppDialog } from '@rosie/ui'
import { Button, Switch } from '@rosie/ui/themes'
import { localLessonKey } from '../utils/chinese-helpers'
import { specialLessonOptions } from './selection'
import { allUnits } from '../final-review/guide'

type Entry = {
  key: string
  unit: number
  lessonKey?: string
  group?: string
  done: boolean
  wrong: boolean
}

export type AdvanceSettings = { autoAdvance: boolean; onAutoAdvance: (value: boolean) => void }
export type BookAction = { type: 'jump'; key: string } | { type: 'practice'; keys: string[] } | { type: 'restart' }

const lessons = new Map(specialLessonOptions('g2a', allUnits).map(item => [item.value, item.label]))

export default function WorkbookMenu({ rows, current, limited, disabled, autoAdvance, onAutoAdvance, onAction, onOpenChange }: {
  rows: Entry[]
  current: string
  limited?: boolean
  disabled: boolean
  onAction: (action: BookAction) => void
  onOpenChange?: (open: boolean) => void
} & AdvanceSettings) {
  const [open, setOpen] = useState(false)
  const [unit, setUnit] = useState<number>()
  const [confirm, setConfirm] = useState(false)
  function change(value: boolean) {
    setOpen(value)
    setConfirm(false)
    onOpenChange?.(value)
  }
  function choose(action: BookAction) {
    change(false)
    onAction(action)
  }
  const units = [...new Set(rows.map(row => row.unit))].sort((a, b) => a - b)
  const groups = new Map<string, (Entry & { number: number })[]>()
  const visible: Entry[] = []
  rows.forEach((row, index) => {
    if (unit !== undefined && row.unit !== unit) return
    const lesson = row.lessonKey && lessons.get(localLessonKey(row.lessonKey))
    const group = [units.length > 1 && '第 ' + row.unit + ' 单元', lesson, row.group].filter(Boolean).join(' · ') || '全部题目'
    const list = groups.get(group) ?? []
    list.push({ ...row, number: index + 1 })
    groups.set(group, list)
    visible.push(row)
  })
  const errors = visible.filter(row => row.wrong)
  function practice(list: Entry[]) {
    choose({ type: 'practice', keys: list.map(row => row.key) })
  }
  return <AppDialog title="题卡 · 全部题目" presentation="bottom-drawer" open={open} onOpenChange={change}
    trigger={<Button color="orange" variant="soft" disabled={disabled}>题卡 · 全部题目</Button>}>
    {open && <div className="mx-auto max-w-3xl space-y-4 pb-5">
      <label className="flex min-h-11 items-center justify-between font-bold">答对自动切题
        <Switch color="orange" checked={autoAdvance} onCheckedChange={onAutoAdvance} />
      </label>
      {units.length > 1 && <div className="flex flex-wrap gap-2" aria-label="选择单元">
        {[undefined, ...units].map(n => <Button key={n ?? 'all'} color="orange" variant={unit === n ? 'solid' : 'soft'}
          aria-pressed={unit === n} onClick={() => setUnit(n)}>{n ? '第 ' + n + ' 单元' : limited ? '所选范围' : '全册'}</Button>)}
      </div>}
      <div className="flex flex-wrap gap-2">
        <Button color="orange" variant="soft" onClick={() => practice(visible)}>{unit ? '练本单元' : '从头练习'}</Button>
        <Button color="red" variant="soft" disabled={!errors.length} onClick={() => practice(errors)}>错题重练 {errors.length}</Button>
        <Button color="gray" variant="surface" onClick={() => setConfirm(true)}>再练一轮</Button>
      </div>
      {confirm && <div className="space-y-2" role="alert">
        <p>从第一题开启{limited ? '所选范围' : '本专项'}新一轮，保留历史成绩和错题。</p>
        <div className="flex gap-2">
          <Button variant="soft" color="gray" onClick={() => setConfirm(false)}>取消</Button>
          <Button color="orange" onClick={() => choose({ type: 'restart' })}>开启新一轮</Button>
        </div>
      </div>}
      <p className="text-sm text-text-secondary">橙色是当前题，绿色已练，红色需巩固。点题号可跳题或重练。</p>
      {[...groups].map(([label, list]) => <section key={label} className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-bold">{label} · {list.filter(q => q.done).length}/{list.length}</h3>
          {list.length < visible.length && <Button color="orange" variant="ghost" onClick={() => practice(list)}>练这组</Button>}
        </div>
        <div className="flex flex-wrap gap-2">
          {list.map(row => <Button key={row.key} className="min-h-11 min-w-11" aria-current={row.key === current ? 'step' : undefined}
            color={row.key === current ? 'orange' : row.wrong ? 'red' : row.done ? 'teal' : 'gray'}
            variant={row.key === current ? 'solid' : 'soft'}
            aria-label={`第 ${row.number} 题，${row.wrong ? '需巩固' : row.done ? '已练' : '未练'}`}
            onClick={() => row.key === current ? change(false) : row.done ? practice([row]) : choose({ type: 'jump', key: row.key })}>
            {row.number}
          </Button>)}
        </div>
      </section>)}
    </div>}
  </AppDialog>
}
