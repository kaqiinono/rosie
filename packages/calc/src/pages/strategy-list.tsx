'use client'

import { useState } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { useAuth } from '@rosie/core'
import { Check, LoadingOverlay, PageShell, Pencil, StickerCard, Trash2 } from '@rosie/ui'
import { Badge, Button, Switch } from '@rosie/ui/themes'
import { useCalcStrategies, type CalcStrategy } from '../hooks/useCalcSettings'
import { BLOCK_GROUPS, blockById } from '../utils/calc-blocks'
import { skeletonMeta } from '../utils/calc-mixed'
import { calcPlannedQuestionCount } from '../utils/calc-planned-question-count'

function strategyLabels(strategy: CalcStrategy) {
  const blockLabels = strategy.settings.selectedBlocks.map(({ id }) => {
    const block = blockById(id)
    const group = BLOCK_GROUPS.find((item) => item.group === block?.group)
    return { id, group: group?.label, label: block?.label ?? id }
  })
  const mixedLabels = strategy.settings.mixedOps
    .filter((mixed) => mixed.enabled)
    .map((mixed) => ({
      id: mixed.id,
      group: '混合',
      label: mixed.label ?? skeletonMeta(mixed.skeleton).label,
    }))
  return [...blockLabels, ...mixedLabels]
}

function StrategyCard({
  strategy,
  busy,
  onToggle,
  onDelete,
}: {
  strategy: CalcStrategy
  busy: boolean
  onToggle: () => void
  onDelete: () => void
}) {
  const labels = strategyLabels(strategy)
  const questionCount = calcPlannedQuestionCount(strategy.settings)

  return (
    <StickerCard as="article" elevation={strategy.isActive ? 'md' : 'sm'}>
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-lg font-black break-words text-violet-950 [overflow-wrap:anywhere] sm:text-xl">
              {strategy.name}
            </h2>
            {strategy.isActive && (
              <Badge color="green" radius="full" highContrast>
                <Check size={14} aria-hidden /> 当前默认
              </Badge>
            )}
          </div>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm font-bold text-slate-600">
            <span aria-label={`题目总数 ${questionCount} 题`}>
              每次 <strong className="font-fredoka text-xl text-violet-700 tabular-nums">{questionCount}</strong> 题
            </span>
            <span>{strategy.settings.countMode === 'auto' ? '自适应分配' : '按占比分配'}</span>
          </div>
        </div>
        <label className="flex min-h-11 shrink-0 cursor-pointer items-center gap-2">
          <span className="hidden text-sm font-semibold text-slate-600 sm:inline">启用</span>
          <Switch
            checked={strategy.isActive}
            aria-label={`${strategy.isActive ? '禁用' : '启用'}策略 ${strategy.name}`}
            disabled={busy}
            onCheckedChange={onToggle}
            color="green"
            size="3"
          />
        </label>
      </div>

      <div className="mt-4">
        <h3 className="mb-2 text-sm font-bold text-slate-700">运算题型 · {labels.length} 项</h3>
        <ul className="flex flex-wrap gap-2" aria-label="完整运算标签列表">
          {labels.length > 0 ? labels.map(({ id, group, label }) => (
            <li key={id} className="min-w-0">
              <Badge color={group === '混合' ? 'blue' : 'violet'} size="2" radius="large" highContrast>
                <span className="whitespace-normal [overflow-wrap:anywhere]">
                  {group && <span className="font-bold">{group} · </span>}
                  {label}
                </span>
              </Badge>
            </li>
          )) : (
            <li className="text-sm text-slate-600">尚未选择运算</li>
          )}
        </ul>
      </div>

      <div className="border-kid-line mt-5 flex gap-3 border-t pt-4">
        <Button asChild size="3" color="violet" radius="large" className="min-h-11 flex-1">
          <Link href={`/setting/calc/${strategy.id}`}>
            <Pencil size={17} aria-hidden /> 编辑策略
          </Link>
        </Button>
        <Button type="button" size="3" color="red" variant="soft" radius="large"
          disabled={busy} onClick={onDelete} className="min-h-11">
          <Trash2 size={17} aria-hidden /> 删除
        </Button>
      </div>
    </StickerCard>
  )
}

export default function CalcStrategyListPage() {
  const { user } = useAuth()
  const { strategies, setStrategyEnabled, deleteStrategy, isLoading, error } =
    useCalcStrategies(user)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [actionError, setActionError] = useState('')

  const runAction = async (id: string, action: () => Promise<void>) => {
    setBusyId(id)
    setActionError('')
    try {
      await action()
    } catch (actionFailure: unknown) {
      setActionError(
        actionFailure instanceof Error ? actionFailure.message : '操作失败，请稍后重试',
      )
    } finally {
      setBusyId(null)
    }
  }

  const activeStrategy = strategies.find((strategy) => strategy.isActive)

  return (
    <PageShell
      title="口算策略"
      width="narrow"
      backHref="/setting"
      backLabel="返回设置"
      icon={<Image src="/home-stickers/calculator.webp" alt="" width={30} height={30} unoptimized />}
      actions={
        <Button asChild size="3" color="violet" className="min-h-11">
          <Link href="/setting/calc/new">＋ 新增策略</Link>
        </Button>
      }
    >
      <div className="space-y-5">
        {(error || actionError) && (
          <StickerCard role="alert" tone="danger" elevation="flat" size="sm">
            {actionError || '策略加载失败，请刷新页面重试'}
          </StickerCard>
        )}

        {isLoading ? (
          <div className="relative flex min-h-64 flex-col">
            <LoadingOverlay visible placement="content" />
          </div>
        ) : strategies.length === 0 ? (
          !error && (
            <StickerCard as="section" tone="violet" size="lg" className="text-center">
              <Image src="/settings-art/rosie-tools.webp" alt="" width={140} height={120} className="mx-auto" unoptimized />
              <h2 className="mt-4 text-xl font-black text-violet-950">还没有口算策略</h2>
              <p className="mt-2 text-sm text-violet-900">第一条策略会自动设为默认，供今日计划使用。</p>
              <Button asChild color="violet" size="3" className="mt-5">
                <Link href="/setting/calc/new">创建第一条策略</Link>
              </Button>
            </StickerCard>
          )
        ) : (
          <>
            <StickerCard as="header" tone="violet" size="none"
              className="relative isolate flex min-h-32 items-center overflow-hidden px-4 py-4 sm:min-h-40 sm:px-7">
              <span aria-hidden className="absolute -right-6 -bottom-24 -z-10 size-52 rounded-full bg-violet-100 sm:-bottom-44 sm:size-96" />
              <div className="w-[66%]">
                <h2 className="text-xl font-black text-violet-950 sm:text-2xl">今日计划</h2>
                <p className="mt-1.5 text-sm font-semibold break-words text-violet-900 [overflow-wrap:anywhere] sm:text-base">
                  {activeStrategy ? <>使用「{activeStrategy.name}」</> : '尚未启用口算策略'}
                </p>
                <p className="mt-1 text-[13px] text-violet-800 sm:text-sm">每个账户同一时间只能启用一条策略。</p>
              </div>
              <Image src="/settings-art/rosie-tools.webp" alt="" width={504} height={420}
                priority unoptimized className="pointer-events-none absolute right-2 bottom-1 h-[94%] w-[32%] object-contain object-right-bottom sm:right-6" />
            </StickerCard>
            {strategies.map((strategy) => (
              <StrategyCard
                key={strategy.id}
                strategy={strategy}
                busy={busyId !== null}
                onToggle={() =>
                  void runAction(strategy.id, () =>
                    setStrategyEnabled(strategy.id, !strategy.isActive),
                  )
                }
                onDelete={() => {
                  if (!window.confirm(`确定删除“${strategy.name}”吗？`)) return
                  void runAction(strategy.id, () => deleteStrategy(strategy.id))
                }}
              />
            ))}
          </>
        )}
      </div>
    </PageShell>
  )
}
