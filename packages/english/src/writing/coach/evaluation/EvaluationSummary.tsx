import { Button, Progress } from '@rosie/ui/themes'
import { summarize, type EvaluationRow } from './summary'
import { failureLabels, reviewCriteria, type Criterion } from './types'

const labels: Record<Criterion, string> = {
  accurate: '引用与事实准确', independent: '保留自主表达', age: '用词适龄',
  goal: '紧扣当天目标', stop: '适时收尾',
}

interface Props {
  rows: EvaluationRow[]
  locked: boolean
  onJump: (id: string) => void
}

export default function EvaluationSummary({ rows, locked, onJump }: Props) {
  const { reviewed, passed, checks, waiting, failures, warnings, timed, averageMs } = summarize(rows)
  const fallback = rows.filter(row => row.status === 'fallback').length

  function sampleLinks(ids: string[], reason: string) {
    const buttons = ids.map(id => (
      <Button key={id} size="2" color="gray" variant="soft" disabled={locked}
        aria-label={reason + '，查看 ' + id} onClick={() => onJump(id)}>{id}</Button>
    ))
    return (
      <div className="flex flex-wrap items-center gap-1.5">
        {buttons.slice(0, 4)}
        {buttons.length > 4 && (
          <details>
            <summary className="cursor-pointer py-1 font-semibold text-emerald-900">另 {buttons.length - 4} 份</summary>
            <div className="mt-1 flex flex-wrap gap-1.5">{buttons.slice(4)}</div>
          </details>
        )}
      </div>
    )
  }

  return (
    <div className="space-y-3 text-sm tabular-nums">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        <strong>已评阅 {reviewed} / {rows.length}</strong>
        {reviewed > 0 && <>
          <span>五项全通过 {passed} 份（{Math.round(100 * passed / reviewed)}%）</span>
          <span>需调整 {reviewed - passed} 份</span>
        </>}
        <span>待评阅 {waiting.length} 份</span>
        <span>仅本地提示 {fallback} 份</span>
      </div>
      <Progress aria-label="最新版本人工评阅进度" value={rows.length ? 100 * reviewed / rows.length : 0} color="green" />
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="space-y-2">
          <h3 className="font-black">五项人工判断</h3>
          {reviewed ? (
            <div className="divide-kid-line divide-y">
              {checks.map(({ key, problems }) => (
                <div key={key} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2">
                  <span className="w-28 font-semibold" title={reviewCriteria[key]}>{labels[key]}</span>
                  <span>符合 {reviewed - problems.length} / {reviewed}</span>
                  {!!problems.length && <>
                    <span className="text-amber-900">不符合 {problems.length}</span>
                    {sampleLinks(problems, labels[key] + '未达到')}
                  </>}
                </div>
              ))}
            </div>
          ) : <p className="text-text-secondary">暂无完整评阅。保存五项判断后，这里会列出各项符合数和问题样本。</p>}
        </div>
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <h3 className="font-black">有效反馈耗时</h3>
            <span>{averageMs === null ? '暂无记录' : '平均 ' + averageMs + ' ms（' + timed + ' 份）'}</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-black">待评阅</h3>
            {waiting.length ? sampleLinks(waiting, '待评阅') : '暂无'}
          </div>
          <h3 className="font-black">失败原因{!fallback && <span className="ml-3 font-normal">暂无</span>}</h3>
          {Array.from(failures, ([failure, ids]) => (
            <div key={failure} className="flex flex-wrap items-center gap-2">
              <span>{failureLabels[failure]} · {ids.length} 份</span>
              {sampleLinks(ids, failureLabels[failure])}
            </div>
          ))}
          {warnings.size > 0 && (
            <div className="space-y-2 text-amber-900">
              <h3 className="font-black">收尾与追问方向不同，需人工核对</h3>
              {Array.from(warnings, ([warning, ids]) => (
                <div key={warning} className="flex flex-wrap items-center gap-2">
                  <span>{warning} · {ids.length} 份</span>
                  {sampleLinks(ids, warning)}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
      <p className="text-text-secondary text-xs leading-5">
        每份样本只看当前版本的最近一次记录。耗时含待评阅的有效反馈，五项统计只计已保存的完整评阅。方向提示不参与判定。
      </p>
    </div>
  )
}
