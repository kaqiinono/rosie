'use client'

import { useState } from 'react'
import type { AiQualityMetrics } from '@rosie/ai'
import { useAuth } from '@rosie/core'
import { AppDialog, StickerCard } from '@rosie/ui'
import { Button } from '@rosie/ui/themes'
import { LoadStatus, useQuery } from './EnglishSyncRequest'

type UsageReport = {
  days: number
  metrics: Pick<AiQualityMetrics, 'chat'>
  truncated?: boolean
}

const failureLabels: Record<string, string> = {
  daily_limit: '达到本站每日限额',
  quota: '智谱额度不足',
  rate_limit: '请求过于频繁',
  timeout: '请求超时',
  unavailable: '服务不可用',
  unconfigured: '模型未配置',
}

const count = (value: number) => value.toLocaleString('zh-CN')

function UsageDetails({ userId }: { userId: string }) {
  const { data, loading, error, retry } = useQuery<UsageReport>(userId, '/api/ai/metrics?days=7')
  const chat = data?.metrics?.chat
  if (loading || error || !data || !chat) {
    return <LoadStatus loading={loading} error="暂时无法读取用量。" retry={retry} />
  }
  const failed = chat.modelCalls - chat.successfulCalls
  const reasons = Object.entries(chat.failures).filter(([, n]) => n > 0)
  const hasUsage = chat.modelCalls || chat.prepared || chat.cacheHits || chat.fallbackResponses
  return (
    <div className="space-y-3 text-sm leading-6 text-text-primary tabular-nums">
      {data.truncated && (
        <p role="status" className="font-bold text-orange-800">仅统计了部分记录，实际用量可能更高。</p>
      )}
      {hasUsage ? (
        <dl className="space-y-2">
          <div className="flex flex-wrap items-baseline justify-between gap-x-3">
            <dt className="font-bold">GLM 实时请求</dt>
            <dd><strong className="text-xl">{count(chat.modelCalls)}</strong> 次</dd>
          </div>
          {chat.modelCalls > 0 && (
            <div className="flex justify-between text-text-secondary">
              <dt>请求结果</dt>
              <dd>成功 {count(chat.successfulCalls)} 次 · 失败 {count(failed)} 次</dd>
            </div>
          )}
          <div className="flex justify-between">
            <dt>预存讲解</dt><dd>{count(chat.prepared)} 次</dd>
          </div>
          <div className="flex justify-between">
            <dt>缓存命中</dt><dd>{count(chat.cacheHits)} 次</dd>
          </div>
        </dl>
      ) : <p role="status">近 {data.days} 天暂无用量记录。</p>}
      {chat.fallbackResponses > 0 && (
        <StickerCard tone="warning" elevation="flat" size="sm" radius="md">
          <p className="font-bold">未能实时回答 {count(chat.fallbackResponses)} 次</p>
          {reasons.map(([reason, n]) => (
            <p key={reason} className="flex justify-between gap-2">
              <span>{failureLabels[reason] ?? '其他原因'}</span><span>{count(n)} 次</span>
            </p>
          ))}
          {!!(chat.failures.daily_limit || chat.failures.unconfigured) && (
            <p className="mt-1 text-xs text-text-secondary">达到本站限额或未配置模型时，不会向 GLM 发送请求。</p>
          )}
        </StickerCard>
      )}
      {chat.modelCalls > 0 && (
        <div className="border-t border-kid-line pt-3">
          {chat.callsWithTokenCounts ? (
            <>
              <p className="font-bold">已上报 Token（{count(chat.callsWithTokenCounts)} / {count(chat.modelCalls)} 次请求）</p>
              <p>输入 {count(chat.inputTokens)} · 输出 {count(chat.outputTokens)}</p>
            </>
          ) : <p className="text-text-secondary">暂未收到 GLM 上报的 Token 用量。</p>}
        </div>
      )}
    </div>
  )
}

export function AiChatUsage() {
  const { user } = useAuth()
  const [open, setOpen] = useState(false)
  return (
    <AppDialog open={open} onOpenChange={setOpen} title="AI 用量"
      description="近 7 天 · 仅统计全站「不不」对话，不代表智谱账户余额。"
      trigger={<Button type="button" size="2" color="gray" variant="soft" className="min-h-11">AI 用量</Button>}>
      {open && user && <UsageDetails key={user.id} userId={user.id} />}
    </AppDialog>
  )
}
