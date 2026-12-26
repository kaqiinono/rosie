'use client'

import { useEffect, useRef, useState } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { useAuth } from '@rosie/core'
import type { CalcSettings } from '@rosie/core'
import { Check, LoadingOverlay, PageShell, StickerCard, Target, Trash2 } from '@rosie/ui'
import { Badge, Button, IconButton, Switch, TextField } from '@rosie/ui/themes'
import {
  DEFAULT_CALC_SETTINGS,
  normalizeCalcSettings,
  useCalcStrategies,
} from '../hooks/useCalcSettings'
import SessionTimingControls from '../components/SessionTimingControls'
import BlockPicker from '../components/BlockPicker'
import MixedOpList from '../components/MixedOpList'
import CalcConfigBar from '../components/CalcConfigBar'
import PerTypeTimeChips from '../components/PerTypeTimeChips'
import TierTargetsSheet, { type TierTargetItem } from '../components/TierTargetsSheet'
import { playSfx } from '../components/audio'
import { blocksByGroup, blockById, BLOCK_GROUPS, type CalcBlock } from '../utils/calc-blocks'
import { allocatePercentages } from '../utils/calc-helpers'
import { isMixedOpValid, skeletonMeta, SKELETONS } from '../utils/calc-mixed'
import { calcPlannedQuestionCount } from '../utils/calc-planned-question-count'

interface PerTypeCardProps {
  label: string
  targetId: string
  count: number
  plannedCount?: number
  seconds: number | null
  /** 显示占比行（仅按占比分配模式；自动分配时只显示目标时间）。 */
  showCount: boolean
  /** 显示目标时间行（仅限时答题总开关打开时）。 */
  showSeconds: boolean
  /** 显示删除按钮（仅精准设置模式）。 */
  showDelete?: boolean
  onCount: (n: number) => void
  onSeconds: (s: number) => void
  onDelete?: () => void
}

const PERCENT_OPTIONS = [10, 20, 25, 30, 50]

// 每个选中题型一张卡：目标时间仅总开关打开时可设；占比仅在手动模式显示。
function PerTypeConfigCard({
  label,
  targetId,
  count,
  plannedCount,
  seconds,
  showCount,
  showSeconds,
  showDelete,
  onCount,
  onSeconds,
  onDelete,
}: PerTypeCardProps) {
  const [cleared, setCleared] = useState(false)
  return (
    <StickerCard tone="violet" variant="soft" radius="md" size="sm" className="@container space-y-3">
      <div className="flex items-center gap-2">
        <h4 className="min-w-0 flex-1 text-[15px] font-bold text-violet-950 [overflow-wrap:anywhere]">
          {label}
        </h4>
        {plannedCount != null && (
          <Badge color="violet" size="2" radius="full" highContrast className="shrink-0 tabular-nums">
            预计 {plannedCount} 题
          </Badge>
        )}
        {showDelete && onDelete && (
          <IconButton
            type="button"
            onClick={onDelete}
            aria-label={`移除 ${label}`}
            color="red"
            variant="ghost"
            size="3"
            className="min-h-11 min-w-11 shrink-0"
          >
            <Trash2 size={17} aria-hidden />
          </IconButton>
        )}
      </div>
      {showCount && (
        <div className="space-y-2">
          <div className="text-sm font-bold text-violet-950">占比</div>
          <div role="group" aria-label={`${label}的占比`}
            className="grid grid-cols-3 gap-2 @[28rem]:grid-cols-[repeat(5,minmax(0,1fr))_6rem]">
            {PERCENT_OPTIONS.map((n) => (
              <Button
                key={n}
                type="button"
                onClick={() => onCount(n)}
                aria-pressed={count === n}
                color="violet"
                variant={count === n ? 'solid' : 'soft'}
                size="2"
                className="min-h-11 min-w-0 tabular-nums"
              >
                {n}%
              </Button>
            ))}
            <TextField.Root
              aria-label={`${label}的权重或占比`}
              type="number"
              inputMode="numeric"
              min={1}
              max={100}
              size="2"
              color="violet"
              className="min-h-11 min-w-0 tabular-nums"
              value={cleared ? '' : count}
              onFocus={(event) => event.currentTarget.select()}
              onBlur={() => setCleared(false)}
              onChange={(event) => {
                const raw = event.currentTarget.value
                setCleared(raw === '')
                if (raw === '') return
                const value = Math.min(100, Math.max(1, Math.floor(Number(raw))))
                if (Number.isFinite(value)) onCount(value)
              }}
            >
              <TextField.Slot side="right">%</TextField.Slot>
            </TextField.Root>
          </div>
        </div>
      )}
      {showSeconds && (
        <div className="space-y-2">
          <div className="text-sm font-bold text-violet-950">目标时间</div>
          <PerTypeTimeChips targetId={targetId} value={seconds} onChange={onSeconds} />
        </div>
      )}
    </StickerCard>
  )
}

interface ToggleRowProps {
  label: string
  description: string
  value: boolean
  onChange: (v: boolean) => void
}

function ToggleRow({ label, description, value, onChange }: ToggleRowProps) {
  return (
    <label className="flex min-h-11 cursor-pointer items-center justify-between gap-4 py-3">
      <span className="min-w-0">
        <span className="text-text-primary block text-[15px] font-bold">{label}</span>
        <span className="text-text-secondary mt-1 block text-[13px] leading-relaxed">{description}</span>
      </span>
      <Switch
        size="3"
        checked={value}
        color="violet"
        className="shrink-0"
        aria-label={label}
        onCheckedChange={onChange}
      />
    </label>
  )
}

const SECTIONS = [
  { id: 'types', title: '选题型', image: '/home-stickers/calculator.webp' },
  { id: 'allocation', title: '分题量', image: '/math-adventure/notes.webp' },
  { id: 'rules', title: '设规则', image: '/home-stickers/tomato.webp' },
] as const

function SectionHeading({ section, detail }: { section: typeof SECTIONS[number]; detail?: string }) {
  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
      <h2 className="flex items-center gap-2 text-lg font-black text-violet-950 sm:text-xl">
        <Image src={section.image} alt="" width={36} height={36} unoptimized />
        {section.title}
      </h2>
      {detail && <Badge color="violet" radius="full" size="2">{detail}</Badge>}
    </div>
  )
}

export default function CalcSettingsPage() {
  const { user } = useAuth()
  const router = useRouter()
  const pathname = usePathname()
  const pathSegment = pathname.split('/').filter(Boolean).at(-1)
  const strategyId = pathSegment === 'new' ? null : (pathSegment ?? null)
  const { strategies, createStrategy, saveStrategy, isLoading } = useCalcStrategies(user)
  const [settings, setSettings] = useState<CalcSettings>(() => ({
    ...DEFAULT_CALC_SETTINGS,
    selectedBlocks: DEFAULT_CALC_SETTINGS.selectedBlocks.map((block) => ({ ...block })),
    mixedOps: [],
  }))
  const [strategyName, setStrategyName] = useState('')
  const nameInputRef = useRef<HTMLInputElement>(null)
  const allocationRef = useRef<HTMLDivElement>(null)
  const initializedForRef = useRef<string | null>(null)
  const [saveStatus, setSaveStatus] = useState<'idle' | 'saving' | 'saved'>('idle')
  const [saveError, setSaveError] = useState('')
  const [tierSheetOpen, setTierSheetOpen] = useState(false)
  const enabledMixed = settings.mixedOps.filter((operation) => operation.enabled)
  const configuredSources = [...settings.selectedBlocks, ...enabledMixed]
  const configuredPercentageTotal = configuredSources.reduce((sum, source) => sum + source.count, 0)

  const strategy = strategyId ? strategies.find((item) => item.id === strategyId) : undefined

  useEffect(() => {
    if (isLoading) return
    const initializationKey = strategyId ?? 'new'
    if (initializedForRef.current === initializationKey) return
    let cancelled = false
    queueMicrotask(() => {
      if (cancelled) return
      initializedForRef.current = initializationKey
      if (strategy) {
        setStrategyName(strategy.name)
        setSettings({
          ...strategy.settings,
          selectedBlocks: strategy.settings.selectedBlocks.map((block) => ({ ...block })),
          mixedOps: strategy.settings.mixedOps.map((mixed) => ({
            ...mixed,
            blockIds: [...mixed.blockIds],
          })),
        })
      } else {
        setStrategyName('')
        setSettings({
          ...DEFAULT_CALC_SETTINGS,
          selectedBlocks: DEFAULT_CALC_SETTINGS.selectedBlocks.map((block) => ({ ...block })),
          mixedOps: [],
        })
      }
    })
    return () => {
      cancelled = true
    }
  }, [isLoading, strategy, strategyId])

  const update = (patch: Partial<CalcSettings>) => {
    setSettings((current) => ({ ...current, ...patch }))
    if (saveError) setSaveError('')
  }

  const normalizePercentages = () => {
    const { selectedBlocks, mixedOps } = normalizeCalcSettings(settings)
    update({ selectedBlocks, mixedOps })
  }

  const handleSave = async () => {
    if (saveStatus !== 'idle') return
    if (!strategyName.trim()) {
      setSaveError('请输入策略名称')
      window.scrollTo({ top: 0 })
      nameInputRef.current?.focus({ preventScroll: true })
      return
    }
    if (!configuredSources.length || enabledMixed.some((op) => !isMixedOpValid(op))) {
      setSaveError('请至少选择一种有效题型。普通混合运算中的除法需要选择整除题型。')
      return
    }
    if (settings.countMode === 'manual' && configuredPercentageTotal !== 100) {
      setSaveError(`各题型占比合计需要为 100%，当前为 ${configuredPercentageTotal}%`)
      allocationRef.current?.scrollIntoView({ block: 'start' })
      return
    }
    setSaveError('')
    setSaveStatus('saving')
    try {
      if (strategyId) await saveStrategy(strategyId, strategyName, settings)
      else await createStrategy(strategyName, settings)
      setSaveStatus('saved')
      playSfx('coin', settings.soundEnabled)
      window.setTimeout(() => router.push('/setting/calc'), 450)
    } catch (error: unknown) {
      setSaveStatus('idle')
      setSaveError(error instanceof Error ? error.message : '保存失败，请稍后重试')
    }
  }

  const toggleBlock = (id: string) => {
    const exists = settings.selectedBlocks.some((b) => b.id === id)
    update({
      selectedBlocks: exists
        ? settings.selectedBlocks.filter((b) => b.id !== id)
        : [...settings.selectedBlocks, { id, count: 20, seconds: 0 }],
    })
  }

  const toggleGroup = (group: CalcBlock['group'], on: boolean) => {
    const ids = blocksByGroup(group).map((b) => b.id)
    const have = new Map(settings.selectedBlocks.map((b) => [b.id, b]))
    if (on)
      ids.forEach((i) => {
        if (!have.has(i)) have.set(i, { id: i, count: 20, seconds: 0 })
      })
    else ids.forEach((i) => have.delete(i))
    update({ selectedBlocks: [...have.values()] })
  }

  const patchBlock = (id: string, patch: Partial<(typeof settings.selectedBlocks)[number]>) => {
    update({
      selectedBlocks: settings.selectedBlocks.map((b) => (b.id === id ? { ...b, ...patch } : b)),
    })
  }

  const patchMixed = (id: string, patch: Partial<(typeof settings.mixedOps)[number]>) => {
    update({ mixedOps: settings.mixedOps.map((m) => (m.id === id ? { ...m, ...patch } : m)) })
  }

  const removeBlock = (id: string) => {
    update({ selectedBlocks: settings.selectedBlocks.filter((b) => b.id !== id) })
  }

  const disableMixed = (id: string) => {
    patchMixed(id, { enabled: false })
  }

  const pageProps = {
    backHref: '/setting/calc',
    backLabel: '返回策略列表',
    width: 'narrow' as const,
    icon: <Image src="/home-stickers/calculator.webp" alt="" width={28} height={28} unoptimized className="hidden sm:block" />,
  }

  if (isLoading) {
    return (
      <PageShell {...pageProps} title="策略设置">
        <div className="relative flex min-h-64 flex-col">
          <LoadingOverlay visible placement="content" />
        </div>
      </PageShell>
    )
  }

  if (strategyId && !strategy) {
    return (
      <PageShell {...pageProps} title="策略不存在">
        <StickerCard tone="warning" className="space-y-4 text-center">
          <p>这条口算策略可能已被删除。</p>
          <Button asChild size="3">
            <Link href="/setting/calc">返回策略列表</Link>
          </Button>
        </StickerCard>
      </PageShell>
    )
  }

  const totalQuestions = calcPlannedQuestionCount(settings)
  const plannedCounts = new Map<string, number>()
  if (settings.countMode === 'manual' && configuredPercentageTotal === 100) {
    // 与 buildSession 保持相同的题型顺序和有效性筛选。
    const sources = [
      ...settings.selectedBlocks.filter((block) => blockById(block.id) != null),
      ...enabledMixed.filter(isMixedOpValid),
    ]
    const counts = allocatePercentages(
      totalQuestions,
      sources.map((source) => source.count),
    )
    sources.forEach((source, index) => plannedCounts.set(source.id, counts[index]))
  }

  // 全量运算档位一览：按组排列所有单运算 + 混合骨架
  const allTierItems: TierTargetItem[] = [
    ...BLOCK_GROUPS.flatMap((g) =>
      blocksByGroup(g.group).map((b) => ({
        label: b.label,
        targetId: b.id,
        kind: 'block' as const,
        group: g.label,
      })),
    ),
    ...SKELETONS.map((s) => ({
      label: s.label,
      targetId: s.id,
      kind: 'mixed' as const,
      group: '混合运算',
    })),
  ]

  const manual = settings.countMode === 'manual'
  const balanced = configuredPercentageTotal === 100
  const canNormalize = configuredSources.length > 0 && configuredSources.length <= 100 && !balanced

  const editor = (
    <PageShell
      {...pageProps}
      padded={false}
      title={strategyId ? '编辑口算策略' : '新增口算策略'}
      actions={
        <>
          <Button asChild variant="soft" radius="full" size="2" color="sky" className="min-h-11 min-w-11">
            <Link href="/calc/report" aria-label="学习报告" title="学习报告">
              <Image src="/math-adventure/trophy.webp" width={23} height={23} alt="" unoptimized />
              <span className="hidden sm:inline">学习报告</span>
            </Link>
          </Button>
          <Button
            type="button"
            onClick={() => setTierSheetOpen(true)}
            aria-label="档位标准"
            title="档位标准"
            variant="soft"
            color="violet"
            size="2"
            className="min-h-11 min-w-11"
          >
            <Target size={19} aria-hidden />
            <span className="hidden min-[380px]:inline">档位标准</span>
          </Button>
        </>
      }
    >
      <main className="mx-auto max-w-[860px] space-y-5 px-3.5 py-5 sm:px-4">
        {/* 名称区滚出视口后才停住卡片，顶部只保留导航。 */}
        <StickerCard
          as="section"
          tone="violet"
          size="none"
          className="sticky top-[calc(var(--app-top-inset,0px)-var(--name-height)-2px)] z-30 px-4 pb-4 [--name-height:6.25rem] sm:px-5 sm:pb-5 sm:[--name-height:6.5rem]"
        >
          <div className="flex h-[var(--name-height)] flex-col justify-end gap-3">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="calc-strategy-name" className="text-base font-bold text-violet-950">策略名称</label>
              <span className="text-xs font-semibold text-violet-800 tabular-nums">{strategyName.length} / 40</span>
            </div>
            <TextField.Root
              ref={nameInputRef}
              id="calc-strategy-name"
              type="text"
              size="3"
              color="violet"
              radius="large"
              className="min-h-12"
              value={strategyName}
              maxLength={40}
              autoFocus={!strategyId}
              onChange={(event) => {
                setStrategyName(event.target.value)
                if (saveError) setSaveError('')
              }}
              placeholder="例如：工作日 20 题"
            />
          </div>
          <nav aria-label="跳转到策略设置" className="grid grid-cols-3 gap-2 pt-3">
            {SECTIONS.map((section, index) => (
              <Button key={section.id} asChild color="violet" size="2" variant="soft"
                className="min-h-11 min-w-0">
                <a href={`#${section.id}`}>
                  <span className="font-fredoka font-black" aria-hidden>{index + 1}</span>
                  {section.title}
                </a>
              </Button>
            ))}
          </nav>
        </StickerCard>

        <StickerCard as="section" id={SECTIONS[0].id} className="scroll-mt-24">
          <SectionHeading section={SECTIONS[0]} detail={`已选 ${configuredSources.length} 种`} />
          <h3 className="text-text-primary mb-2 text-base font-bold">单运算</h3>
          <BlockPicker
            selected={settings.selectedBlocks.map((b) => b.id)}
            onToggle={toggleBlock}
            onToggleGroup={toggleGroup}
          />

          <div className="border-kid-line mt-5 border-t pt-4">
            <h3 className="text-text-primary mb-2 text-base font-bold">混合运算</h3>
            <MixedOpList
              mixedOps={settings.mixedOps}
              onChange={(next) => update({ mixedOps: next })}
            />
          </div>
        </StickerCard>

        <StickerCard as="section" id={SECTIONS[1].id} className="scroll-mt-24">
          <SectionHeading section={SECTIONS[1]} detail={`共 ${totalQuestions} 题`} />
          <CalcConfigBar
            count={settings.lastCount}
            onChange={(count) => update({ lastCount: count })}
          />
          <h3 className="mt-5 mb-2 text-base font-bold">分配方式</h3>
          <div role="group" aria-label="分配方式" className="grid grid-cols-2 gap-2">
            {(['auto', 'manual'] as const).map((mode) => (
              <Button
                key={mode}
                type="button"
                onClick={() => update({ countMode: mode })}
                aria-pressed={settings.countMode === mode}
                variant={settings.countMode === mode ? 'solid' : 'soft'}
                size="3"
                radius="large"
                color="violet"
                className="min-h-11 min-w-0"
              >
                {mode === 'auto' ? '自适应分配' : '按占比分配'}
              </Button>
            ))}
          </div>
          <p className="text-text-secondary mt-2 text-sm leading-relaxed">
            {manual
              ? '可直接输入权重，再点「一键等比换算」转为合计 100% 的占比。每个有效题型至少 1 题。'
              : '根据已选题型的练习进度和掌握情况自动分配题量，薄弱题型会多练几题。'}
          </p>
          <div className="border-kid-line mt-4 border-t">
            <ToggleRow
              label="限时答题"
              description="开启后可以分别设置每种题型的目标时间。关闭后沿用系统目标，宽松模式不显示倒计时。"
              value={settings.timedAnswerEnabled}
              onChange={(v) => update({ timedAnswerEnabled: v })}
            />
          </div>

          {(settings.timedAnswerEnabled || manual) && (
            <div ref={allocationRef} className="scroll-mt-24 space-y-3 pt-1">
              <h3 className="text-base font-bold">
                {manual
                  ? settings.timedAnswerEnabled ? '每个题型的占比和目标时间' : '每个题型的占比'
                  : '每个题型的目标时间'}
              </h3>
              {manual && (
                <StickerCard
                  aria-live="polite"
                  tone={balanced ? 'success' : 'warning'}
                  radius="md"
                  size="sm"
                  elevation="sm"
                  className="sticky top-[calc(5.5rem+var(--app-top-inset,0px))] z-20 flex flex-wrap items-center justify-between gap-2"
                >
                  <div className={`flex flex-wrap items-center gap-2 text-sm font-bold ${balanced ? 'text-green-900' : 'text-amber-950'}`}>
                    占比合计
                    <strong className="font-fredoka text-xl font-black tabular-nums">{configuredPercentageTotal}%</strong>
                    <Badge color={balanced ? 'green' : 'amber'} radius="full" highContrast>
                      {balanced
                        ? '已完成 ✓'
                        : configuredPercentageTotal < 100
                          ? `还差 ${100 - configuredPercentageTotal}%`
                          : `超出 ${configuredPercentageTotal - 100}%`}
                    </Badge>
                  </div>
                  {configuredSources.length > 100 && (
                    <span className="text-sm text-amber-950">每种题型至少占 1%，请减少到 100 种以内。</span>
                  )}
                  {canNormalize && (
                    <Button
                      type="button"
                      size="2"
                      color="amber"
                      disabled={saveStatus !== 'idle'}
                      onClick={normalizePercentages}
                      className="min-h-11 grow sm:grow-0"
                    >
                      一键等比换算
                    </Button>
                  )}
                </StickerCard>
              )}
              {configuredSources.length === 0 && (
                <Button asChild color="violet" variant="soft">
                  <a href="#types">先选择练习题型</a>
                </Button>
              )}
              {settings.selectedBlocks.map((block) => {
                const meta = blockById(block.id)
                const group = BLOCK_GROUPS.find((item) => item.group === meta?.group)
                return (
                  <PerTypeConfigCard
                    key={block.id}
                    label={meta && group ? `${group.label} · ${meta.label}` : block.id}
                    targetId={block.id}
                    count={block.count}
                    plannedCount={plannedCounts.get(block.id)}
                    seconds={block.seconds}
                    showCount={manual}
                    showSeconds={settings.timedAnswerEnabled}
                    showDelete={manual}
                    onCount={(count) => patchBlock(block.id, { count })}
                    onSeconds={(seconds) => patchBlock(block.id, { seconds })}
                    onDelete={() => removeBlock(block.id)}
                  />
                )
              })}
              {enabledMixed.map((operation) => (
                <PerTypeConfigCard
                  key={operation.id}
                  label={operation.label ?? skeletonMeta(operation.skeleton).label}
                  targetId={operation.skeleton}
                  count={operation.count}
                  plannedCount={plannedCounts.get(operation.id)}
                  seconds={operation.seconds}
                  showCount={manual}
                  showSeconds={settings.timedAnswerEnabled}
                  showDelete={manual}
                  onCount={(count) => patchMixed(operation.id, { count })}
                  onSeconds={(seconds) => patchMixed(operation.id, { seconds })}
                  onDelete={() => disableMixed(operation.id)}
                />
              ))}
            </div>
          )}
        </StickerCard>

        <StickerCard as="section" id={SECTIONS[2].id} className="scroll-mt-24">
          <SectionHeading section={SECTIONS[2]} />
          <SessionTimingControls
            compact
            timingMode={settings.timingMode}
            bonusSec={settings.bonusSec}
            onChangeMode={(timingMode) => update({ timingMode })}
            onChangeBonus={(bonusSec) => update({ bonusSec })}
          />
          <p className="text-text-secondary mt-1 text-[13px] leading-relaxed">
            保存后，练习会默认使用这里的计时模式和加成秒数。开始前仍可调整。严格和加时模式下，超时算答错。
          </p>
          <div className="border-kid-line divide-kid-line mt-4 divide-y border-t">
            <ToggleRow
              label="包含逆运算（挖空）"
              description="每轮先从整数加、减、乘和整除的单步题中抽取约 30% 挖空，有符合条件的题就至少出 1 道。挖空题用横式作答，例如 42 ÷ □ = 7。"
              value={settings.includeInverse}
              onChange={(v) => update({ includeInverse: v })}
            />
            <ToggleRow
              label="多位数题用竖式作答"
              description="适用于千以内进退位、万以内加减、两三位数乘一位数的进位题、两位数乘两位数和多位数除以一位数。其他题型沿用数字键盘。"
              value={settings.verticalForBigNumbers}
              onChange={(v) => update({ verticalForBigNumbers: v })}
            />
            <ToggleRow
              label="进位格辅助"
              description="竖式需要进位或退位时自动跳到辅助格，填好后回到下方得数格。辅助格不计分。做题时可临时开关，下一题恢复策略设置。"
              value={settings.carryAssistEnabled ?? true}
              onChange={(v) => update({ carryAssistEnabled: v })}
            />
            <ToggleRow
              label="沉浸模式"
              description="提交后直接进入下一题，不显示对错。错题会在本轮末尾补练。"
              value={settings.immersiveMode}
              onChange={(v) => update({ immersiveMode: v })}
            />
            <ToggleRow
              label="答对即过"
              description="开启后，填对答案或在分数图上选对份数就自动进入下一题。答错时可以继续调整，也可以点确认提交。"
              value={settings.autoSubmitOnMatch}
              onChange={(v) => update({ autoSubmitOnMatch: v })}
            />
            <ToggleRow
              label="允许自动扩展下一题型"
              description="自适应分配时，达到覆盖、正确率和速度要求后，可用约 20% 的题量练习下一难度。关闭后只练已选题型。"
              value={settings.adaptiveExpansionEnabled}
              onChange={(v) => update({ adaptiveExpansionEnabled: v })}
            />
            <ToggleRow
              label="开启答题音效"
              description="答题、获得金币、挑战和升档时播放提示音。"
              value={settings.soundEnabled}
              onChange={(v) => update({ soundEnabled: v })}
            />
          </div>
        </StickerCard>
      </main>

      <footer className="border-kid-line sticky bottom-0 z-30 border-t-2 bg-white pb-[env(safe-area-inset-bottom)]">
        <div className="mx-auto max-w-[860px] space-y-2 px-4 py-3">
          {saveError && (
            <p role="alert" className="text-center text-sm font-bold text-red-700">{saveError}</p>
          )}
          <div className="flex items-center gap-3">
            <span className="mr-auto hidden text-sm font-bold text-slate-700 tabular-nums sm:inline">
              已选 {configuredSources.length} 种题型 · 共 {totalQuestions} 题
            </span>
            <Button asChild size="3" variant="soft" radius="large" color="gray" className="min-h-12 flex-1 sm:flex-none">
              <Link href="/setting/calc">取消</Link>
            </Button>
            <Button
              type="button"
              onClick={handleSave}
              loading={saveStatus === 'saving'}
              disabled={saveStatus !== 'idle'}
              aria-busy={saveStatus === 'saving'}
              color={saveStatus === 'saved' ? 'green' : 'violet'}
              size="3"
              radius="large"
              className="min-h-12 flex-[2] sm:min-w-44 sm:flex-none"
            >
              <Check size={18} aria-hidden />
              {saveStatus === 'saved' ? '已保存' : strategyId ? '保存修改' : '创建策略'}
            </Button>
          </div>
        </div>
      </footer>

      {tierSheetOpen && (
        <TierTargetsSheet items={allTierItems} onClose={() => setTierSheetOpen(false)} />
      )}
    </PageShell>
  )

  // 仅本页让 PageShell 的标题栏随文档滚动。
  return <div className="[&>div>header]:static">{editor}</div>
}
