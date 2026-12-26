'use client'

import { useMemo, useRef, useState } from 'react'
import { AppDialog, FormSelect, StickerCard } from '@rosie/ui'
import { Badge, Button, Checkbox, TextArea, TextField } from '@rosie/ui/themes'
import { useChineseContext } from '../../context/ChineseContext'
import type { useUnitSummary } from '../../hooks/useUnitSummary'
import { getChineseBook } from '../../utils/chinese-books'
import {
  canArchive, canBatchApprove, reviewCounts, reviewFilters, reviewKey, reviewList,
  reviewStage, reviewStatus, type ReviewFilter,
} from '../../utils/unit-review'
import type { BookReviewRow, ReviewRecord } from '../../utils/unit-summary-types'
import { ChinesePageHeader, ChinesePageShell } from '../ChinesePageLayout'
import ItemText from './SummaryItemText'

type Controls = ReturnType<typeof useUnitSummary>
type Decision = ReviewRecord['decision']
type Action = { rows: BookReviewRow[]; decision: Decision }
const pageSize = 40
const filterLabel = (filter: ReviewFilter) => filter === '家长已核对' ? '已通过' : filter === '待处理' ? '疑点' : filter
const unitLabel = (n: number) => n ? '第 ' + n + ' 单元' : '整册'

function ReviewItem({ row, busy, selected, toggle, act }: {
  row: BookReviewRow
  busy: boolean
  selected: boolean
  toggle: () => void
  act: (action: Action) => void
}) {
  const stage = reviewStage(row)
  const status = reviewStatus(row)
  const canSelect = canBatchApprove(row) || canArchive(row)
  const archived = stage === '已归档'
  const approved = stage === '家长已核对'
  const decide = (decision: Decision) => act({ rows: [row], decision })
  return (
    <li className="flex items-start gap-3 py-5 first:pt-0 last:pb-0">
      {canSelect && (
        <Checkbox color="orange" size="3" disabled={busy} checked={selected} onCheckedChange={toggle}
          aria-label={['选择', unitLabel(row.unit), row.lesson, row.section, row.label].join(' ')} />
      )}
      <div className="min-w-0 flex-1 space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <Badge color="orange">{unitLabel(row.unit)}</Badge>
          {[row.section, ...(row.alsoIn ?? [])].map(name => <Badge key={name} color="gray">{name}</Badge>)}
          <Badge color={archived ? 'gray' : approved ? 'green' : row.blocked || stage === '需修订' ? 'ruby' :
            status === '自动核对一致' ? 'teal' : 'orange'}>
            {archived ? '已归档' : approved ? '已通过' : row.blocked && stage === '待审核' ? '需修正来源' :
              status === '可查阅' ? '待审核' : status}
          </Badge>
          {row.review?.changed && row.review.decision !== 'approved' && (
            <Badge color="ruby">{row.review.decision === 'archived' ? '听写仍暂停' : '仍暂停'}</Badge>
          )}
          {row.review && <span className="text-xs text-text-muted">{new Date(row.review.reviewedAt).toLocaleString('zh-CN')}</span>}
        </div>
        <ItemText row={row} />
        {row.blocked && <p className="text-sm font-bold text-rose-700">{row.blocked}</p>}
        {row.check && stage === '待审核' && <p className="text-sm font-bold">{row.check.detail}</p>}
        {row.difference && <p className="text-sm font-bold text-orange-800">{row.difference}</p>}
        {row.sources.map(source => <p key={source} className="text-sm leading-6 text-text-secondary">{source}</p>)}
        {row.review?.note && <p className="text-sm wrap-anywhere whitespace-pre-wrap">
          {row.review.changed ? '上次意见' : '审核意见'} · {row.review.note}
        </p>}
        {!row.archived && <div className="flex flex-wrap gap-2">
          {!row.blocked && !approved && <Button color="green" size="2" disabled={busy} onClick={() => decide('approved')}>
            {row.review?.decision === 'archived' ? '恢复并通过' : '确认无误'}
          </Button>}
          <Button color="ruby" size="2" variant="soft" disabled={busy} onClick={() => decide('revise')}>
            {stage === '需修订' ? '修改意见' : '需修订'}
          </Button>
          {canArchive(row) && <Button color="gray" size="2" variant="soft" disabled={busy} onClick={() => decide('archived')}>
            移出听写
          </Button>}
        </div>}
      </div>
    </li>
  )
}

function ReviewDialog({ action, controls, cancel, submit }: {
  action: Action
  controls: Controls
  cancel: () => void
  submit: (note: string) => void
}) {
  const { rows, decision } = action
  const [note, setNote] = useState(decision === 'revise' ? rows[0].review?.note ?? '' : '')
  const units = [...new Set(rows.map(row => row.unit))].sort((a, b) => a - b)
  const title = decision === 'revise' ? '标记需修订' : decision === 'archived' ? '移出听写并归档' :
    rows.length > 1 ? '批量通过' : '重新核对通过'
  return (
    <AppDialog open title={title} closeDisabled={controls.busy} onOpenChange={open => { if (!open) cancel() }}>
      <div className="space-y-4">
        <p className="font-bold">第 {units.join('、')} 单元 · 共 {rows.length} 项</p>
        <p className="wrap-anywhere">{rows.slice(0, 8).map(row => row.label).join('、')}{rows.length > 8 && '…'}</p>
        <p className="text-sm leading-6 text-text-secondary">
          {decision === 'revise' ? '请写明问题和修改建议。相关新题将对所有学生暂停。' :
            decision === 'archived' ? '这些词将从对应课次的听写中移出，所有学生都不再收到这些新题。已完成的练习会保留。' :
            rows.length > 1 ? '将选中的所有条目标为已通过，包含其他分页中选中的内容。请确认已核对无误。' :
            '通过后将取消此项原有的暂停或归档决定，对所有学生生效。'}
        </p>
        {decision === 'revise' && <TextArea autoFocus aria-label="修订原因" value={note} maxLength={500}
          placeholder="请写明原因，可附上教材页码" onChange={event => setNote(event.target.value)} />}
        {controls.error && <p role="alert" className="text-sm text-rose-700">{controls.error}</p>}
        <div className="flex flex-wrap justify-end gap-3">
          <Button color="gray" variant="soft" disabled={controls.busy} onClick={cancel}>取消</Button>
          <Button color={decision === 'approved' ? 'green' : decision === 'revise' ? 'ruby' : 'orange'}
            loading={controls.busy} disabled={decision === 'revise' && !note.trim()} onClick={() => submit(note)}>
            {decision === 'revise' ? '保存意见' : decision === 'archived' ? '确认归档' : '确认通过'}
          </Button>
        </div>
      </div>
    </AppDialog>
  )
}

export default function BookReview({ rows, controls }: { rows: BookReviewRow[]; controls: Controls }) {
  const { bookLabel, bookSlug } = useChineseContext()
  const { busy, load, error, clearError } = controls
  const [unit, setUnit] = useState(0)
  const [filter, setFilter] = useState<ReviewFilter>('待审核')
  const [query, setQuery] = useState('')
  const [section, setSection] = useState('')
  const [page, setPage] = useState(1)
  const [selected, setSelected] = useState(new Set<string>())
  const [action, setAction] = useState<Action>()
  const [notice, setNotice] = useState('')
  const listStart = useRef<HTMLDivElement>(null)
  const scoped = useMemo(() => unit ? rows.filter(row => row.unit === unit) : rows, [rows, unit])
  const counts = useMemo(() => reviewCounts(scoped), [scoped])
  const result = useMemo(() => reviewList(scoped, filter, query, section), [scoped, filter, query, section])
  const matched = result.rows
  const maxPage = Math.max(1, Math.ceil(matched.length / pageSize))
  const currentPage = Math.min(maxPage, page)
  const visible = matched.slice((currentPage - 1) * pageSize, currentPage * pageSize)
  const chosen = matched.filter(row => selected.has(reviewKey(row)))
  const approveSelection = chosen.every(canBatchApprove)
  const archiveSelection = chosen.every(canArchive)
  const approvable = matched.filter(canBatchApprove)
  const archivable = matched.filter(canArchive)
  const options = result.sections.map(group => ({ value: group.name, label: group.name + ' ' + group.count }))
  if (section && !options.some(option => option.value === section)) options.push({ value: section, label: section + ' 0' })

  function reset() {
    setSelected(new Set())
    setPage(1)
    setNotice('')
    clearError()
  }

  function toggle(row: BookReviewRow) {
    const key = reviewKey(row)
    const next = new Set(selected)
    if (next.has(key)) next.delete(key)
    else next.add(key)
    setSelected(next)
  }

  function turnPage(next: number) {
    setPage(next)
    listStart.current?.scrollIntoView({ block: 'start' })
  }

  async function submit(change: Action, note = '') {
    if (!await controls.save(change.rows, change.decision, note)) return
    const keys = new Set(change.rows.map(reviewKey))
    setSelected(new Set([...selected].filter(key => !keys.has(key))))
    setAction(undefined)
    const label = change.decision === 'approved' ? '已通过' : change.decision === 'archived' ? '已归档' : '已标记需修订'
    setNotice(label + ' ' + change.rows.length + ' 项')
  }

  function act(change: Action) {
    clearError()
    setNotice('')
    if (change.decision === 'approved' && change.rows.length === 1 && canBatchApprove(change.rows[0])) {
      void submit(change)
    } else {
      setAction(change)
    }
  }

  return (
    <ChinesePageShell>
      <ChinesePageHeader eyebrow={bookLabel} title="整册审核"
        action={<Button color="gray" variant="soft" disabled={busy} onClick={() => load(false)}>退出审核</Button>} />
      <StickerCard as="section" className="space-y-4">
        <nav className="flex flex-wrap gap-2" aria-label="审核范围">
          {[0, ...(getChineseBook(bookSlug)?.units.map(item => item.unit) ?? [])].map(n => (
            <Button key={n} size="2" color="orange" disabled={busy} variant={unit === n ? 'solid' : 'soft'}
              aria-pressed={unit === n} onClick={() => { reset(); setUnit(n); setSection('') }}>{unitLabel(n)}</Button>
          ))}
        </nav>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p role="status" className="text-lg font-bold">
            {unitLabel(unit)}已审核 {scoped.length - counts.待审核} / {scoped.length} 项
          </p>
          {bookSlug === 'g2a' && <a className="text-sm font-bold underline" target="_blank" rel="noopener noreferrer"
            href="https://basic.smartedu.cn/tchMaterial/detail?contentType=assets_document&contentId=2ce8f153-7bff-4c97-b6db-9aac414fea19&catalogType=tchMaterial&subCatalog=dzjc">
            打开国家平台教材
          </a>}
        </div>
        <div className="flex flex-wrap gap-2">
          {reviewFilters.map(name => <Button key={name} size="2" disabled={busy}
            color={name === '需修订' ? 'ruby' : name === '家长已核对' ? 'green' : name === '已归档' ? 'gray' : 'orange'}
            variant={filter === name ? 'solid' : 'soft'} aria-pressed={filter === name}
            onClick={() => { reset(); setFilter(name); setSection('') }}>{filterLabel(name)} {counts[name]}</Button>)}
        </div>
        <div className="flex flex-wrap gap-3">
          <FormSelect ariaLabel="筛选栏目" value={section} disabled={busy} options={[{ value: '', label: '全部栏目' }, ...options]}
            onValueChange={value => { reset(); setSection(value) }} />
          <TextField.Root className="min-w-44 flex-1" aria-label="搜索审核内容" placeholder="搜索字词、课次、页码或意见"
            disabled={busy} value={query} onChange={event => { reset(); setQuery(event.target.value) }} />
        </div>
        <p className="text-sm leading-6 text-text-secondary">
          {filter === '待审核' && '疑点排在前面。来源缺失或冲突的条目须修正后才能通过，不适用的听写词可移出。'}
          {filter === '待处理' && '这里汇总需修订、内容变更、读音待核和来源冲突的条目。'}
          {filter === '需修订' && '相关新题已暂停。修正来源后，请重新核对通过。'}
          {filter === '已归档' && '这些词已移出听写。原清单留档仅供查阅。'}
          {filter === '家长已核对' && '这里只显示人工核对通过且内容未变的条目。'}
          {filter === '来源差异' && '各份材料收录范围不同，可对照教材和清单核实。'}
          {filter === '全部内容' && '同课同词只计一次。要补充漏项，请在「整单元查漏」中标记需修订。'}
        </p>
      </StickerCard>

      <div ref={listStart} className="mt-4 scroll-mt-20" />
      <div className="sticky top-[calc(4rem+var(--app-top-inset,0px))] z-10">
        <StickerCard size="sm" radius="md" className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-bold" role="status">已选 {chosen.length} / {matched.length} 项</span>
            {!!approvable.length && <Button size="2" color="green" variant="soft" disabled={busy}
              onClick={() => setSelected(new Set(approvable.map(reviewKey)))}>全选可通过项 {approvable.length}</Button>}
            {!!archivable.length && <Button size="2" color="orange" variant="soft" disabled={busy}
              onClick={() => setSelected(new Set(archivable.map(reviewKey)))}>全选可归档词 {archivable.length}</Button>}
            {!!chosen.length && <Button size="2" color="gray" variant="soft" disabled={busy} onClick={() => setSelected(new Set())}>清空</Button>}
          </div>
          {!!chosen.length && <div className="flex flex-wrap items-center gap-2">
            <Button size="2" color="green" disabled={busy || !approveSelection}
              onClick={() => act({ rows: chosen, decision: 'approved' })}>批量通过</Button>
            <Button size="2" color="orange" disabled={busy || !archiveSelection}
              onClick={() => act({ rows: chosen, decision: 'archived' })}>移出听写并归档</Button>
            {!approveSelection && !archiveSelection &&
              <span className="text-sm text-text-secondary">请分开选择可通过项和可归档词。</span>}
          </div>}
          {busy && <p role="status" className="text-sm">正在保存审核结果…</p>}
          {!busy && notice && <p role="status" className="text-sm font-bold text-emerald-700">{notice}</p>}
          {!action && error && <div role="alert" className="flex flex-wrap items-center gap-2 text-sm text-rose-700">
            {error}<Button size="2" color="gray" variant="soft" onClick={() => load(true)}>刷新审核内容</Button>
          </div>}
        </StickerCard>
      </div>

      <StickerCard as="section" className="mt-4">
        {visible.length ? <ul className="divide-kid-line divide-y-2">
          {visible.map(row => <ReviewItem key={reviewKey(row)} row={row} busy={busy} selected={selected.has(reviewKey(row))}
            toggle={() => toggle(row)} act={act} />)}
        </ul> : <p className="text-center text-text-secondary">{query || section ? '没有符合条件的内容。' :
          filter === '待审核' ? unitLabel(unit) + '审核完成。' : '暂无' + filterLabel(filter) + '的内容。'}</p>}
        {maxPage > 1 && <div className="mt-5 flex items-center justify-center gap-4">
          <Button color="orange" variant="soft" disabled={busy || currentPage <= 1} onClick={() => turnPage(currentPage - 1)}>上一页</Button>
          <span>{currentPage} / {maxPage}</span>
          <Button color="orange" variant="soft" disabled={busy || currentPage >= maxPage} onClick={() => turnPage(currentPage + 1)}>下一页</Button>
        </div>}
      </StickerCard>
      {action && <ReviewDialog action={action} controls={controls} cancel={() => setAction(undefined)}
        submit={note => void submit(action, note)} />}
    </ChinesePageShell>
  )
}
