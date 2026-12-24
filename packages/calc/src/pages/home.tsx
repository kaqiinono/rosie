'use client'

import Image from 'next/image'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useState, type ReactNode } from 'react'
import { useAuth, type CalcTimingMode, type MixedOp } from '@rosie/core'
import {
  ArrowIcon,
  ChevronDown,
  LearningIcon,
  LoadingOverlay,
  PageAccountRow,
  SelectControl,
  Star,
  StickerCard,
  Target,
  Timer,
} from '@rosie/ui'
import { Badge, Button, Spinner } from '@rosie/ui/themes'
import { useCalcSettings, useCalcStrategies } from '../hooks/useCalcSettings'
import { useCalcPracticeStats } from '../hooks/useCalcPracticeStats'
import { useCalcWallet } from '@rosie/rewards'
import { useCalcMistakes } from '../hooks/useCalcMistakes'
import SessionSummary from '../components/SessionSummary'
import TierTargetsSheet, { type TierTargetItem } from '../components/TierTargetsSheet'
import { playSfx } from '../components/audio'
import { BLOCK_GROUPS, blockById } from '../utils/calc-blocks'
import { skeletonMeta, isMixedOpValid } from '../utils/calc-mixed'
import { buildSessionSummaryProps } from '../utils/calc-session-summary'
import {
  calcPlannedQuestionCount,
  calcPreviewQuestionCount,
} from '../utils/calc-planned-question-count'
import CalcStartPanel from '../components/CalcStartPanel'
import { useCalcProblemState } from '../hooks/useCalcProblemState'
import { calculateAllCoverage } from '../utils/calc-coverage'
import { calculateAllStructureCoverage } from '../utils/calc-structure-coverage'
import { calculateRuleCoverage } from '../utils/calc-rule-coverage'
import {
  evaluateBlockProgression,
  blockTierFromProgression,
  type BlockTier,
} from '../utils/calc-progression'

const GROUP_LABEL = Object.fromEntries(BLOCK_GROUPS.map((g) => [g.group, g.label])) as Record<
  string,
  string
>

const TIER_CHIP = {
  auto: { label: '自动化', color: 'violet' },
  fluent: { label: '熟练', color: 'cyan' },
  stable: { label: '稳固', color: 'green' },
  entry: { label: '起步', color: 'gray' },
} as const

function CalcHomeShell({ children }: { children: ReactNode }) {
  return (
    <main className="bg-kid-paper text-text-primary min-h-screen px-3.5 pt-4 pb-10 font-sans [color-scheme:light] sm:px-6 sm:pt-6">
      <div className="mx-auto flex max-w-[740px] flex-col gap-4 sm:gap-5 min-[900px]:max-w-[1000px]">
        <PageAccountRow
          accountMenuIcon={<Image src="/icons/favicon-48.png" alt="" width={25} height={25} unoptimized />}
        >
          <Button asChild color="amber" variant="soft" radius="full" size="3">
            <Link href="/">
              <ArrowIcon className="rotate-180" size={17} />
              返回首页
            </Link>
          </Button>
        </PageAccountRow>
        {children}
      </div>
    </main>
  )
}

function compactMixedLabel(operation: MixedOp, name: string, label: string): string {
  const labels = operation.blockIds.flatMap(id => {
    const block = blockById(id)
    return block ? [block.label] : []
  })
  if (label !== `${name} · ${labels.join('+')}`) return label

  const uniqueLabels = [...new Set(labels)]
  if (operation.skeleton === 'as') {
    const ranges = uniqueLabels.flatMap(item => {
      const carry = /^(\d+) 以内进位$/.exec(item)
      return carry ? [carry[1]] : []
    })
    if (ranges.length && ranges.length * 2 === uniqueLabels.length &&
        ranges.every(range => uniqueLabels.includes(`${range} 以内退位`))) {
      return `${name} · ${ranges.join('/')} 以内进退位`
    }
  }

  const shortLabel = `${name} · ${uniqueLabels.join('+')}`
  return shortLabel.length <= 28 ? shortLabel : `${name} · ${labels.length} 种题型`
}

export default function CalcHomePage({ companion }: { companion?: ReactNode }) {
  const { user } = useAuth()
  const router = useRouter()
  const { settings: defaultSettings, isLoading: settingsLoading } = useCalcSettings(user)
  const { strategies, isLoading: strategiesLoading } = useCalcStrategies(user)
  const {
    totalProblems,
    practiceDays,
    weekProblems,
    monthProblems,
    yearProblems,
    todayProblems,
    todayCorrect,
    isLoading: practiceStatsLoading,
  } = useCalcPracticeStats(user)
  const { unresolved: unresolvedMistakes } = useCalcMistakes(user)
  const { states: problemStates } = useCalcProblemState(user)

  const [recentOpen, setRecentOpen] = useState(false)
  const [sessionsRequested, setSessionsRequested] = useState(false)
  const [selectedRecentIdx, setSelectedRecentIdx] = useState<number | null>(null)
  const [tierSheetOpen, setTierSheetOpen] = useState(false)
  const [sessionCount, setSessionCount] = useState<number | null>(null)
  const [sessionTimingMode, setSessionTimingMode] = useState<CalcTimingMode | null>(null)
  const [sessionBonusSec, setSessionBonusSec] = useState<number | null>(null)
  const [selectedStrategyId, setSelectedStrategyId] = useState<string | null>(null)
  const wallet = useCalcWallet(user, { loadSessions: sessionsRequested })

  const defaultStrategy = strategies.find((strategy) => strategy.isActive) ?? null
  const selectedStrategy =
    strategies.find((strategy) => strategy.id === selectedStrategyId) ?? defaultStrategy
  const settings = selectedStrategy?.settings ?? defaultSettings

  const recentSessions = wallet.sessionsReady ? wallet.sessions.slice(0, 5) : []
  let selectedSummary: ReturnType<typeof buildSessionSummaryProps> | null = null
  if (selectedRecentIdx != null && recentSessions[selectedRecentIdx]) {
    const mixedLabels = new Map<string, string>()
    for (const op of settings.mixedOps) {
      mixedLabels.set(op.id, op.label ?? skeletonMeta(op.skeleton).label)
    }
    selectedSummary = buildSessionSummaryProps(
      recentSessions[selectedRecentIdx],
      recentSessions[selectedRecentIdx + 1] ?? null,
      { mixedLabels },
    )
  }

  const handleToggleRecent = () => {
    setRecentOpen((o) => !o)
    setSessionsRequested(true) // sticky for page lifetime
  }

  const blockCount = settings.selectedBlocks.length
  const enabledMixed = settings.mixedOps.filter((m) => m.enabled && isMixedOpValid(m))
  const mixedCount = enabledMixed.length
  const tierItems: (TierTargetItem & { key: string; shortLabel?: string })[] = [
    ...settings.selectedBlocks.map(({ id }) => {
      const block = blockById(id)
      const label = block?.label ?? id
      const group = block && GROUP_LABEL[block.group]
      return {
        key: `block:${id}`,
        label: group && !label.includes(group) ? `${group}·${label}` : label,
        targetId: id,
        kind: 'block' as const,
      }
    }),
    ...enabledMixed.map(operation => {
      const name = skeletonMeta(operation.skeleton).label
      const label = operation.label ?? name
      return {
        key: `mixed:${operation.id}`,
        label,
        shortLabel: compactMixedLabel(operation, name, label),
        targetId: operation.skeleton,
        kind: 'mixed' as const,
      }
    }),
  ]
  const totalQuestions = calcPlannedQuestionCount(settings)
  const currentSessionCount = sessionCount ?? totalQuestions
  const expandedSessionCount = calcPreviewQuestionCount(settings, currentSessionCount)
  const currentTimingMode = sessionTimingMode ?? settings.timingMode
  const currentBonusSec = sessionBonusSec ?? settings.bonusSec

  const todayTarget = totalQuestions

  const todayProgressPct =
    todayTarget > 0 ? Math.min(100, Math.round((todayProblems / todayTarget) * 100)) : 0
  const coverageSummary = calculateAllCoverage(problemStates)
  const coverageTotal = coverageSummary.reduce((sum, item) => sum + item.total, 0)
  const coverageDone = coverageSummary.reduce((sum, item) => sum + item.covered, 0)
  const coveragePct = coverageTotal > 0 ? Math.round((coverageDone / coverageTotal) * 100) : 0
  const structureSummary = calculateAllStructureCoverage(problemStates, settings.mixedOps)
  const structureTotal = structureSummary.reduce((sum, item) => sum + item.total, 0)
  const structureDone = structureSummary.reduce((sum, item) => sum + item.covered, 0)
  const ruleSummary = calculateRuleCoverage(problemStates)
  const ruleTotal = ruleSummary.reduce((sum, item) => sum + item.target, 0)
  const ruleDone = ruleSummary.reduce((sum, item) => sum + item.covered, 0)
  const tierCounts: Record<BlockTier, number> = { entry: 0, stable: 0, fluent: 0, auto: 0 }
  for (const sel of settings.selectedBlocks) {
    tierCounts[blockTierFromProgression(evaluateBlockProgression(sel.id, problemStates))]++
  }

  const handleStart = () => {
    playSfx('coin', settings.soundEnabled)
    const query = new URLSearchParams({
      mode: 'daily',
      start: '1',
      count: String(currentSessionCount),
      timing: currentTimingMode,
      bonus: String(currentBonusSec),
    })
    if (selectedStrategy) query.set('strategy', selectedStrategy.id)
    router.push(`/calc/session?${query.toString()}`)
  }

  if (settingsLoading || strategiesLoading || practiceStatsLoading) {
    return (
      <CalcHomeShell>
        <div className="relative flex min-h-64 flex-col">
          <LoadingOverlay visible placement="content" />
        </div>
      </CalcHomeShell>
    )
  }

  const todayAccuracy = todayProblems > 0 ? Math.round((todayCorrect / todayProblems) * 100) : 0
  const stats = [
    { label: '本周', value: weekProblems },
    { label: '本月', value: monthProblems },
    { label: '今年', value: yearProblems },
    { label: '累计', value: totalProblems },
  ]
  const tools = [
    {
      href: '/calc/mistakes',
      title: '错题本',
      hint: unresolvedMistakes.length ? `${unresolvedMistakes.length} 题待掌握` : '暂无错题',
      art: '/math-adventure/notes.webp',
      tone: 'peach',
    },
    {
      href: '/vouchers',
      title: '我的奖券',
      hint: '去兑换',
      art: '/home-stickers/ticket.webp',
      tone: 'warning',
    },
    {
      href: '/calc/faq',
      title: '口算说明',
      hint: '选题、计时与掌握规则',
      art: '/english-adventure/reading.webp',
      tone: 'mint',
    },
  ] as const

  const strategyPicker = (
    <section aria-label="本次口算策略" className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-x-2">
          <h2 className="flex items-center gap-2 text-lg font-black text-violet-950">
            <Image src="/home-stickers/calculator.webp" alt="" width={36} height={36} unoptimized />
            本次练习
          </h2>
          {strategies.length > 1 && <span className="text-xs text-slate-600">切换仅本次有效</span>}
        </div>
        {tierItems.length > 0 && (
          <Button
            type="button"
            color="violet"
            variant="soft"
            radius="full"
            size="2"
            className="min-h-11 shrink-0"
            onClick={() => setTierSheetOpen(true)}
          >
            <Target aria-hidden size={16} />
            档位标准
          </Button>
        )}
      </div>
      {strategies.length > 0 ? (
        <SelectControl
          value={selectedStrategy?.id ?? ''}
          options={strategies.map((strategy) => ({
            value: strategy.id,
            label: `${strategy.name}${strategy.isActive ? '（默认）' : ''}`,
          }))}
          onValueChange={(value) => {
            setSelectedStrategyId(value)
            setSessionCount(null)
            setSessionTimingMode(null)
            setSessionBonusSec(null)
          }}
          ariaLabel="选择本次口算策略"
          className="w-full"
        />
      ) : (
        <div className="font-bold text-violet-950">内置默认策略</div>
      )}
      {tierItems.length > 0 && (
        <details className="group">
          <summary className="flex min-h-11 cursor-pointer list-none flex-wrap items-center justify-between gap-x-2 gap-y-1 text-[13px] font-semibold text-slate-600 [&::-webkit-details-marker]:hidden">
            <span>
              {blockCount > 0 && `${blockCount} 种单运算`}
              {blockCount > 0 && mixedCount > 0 && ' · '}
              {mixedCount > 0 && `${mixedCount} 种混合运算`}
            </span>
            <span className="flex items-center gap-1 font-bold text-violet-700">
              题型明细
              <ChevronDown size={16} aria-hidden className="group-open:rotate-180" />
            </span>
          </summary>
          <ul aria-label="当前策略题型" className="flex flex-wrap gap-1.5 pt-2">
            {tierItems.map(({ key, label, shortLabel }) => (
              <li key={key} title={label} className="max-w-full">
                <Badge color="violet" variant="soft" radius="full" className="max-w-full whitespace-normal">
                  {shortLabel ?? label}
                </Badge>
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  )

  return (
    <>
      <CalcHomeShell>
        <StickerCard
          as="header"
          tone="violet"
          size="none"
          elevation="lg"
          className="relative isolate flex min-h-32 items-center overflow-hidden px-4 py-4 sm:min-h-44 sm:px-8"
        >
          <div aria-hidden className="pointer-events-none absolute inset-0 -z-10">
            <span className="absolute -right-6 -bottom-20 size-48 rounded-full bg-violet-100 sm:right-0 sm:-bottom-44 sm:size-96" />
            <span className="absolute right-[29%] bottom-[10%] size-16 rounded-full bg-violet-200 sm:right-[21%] sm:-bottom-10 sm:size-36" />
            <span className="absolute top-2 right-[34%] hidden -rotate-12 text-5xl font-black text-violet-300 sm:block">+</span>
            <span className="absolute right-[4%] bottom-3 hidden rotate-12 text-4xl font-black text-violet-400 sm:block">×</span>
          </div>
          <div className="w-[61%] max-w-[500px]">
            <h1 className="flex items-center gap-1 text-[clamp(22px,6.2vw,40px)] leading-tight font-black tracking-tight text-violet-950 sm:gap-2">
              闪电速算王
              <Image src="/home-stickers/lightning.webp" width={52} height={52} alt="" unoptimized className="size-[1.25em]" />
            </h1>
            <div className="mt-2 flex flex-wrap items-baseline gap-x-2 text-sm font-bold text-violet-950 sm:mt-3 sm:text-base">
              今日目标
              <span className="tabular-nums">
                <strong className="font-fredoka text-xl font-black text-violet-700 sm:text-2xl">{todayProblems}</strong>
                {' '}/ {todayTarget} 题
              </span>
              {todayProblems >= todayTarget && (
                <Badge color="green" radius="full" highContrast>已达标</Badge>
              )}
            </div>
            <div role="progressbar" aria-label="今日口算目标完成率" aria-valuenow={todayProgressPct}
              className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-violet-200 sm:h-3">
              <div className="h-full rounded-full bg-violet-600 transition-[width] duration-500 motion-reduce:transition-none"
                style={{ width: `${todayProgressPct}%` }} />
            </div>
            {todayProblems > 0 && (
              <p className="mt-1.5 text-xs font-bold text-violet-800 sm:text-sm">今日正确率 {todayAccuracy}%</p>
            )}
          </div>
          <Image
            src="/home-stickers/rosie-star.webp"
            alt=""
            width={504}
            height={420}
            priority
            unoptimized
            className="pointer-events-none absolute right-1 bottom-1 h-[94%] w-[39%] object-contain object-right-bottom sm:right-[7%] sm:w-[30%]"
          />
        </StickerCard>

        {companion}
        <div className="grid items-start gap-4 sm:gap-5 min-[900px]:grid-cols-[1.28fr_1fr]">
          <div className="min-w-0">
            <CalcStartPanel
              homeHeader={strategyPicker}
              totalQuestions={totalQuestions}
              currentSessionCount={currentSessionCount}
              expandedSessionCount={expandedSessionCount}
              currentTimingMode={currentTimingMode}
              currentBonusSec={currentBonusSec}
              setSessionCount={setSessionCount}
              setSessionTimingMode={setSessionTimingMode}
              setSessionBonusSec={setSessionBonusSec}
              handleStart={handleStart}
            />
          </div>

          <section aria-label="口算进度和练习统计" className="grid min-w-0 gap-4 sm:gap-5">
            <StickerCard asChild interactive tone="sky">
              <Link href="/calc/report" className="block text-sky-950 no-underline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-sky-700">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="flex items-center gap-2 text-base font-black sm:text-lg">
                    <Image src="/math-adventure/trophy.webp" width={36} height={36} alt="" unoptimized />
                    我的口算进度
                  </h2>
                  <span className="flex items-center gap-1 text-sm font-bold text-sky-800">
                    查看报告 <ArrowIcon size={16} />
                  </span>
                </div>
                <div className="mt-3 flex flex-wrap items-baseline justify-between gap-x-2">
                  <span className="text-sm font-bold tabular-nums">核心算式已覆盖 {coverageDone}/{coverageTotal}</span>
                  <strong className="font-fredoka text-2xl font-black text-sky-700 tabular-nums">{coveragePct}%</strong>
                </div>
                <div role="progressbar" aria-label="核心算式覆盖率" aria-valuenow={coveragePct}
                  className="mt-1 h-2.5 overflow-hidden rounded-full bg-sky-200">
                  <div className="h-full rounded-full bg-sky-600" style={{ width: `${coveragePct}%` }} />
                </div>
                {(structureTotal > 0 || ruleTotal > 0) && (
                  <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[13px] font-semibold text-sky-900 tabular-nums">
                    {structureTotal > 0 && <span>结构覆盖 {structureDone}/{structureTotal}</span>}
                    {ruleTotal > 0 && <span>规则覆盖 {ruleDone}/{ruleTotal}</span>}
                  </div>
                )}
                {blockCount > 0 && (
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {(['auto', 'fluent', 'stable', 'entry'] as const).map((tier) =>
                      tierCounts[tier] > 0 ? (
                        <Badge key={tier} radius="full" color={TIER_CHIP[tier].color} highContrast>
                          {TIER_CHIP[tier].label} ×{tierCounts[tier]}
                        </Badge>
                      ) : null,
                    )}
                  </div>
                )}
              </Link>
            </StickerCard>

            <StickerCard as="section" aria-label="练习统计">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="flex items-center gap-2 text-base font-black sm:text-lg">
                  <LearningIcon name="plan" size={30} />
                  练习统计
                </h2>
                <Badge color="violet" radius="full" size="2">已练习 {practiceDays} 天</Badge>
              </div>
              <dl className="mt-3 grid grid-cols-2 gap-2 sm:max-[900px]:grid-cols-4">
                {stats.map(({ label, value }) => (
                  <StickerCard key={label} tone="paper" variant="soft" radius="md" size="none"
                    className="flex flex-wrap items-baseline justify-between gap-x-1 px-3 py-2.5">
                    <dt className="text-sm font-bold text-slate-600">{label}</dt>
                    <dd className="text-xs font-bold text-slate-600">
                      <strong className="font-fredoka text-xl font-black text-violet-950 tabular-nums">{value}</strong> 题
                    </dd>
                  </StickerCard>
                ))}
              </dl>
            </StickerCard>
          </section>
        </div>

        <nav aria-label="口算工具" className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4">
          {tools.map(({ href, title, hint, art, tone }) => (
            <StickerCard key={href} asChild interactive tone={tone} size="sm">
              <Link
                href={href}
                className={`flex min-w-0 items-center gap-2 no-underline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-violet-700 sm:gap-3 ${href === '/calc/faq' ? 'col-span-2 sm:col-span-1' : ''}`}
              >
                <Image src={art} width={60} height={60} unoptimized alt="" className="size-10 shrink-0 sm:size-12 lg:size-14" />
                <div className="min-w-0">
                  <div className="text-text-primary text-[15px] font-black sm:text-base">{title}</div>
                  <div className="mt-0.5 text-xs font-semibold text-slate-600 sm:text-[13px]">{hint}</div>
                </div>
                <ArrowIcon size={17} className="text-text-secondary ml-auto hidden shrink-0 lg:block" />
              </Link>
            </StickerCard>
          ))}
        </nav>

        <StickerCard as="section" size="sm">
          <Button
            type="button"
            onClick={handleToggleRecent}
            aria-expanded={recentOpen}
            variant="ghost"
            color="violet"
            size="3"
            className="m-0 min-h-11 w-full"
          >
            <Timer size={21} aria-hidden />
            最近练习
            <ChevronDown size={20} aria-hidden className={`ml-auto ${recentOpen ? 'rotate-180' : ''}`} />
          </Button>
          {recentOpen && (
            <div className="border-kid-line mt-2 space-y-2 border-t pt-3">
              {sessionsRequested && !wallet.sessionsReady && !wallet.sessionsFailed && (
                <div role="status" className="flex items-center gap-2 px-2 py-2 text-sm text-slate-600">
                  <Spinner /> 加载中…
                </div>
              )}
              {wallet.sessionsFailed && (
                <div role="alert" className="px-2 py-2 text-sm text-red-700">加载失败，刷新页面后重试</div>
              )}
              {wallet.sessionsReady && wallet.sessions.length === 0 && (
                <div className="px-2 py-2 text-sm text-slate-600">暂无练习记录</div>
              )}
              {wallet.sessionsReady && recentSessions.map((session, index) => (
                <Button
                  key={session.id}
                  type="button"
                  onClick={() => setSelectedRecentIdx(index)}
                  variant="soft"
                  color="violet"
                  radius="large"
                  size="3"
                  className="min-h-12 w-full"
                >
                  <span className="flex w-full flex-wrap items-center gap-x-3 gap-y-1 text-sm tabular-nums">
                    <span>{session.date.slice(5).replace('-', '/')}</span>
                    <span>{session.count} 题 · 答对 {session.correctCount + session.retryCount} 题</span>
                    <Badge className="ml-auto" color="amber" radius="full" highContrast>
                      <Star aria-hidden size={14} fill="#facc15" /> +{session.coinsEarned}
                    </Badge>
                  </span>
                </Button>
              ))}
            </div>
          )}
        </StickerCard>
      </CalcHomeShell>

      {tierSheetOpen && (
        <TierTargetsSheet items={tierItems} onClose={() => setTierSheetOpen(false)} />
      )}

      {selectedSummary && (
        <SessionSummary
          {...selectedSummary}
          levelUpTo={null}
          levelDownTo={null}
          reviewMilestone={null}
          nextSessionAssault={false}
          onClose={() => setSelectedRecentIdx(null)}
          onAgain={() => {
            setSelectedRecentIdx(null)
            playSfx('coin', settings.soundEnabled)
            router.push('/calc/session?mode=daily')
          }}
        />
      )}
    </>
  )
}
