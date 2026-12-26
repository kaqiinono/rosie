'use client'

import { useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { AppDialog, PageShell, StickerCard } from '@rosie/ui'
import { Badge, Button, Checkbox, Select } from '@rosie/ui/themes'
import EvaluationDetail from './EvaluationDetail'
import EvaluationSummary from './EvaluationSummary'
import { evaluationRows, expectedDirection, focusIds, statuses, type Status } from './summary'
import { useEvaluations } from './useEvaluations'

const trialIds = ['A08', 'A09', 'A10']

export default function EvaluationWorkspace({ owner }: { owner: string }) {
  const router = useRouter()
  const evaluation = useEvaluations(owner)
  const { index, error, message, busy, dirty, batch, pause, refresh, history, run, clearHistory } = evaluation
  const [grade, setGrade] = useState(0)
  const [focusOnly, setFocusOnly] = useState(false)
  const [filter, setFilter] = useState<Status>('all')
  const [sampleId, setSampleId] = useState('A08')
  const [runId, setRunId] = useState<string>()
  const [group, setGroup] = useState<'trial' | 'focus' | 'remaining'>()
  const [leaving, setLeaving] = useState(false)
  const detail = useRef<HTMLDivElement>(null)
  const locked = busy || dirty
  const rows = index ? evaluationRows(index) : []
  const focus = focusIds.flatMap(id => rows.filter(row => row.item.id === id))
  const scope = (focusOnly ? focus : rows).filter(row => !grade || row.item.grade === grade)
  const visible = scope.filter(row => filter === 'all' || row.status === filter)
  const current = rows.find(row => row.item.id === sampleId)
  const todo = visible.filter(row => ['new', 'outdated', 'fallback'].includes(row.status)).map(row => row.item)
  const trial = rows.filter(row => trialIds.includes(row.item.id) && row.status !== 'pending').map(row => row.item)
  const priority = focus.filter(row => row.status !== 'pending').map(row => row.item)
  const queue = group === 'focus' ? priority : group === 'trial' ? trial : group === 'remaining' ? todo : []

  function choose(id: string) {
    setSampleId(id)
    setRunId(undefined)
    clearHistory()
  }

  function changeFilters(value: number, status: Status, onlyFocus = focusOnly) {
    setGrade(value)
    setFocusOnly(onlyFocus)
    setFilter(status)
    const first = (onlyFocus ? focus : rows).find(row =>
      (!value || row.item.grade === value) && (status === 'all' || status === row.status))
    choose(first?.item.id ?? '')
  }

  function jumpToSample(id: string) {
    setFilter('all')
    choose(id)
    requestAnimationFrame(() => {
      detail.current?.focus({ preventScroll: true })
      detail.current?.scrollIntoView({ block: 'start' })
    })
  }

  return (
    <PageShell title="写作教练评估" backHref="/admin" width="wide"
      onBack={dirty || batch ? () => setLeaving(true) : undefined}
      actions={<Button variant="soft" color="gray" disabled={locked} onClick={refresh}>刷新记录</Button>}>
      <div className="space-y-4">
        {error && <StickerCard tone="warning" role="alert">{error}</StickerCard>}
        {!index && !error && <p role="status">正在读取模拟习作和评阅记录…</p>}
        {index && (
          <>
            <StickerCard tone="mint" className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-xl font-black text-emerald-950">{index.cases.length} 份模拟习作</h2>
                  <p className="text-text-secondary mt-1 text-sm">
                    {index.model} · 只用预置样本，预期判断仅供人工评阅。每次调用占用当前账号的 AI 额度。
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Button color="green" variant="soft" disabled={locked || !index.configured || !trial.length}
                    onClick={() => setGroup('trial')}>试评 A08–A10</Button>
                  <Button color="green" variant="soft" disabled={locked || !index.configured || !priority.length}
                    onClick={() => setGroup('focus')}>重点试评 {priority.length} 份</Button>
                  <Button color="green" disabled={locked || !index.configured || !todo.length}
                    onClick={() => setGroup('remaining')}>批量评估剩余 {todo.length} 份</Button>
                </div>
              </div>
              {!index.configured && (
                <p className="font-bold text-amber-900">当前未配置智谱密钥或已关闭每日额度。仍可查阅样本、本地提示和历史评阅。</p>
              )}
              <div role="status" className="flex flex-wrap items-center justify-between gap-2 font-semibold">
                {batch ? (
                  <>
                    <span>正在评估 {batch.id} · 已处理 {batch.done} / {batch.total}</span>
                    {batch.total > 1 && <Button variant="soft" color="orange" disabled={batch.stopping} onClick={pause}>
                      {batch.stopping ? '等当前这份结束' : '暂停后续评估'}
                    </Button>}
                  </>
                ) : message}
              </div>
            </StickerCard>

            <StickerCard as="section" className="space-y-3">
              <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
                <h2 className="text-lg font-black">评阅汇总</h2>
                <div className="flex flex-wrap gap-2" role="group" aria-label="按年级筛选">
                  {[0, 1, 2, 3, 4, 5, 6].map(value => (
                    <Button key={value} disabled={locked} aria-pressed={grade === value}
                      color="green" variant={grade === value ? 'solid' : 'soft'} onClick={() => changeFilters(value, filter, focusOnly && value <= 2)}>
                      {value ? 'G' + value : '全部年级'}
                    </Button>
                  ))}
                </div>
                <label className="flex items-center gap-2 text-sm font-bold">
                  <Checkbox color="green" disabled={locked} checked={focusOnly}
                    onCheckedChange={checked => changeFilters(checked && grade > 2 ? 0 : grade, filter, checked === true)} />
                  只看 G1–G2 重点样本
                </label>
              </div>
              <EvaluationSummary rows={scope} locked={locked} onJump={jumpToSample} />
            </StickerCard>

            <div className="grid items-start gap-4 lg:grid-cols-[19rem_minmax(0,1fr)]">
              <StickerCard as="section" className="min-w-0 space-y-3 lg:sticky lg:top-[calc(4.5rem+var(--app-top-inset,0px))]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-black">样本 · {visible.length}</h2>
                  <Select.Root value={filter} disabled={locked} onValueChange={value => changeFilters(grade, value as Status)}>
                    <Select.Trigger aria-label="按评估状态筛选" />
                    <Select.Content position="popper">
                      {Object.entries(statuses).map(([key, title]) => <Select.Item key={key} value={key}>{title}</Select.Item>)}
                    </Select.Content>
                  </Select.Root>
                </div>
                <div className="max-h-52 space-y-1 overflow-y-auto p-1 lg:max-h-[60vh]" role="group" aria-label="选择模拟习作">
                  {visible.map(({ item, status }) => (
                    <Button key={item.id} className="w-full" disabled={locked} size="3"
                      color={sampleId === item.id ? 'green' : 'gray'} variant={sampleId === item.id ? 'soft' : 'ghost'}
                      aria-pressed={sampleId === item.id} onClick={() => choose(item.id)}>
                      <span className="flex min-w-0 flex-1 items-center gap-2 text-sm">
                        <strong>{item.id}</strong>
                        <span className="flex-1 truncate text-left">{item.title}</span>
                        <Badge radius="full" color={status === 'pass' ? 'green'
                          : ['revise', 'fallback'].includes(status) ? 'amber' : status === 'waiting' ? 'blue' : 'gray'}>
                          {statuses[status]}
                        </Badge>
                      </span>
                    </Button>
                  ))}
                  {!visible.length && <p className="py-2 text-sm">当前筛选下没有样本。</p>}
                </div>
              </StickerCard>

              <div ref={detail} tabIndex={-1} className="min-w-0 scroll-mt-20">
                {current && (
                  <EvaluationDetail key={current.item.id} item={current.item} latest={current.latest}
                    selected={history?.runs.find(row => row.id === runId)}
                    evaluation={evaluation} onSelectRun={setRunId} />
                )}
              </div>
            </div>
          </>
        )}
      </div>
      <AppDialog title="离开写作教练评估？" open={leaving} onOpenChange={setLeaving}>
        <p>{dirty ? '离开后将丢失未保存的评阅修改。' : batch
          ? '离开后会停止后续请求。已记录的结果会保留，当前这份可能已占用额度。'
          : '本次操作已结束，记录可在评估页查看。'}</p>
        <div className="mt-4 flex justify-end gap-3">
          <Button variant="soft" color="gray" onClick={() => setLeaving(false)}>留在本页</Button>
          <Button color="orange" onClick={() => router.push('/admin')}>离开</Button>
        </div>
      </AppDialog>
      <AppDialog title={group === 'focus' ? '开始重点试评' : '开始批量评估'}
        open={queue.length > 0} onOpenChange={open => { if (!open) setGroup(undefined) }}>
        <div className="space-y-4">
          <p>{group === 'remaining'
            ? '只补评还没有有效反馈的样本。'
            : '已评估的样本会复测，旧结果保留在复测记录中。'}
            同一账号下正在评估或确认后已有新记录的样本会跳过。</p>
          <p>将按顺序评估 {queue.length} 份模拟习作，最多使用 {queue.length} 次当前账号的 AI 额度。可中途暂停，离开页面会停止后续请求。</p>
          {group === 'focus' ? (
            <ol className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
              {queue.map(item => (
                <li key={item.id} className="flex items-center gap-2">
                  <strong>{item.id}</strong>
                  <Badge radius="full" color="gray">{expectedDirection(item) ?? '人工核对'}</Badge>
                </li>
              ))}
            </ol>
          ) : (
            <p className="text-text-secondary max-h-36 overflow-y-auto text-sm">{queue.map(item => item.id).join(' · ')}</p>
          )}
          <div className="flex justify-end gap-3">
            <Button color="gray" variant="soft" onClick={() => setGroup(undefined)}>取消</Button>
            <Button color="green" disabled={locked || !queue.length} onClick={() => {
              if (group === 'focus') {
                setGrade(0)
                setFocusOnly(true)
              } else if (grade && grade !== queue[0].grade) setGrade(queue[0].grade)
              setFilter('all')
              choose(queue[0].id)
              run(queue, group === 'remaining' ? 'remaining' : 'manual')
              setGroup(undefined)
            }}>开始评估</Button>
          </div>
        </div>
      </AppDialog>
    </PageShell>
  )
}
