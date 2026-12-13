import { StickerCard } from '@rosie/ui'
import { Badge, Button } from '@rosie/ui/themes'
import CoachResponse from '../CoachResponse'
import ReviewForm from './ReviewForm'
import { directionWarning } from './summary'
import { criteria, failureLabels, reviewCriteria, type EvaluationCase, type EvaluationRun } from './types'
import type { useEvaluations } from './useEvaluations'

const date = new Intl.DateTimeFormat('zh-CN', {
  timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false,
})

function RunOutput({ run }: { run: EvaluationRun }) {
  const warning = directionWarning(run)
  return (
    <div className="space-y-2">
      <div className="text-text-secondary flex flex-wrap gap-x-3 gap-y-1 text-xs tabular-nums">
        <span>{date.format(new Date(run.created_at))}</span>
        <span>{run.model}</span>
        <span>版本 {run.snapshot.version}</span>
        {run.elapsed_ms !== null && <span>耗时 {run.elapsed_ms} ms</span>}
      </div>
      {run.status === 'pending' && <p role="status">评估进行中，请稍后刷新记录。</p>}
      {run.failure && (
        <p className="font-bold text-amber-900">仅本地提示 · {failureLabels[run.failure]}</p>
      )}
      {run.feedback && <CoachResponse feedback={run.feedback} />}
      {warning && (
        <StickerCard tone="warning" size="sm" variant="soft" radius="md">
          <p className="text-sm font-bold text-amber-900">{warning}。请对照当天任务人工核对，提示不会改动评阅。</p>
        </StickerCard>
      )}
      {run.failure ? <p>{run.snapshot.localHint}</p> : (
        <details className="text-sm">
          <summary className="cursor-pointer py-1 font-semibold text-sky-900">对照本地提示</summary>
          <p>{run.snapshot.localHint}</p>
        </details>
      )}
    </div>
  )
}

interface Props {
  item: EvaluationCase
  latest?: EvaluationRun
  selected?: EvaluationRun
  evaluation: ReturnType<typeof useEvaluations>
  onSelectRun: (id?: string) => void
}

export default function EvaluationDetail({ item, latest, selected, evaluation, onSelectRun }: Props) {
  const { busy, dirty, history, index, loadHistory, save, run, setDirty } = evaluation
  const locked = busy || dirty
  const result = selected ?? latest
  const sample = result?.snapshot ?? item
  const old = sample.version !== item.version
  const historical = result && latest?.id !== result.id
  return (
    <section className="min-w-0 space-y-3">
      <StickerCard as="article" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <Badge color="green" size="2" radius="full">{sample.id}</Badge>
            <strong>G{sample.grade} · 第 {sample.week} 周 · 第 {sample.day} 天</strong>
            <Badge color="gray" radius="full">{sample.stage}</Badge>
            {(historical || old) && <Badge color="orange" radius="full">历史记录</Badge>}
          </div>
          <Button color="green" disabled={locked || !index?.configured ||
            (latest?.status === 'pending' && latest.snapshot.version === item.version)}
            onClick={() => { onSelectRun(); run([item], 'manual') }}>
            {latest ? old || historical ? '评估当前版本' : '重新评估' : '评估这份习作'}
          </Button>
        </div>
        <div>
          <h2 className="text-xl font-black">{sample.title}</h2>
          <p className="mt-1 leading-6">{sample.tip}</p>
          <p lang="en" className="mt-1 font-bold">{sample.prompt}</p>
        </div>
        <details className="text-sm">
          <summary className="cursor-pointer py-1 font-semibold text-emerald-900">
            本周目标{sample.reading && '和阅读材料'}
          </summary>
          <p className="py-1">{sample.goal}</p>
          {sample.reading && <p lang="en" className="leading-6 whitespace-pre-wrap">{sample.reading}</p>}
        </details>
        <StickerCard tone="paper" variant="soft" radius="md" className="space-y-2">
          <h3 className="font-bold">模拟习作</h3>
          <p lang="en" className="text-lg leading-7 whitespace-pre-wrap wrap-anywhere">{sample.text}</p>
        </StickerCard>
      </StickerCard>

      <div className="grid gap-3 xl:grid-cols-2">
        <StickerCard tone="mint" className="min-w-0 space-y-2 leading-6">
          <h3 className="font-black">预期教学判断</h3>
          <p>{sample.expected}</p>
          <h4 className="pt-1 text-sm font-bold text-amber-900">应避免的反馈</h4>
          <p className="text-sm">{sample.avoid}</p>
        </StickerCard>
        <StickerCard tone="sky" className="min-w-0 space-y-2 leading-6">
          <h3 className="font-black">实际反馈</h3>
          {result ? <RunOutput run={result} /> : (
            <>
              <p>点击「评估这份习作」后，这里会显示学生看到的反馈。</p>
              <details className="text-sm">
                <summary className="cursor-pointer py-1 font-semibold text-sky-900">预览本地提示</summary>
                <p>{item.localHint}</p>
              </details>
            </>
          )}
        </StickerCard>
      </div>

      {result?.feedback && (
        <ReviewForm key={result.id + '-' + result.revision} review={result.review} disabled={busy}
          onDirty={setDirty} onSave={review => save(result, review)} />
      )}
      {dirty && <p className="text-sm font-bold text-amber-900">请先保存或取消评阅修改，再切换样本或复测。</p>}
      {latest && (
        <StickerCard className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-black">复测记录</h3>
            {historical && <Button disabled={locked} variant="soft" onClick={() => onSelectRun()}>回到最近一次</Button>}
            {!history && (
              <Button variant="soft" color="gray" disabled={locked} onClick={() => loadHistory(item.id)}>
                查看历史
              </Button>
            )}
          </div>
          {history?.runs.map(row => (
            <div key={row.id} className="border-kid-line space-y-2 border-t-2 pt-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-sm font-bold">
                  {row.review ? criteria.every(key => row.review?.checks[key]) ? '通过' : '需调整'
                    : row.feedback ? '待评阅' : row.failure ? '仅本地提示' : '进行中'}
                  {row.reviewed_at && ' · 评阅于 ' + date.format(new Date(row.reviewed_at))}
                </span>
                <Button size="2" variant="soft" disabled={locked || result?.id === row.id}
                  onClick={() => onSelectRun(row.id)}>
                  {result?.id === row.id ? '当前查看' : '查看与评阅'}
                </Button>
              </div>
              <RunOutput run={row} />
              {row.review && criteria.filter(key => !row.review?.checks[key]).map(key => (
                <p key={key} className="text-sm text-amber-900">未达到 · {reviewCriteria[key]}</p>
              ))}
              {row.review?.note && <p className="text-sm whitespace-pre-wrap wrap-anywhere">{row.review.note}</p>}
            </div>
          ))}
          {history?.more && <Button variant="soft" disabled={locked} onClick={() => loadHistory(item.id, true)}>更早记录</Button>}
        </StickerCard>
      )}
    </section>
  )
}
