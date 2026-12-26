'use client'

import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { supabase } from '@rosie/core'
import { Badge, Button, DropdownMenu } from '@rosie/ui/themes'
import type { Page, RecordRow } from '@rosie/workbook'
import { questionLabel, summarize, type Practice, type Status } from '../workbook-preview/practice'
import { buildSheet, preloadReading } from './material'
import { readingQuestions } from './reading'

type Props = {
  owner: string
  pages: Page[]
  current: Page
  next?: Page
  records?: RecordRow[]
  practice: Practice
  statuses: Status[]
  disabled: boolean
  onSelect: (index: number) => void
}

export default function ReadingQuestionMenu({ owner, pages, current, next, records, practice, statuses, disabled, onSelect }: Props) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const selected = useRef<HTMLDivElement>(null)
  const [partial, setPartial] = useState<Record<string, { updated: string; labels: string[] }>>({})

  useEffect(() => {
    if (!next) return
    router.prefetch('/workbook/' + next.key)
    return preloadReading(owner, next)
  }, [owner, next, router])

  useEffect(() => {
    if (!open) return
    const frame = requestAnimationFrame(() => selected.current?.scrollIntoView({ block: 'center' }))
    return () => cancelAnimationFrame(frame)
  }, [open])

  // 已交篇的摘要足以标明每题结果。仅在展开时补读未交篇，避免平时加载其他篇的笔迹。
  const saved = new Map(records?.map(row => [row.page_key, row]))
  useEffect(() => {
    if (!open || !records) return
    const incomplete = records.filter(row => !row.summary.done && row.page_key !== current.key &&
      partial[row.page_key]?.updated !== row.updated_at && pages.some(page => page.key === row.page_key))
    if (!incomplete.length) return
    const controller = new AbortController()
    const { signal } = controller
    void supabase.from('workbook_progress').select('page_key,attempt').eq('user_id', owner)
      .in('page_key', incomplete.map(row => row.page_key)).abortSignal(signal).then(({ data }) => {
        if (signal.aborted || !data) return
        const updates: typeof partial = {}
        for (const row of data) {
          const page = pages.find(item => item.key === row.page_key)
          const record = incomplete.find(item => item.page_key === row.page_key)
          if (!page || !record || !row.attempt) continue
          const state: Practice = row.attempt
          const labels = summarize(buildSheet(page, ''), state).statuses
            .map((status, i) => questionLabel(status, state.checked[i]))
          updates[page.key] = { updated: record.updated_at, labels }
        }
        if (Object.keys(updates).length) setPartial(previous => ({ ...previous, ...updates }))
      })
    return () => controller.abort()
  }, [open, owner, records, current, pages, partial])

  function label(page: Page, i: number) {
    if (page === current) return questionLabel(statuses[i], practice.checked[i])
    const record = saved.get(page.key)
    if (!record) return '未做'
    const { summary } = record
    if (!summary.done) return partial[page.key]?.updated === record.updated_at ? partial[page.key].labels[i] : '进行中'
    if (summary.pending.includes(i)) return '待复核'
    return summary.wrong.includes(i) ? '再想想' : '答对了'
  }

  return <DropdownMenu.Root open={open} onOpenChange={setOpen}>
    <DropdownMenu.Trigger>
      <Button variant="soft" color="teal" disabled={disabled}>
        全部题目 <DropdownMenu.TriggerIcon/>
      </Button>
    </DropdownMenu.Trigger>
    <DropdownMenu.Content align="end" color="teal" aria-label="全部阅读题目"
      className="w-[min(26rem,calc(100vw-1.5rem))] max-h-[min(70dvh,var(--radix-dropdown-menu-content-available-height))]!">
      {open && pages.map(page => <DropdownMenu.Group key={page.key} aria-label={page.group}>
        <DropdownMenu.Label className="font-bold">{page.group}</DropdownMenu.Label>
        {readingQuestions(page)?.map((question, i) => {
          const active = page === current && practice.index === i
          const status = label(page, i)
          return <DropdownMenu.Item key={i} ref={active ? selected : undefined} aria-current={active ? 'step' : undefined}
            className="min-h-11 aria-[current=step]:font-bold" textValue={page.group + ' ' + question.title}
            onSelect={() => {
              if (page === current) onSelect(i)
              else router.push('/workbook/' + page.key + '?q=' + i)
            }}>
            <span className="w-0 flex-1 truncate">{i + 1}. {question.title}</span>
            {active && <Badge color="teal">当前</Badge>}
            <Badge color={status === '答对了' ? 'green' : status === '再想想' ? 'red' : status === '未做' ? 'gray' : 'orange'}>
              {status}
            </Badge>
          </DropdownMenu.Item>
        })}
      </DropdownMenu.Group>)}
    </DropdownMenu.Content>
  </DropdownMenu.Root>
}
