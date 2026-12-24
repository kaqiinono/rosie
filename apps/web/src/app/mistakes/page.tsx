'use client'

import { useMemo, useState } from 'react'
import { useSpiritPets } from '@/hooks/useSpiritPets'
import { PixiuPanel } from '@/components/spirit-pets/PixiuPanel'
import Image from 'next/image'
import Link from 'next/link'
import { businessDate, shiftCalendarDay, useTodayStr } from '@rosie/core'
import {
  ArrowIcon,
  BookOpen,
  Check,
  LearningIcon,
  LoadingOverlay,
  PageShell,
  Pencil,
  StickerCard,
} from '@rosie/ui'
import { Badge, Button, Progress, SegmentedControl } from '@rosie/ui/themes'
import { homeIllustrations as art } from '@/components/home/homeIllustrations'
import {
  filterMistakes,
  MODULE_LABEL,
  useUnifiedMistakes,
  type MistakeModule,
  type MistakeModuleFilter,
  type MistakeStatusFilter,
  type UnifiedMistakeItem,
} from '@/hooks/useUnifiedMistakes'

const STATUS_TABS: { key: MistakeStatusFilter; label: string }[] = [
  { key: 'unresolved', label: '未改正' },
  { key: 'resolved', label: '已改正' },
  { key: 'all', label: '全部' },
]

const MODULES: MistakeModule[] = ['math', 'calc', 'english', 'chinese']

const MODULE_STYLE = {
  math: { tone: 'sky', color: 'indigo', ink: 'text-indigo-950', accent: 'text-indigo-800' },
  calc: { tone: 'violet', color: 'violet', ink: 'text-violet-950', accent: 'text-violet-800' },
  english: { tone: 'mint', color: 'jade', ink: 'text-emerald-950', accent: 'text-emerald-800' },
  chinese: { tone: 'peach', color: 'orange', ink: 'text-orange-950', accent: 'text-orange-800' },
} as const

function formatWhen(iso: string, today: string): string {
  const day = businessDate(iso)
  if (!day) return ''
  if (day === today) return '今天'
  if (day === shiftCalendarDay(today, -1)) return '昨天'
  return `${Number(day.slice(5, 7))}/${Number(day.slice(8))}`
}

export default function UnifiedMistakesPage() {
  const { state } = useSpiritPets()
  const { items, isLoading, counts } = useUnifiedMistakes(state?.mistakes)
  const today = useTodayStr()
  const [statusFilter, setStatusFilter] = useState<MistakeStatusFilter>('unresolved')
  const [moduleFilter, setModuleFilter] = useState<MistakeModuleFilter>('all')

  const filtered = useMemo(
    () => filterMistakes(items, statusFilter, moduleFilter),
    [items, statusFilter, moduleFilter],
  )

  return (
    <PageShell title="错题本" icon={<LearningIcon name="focus" size={26} />} showAccount fillContent>
      {isLoading ? (
        <LoadingOverlay visible placement="content" />
      ) : (
        <div className="space-y-6 pb-8">
          <StickerCard
            as="section"
            tone="warning"
            className="grid grid-cols-[auto_1fr] items-center gap-x-4 gap-y-3 md:grid-cols-[auto_1fr_32%]"
          >
            <Image
              src={art.mistakes}
              alt=""
              width={104}
              height={104}
              unoptimized
              className="size-18 object-contain sm:size-24"
            />
            <div>
              <h2 className="text-xl leading-tight font-black text-amber-950 sm:text-2xl">
                {counts.unresolved > 0 ? (
                  <>
                    还有 <span className="text-3xl text-orange-700 sm:text-4xl">{counts.unresolved}</span> 题待练
                  </>
                ) : counts.total > 0 ? '错题都改正啦！' : '我的错题本'}
              </h2>
              <p className="mt-1.5 text-sm leading-relaxed font-medium text-amber-900">
                {counts.unresolved > 0
                  ? '点开一道题，答对后会自动移到「已改正」。'
                  : counts.total > 0
                    ? '每一道题都练对了，真棒！'
                    : '数学、口算、英语和语文的错题都会收在这里。'}
              </p>
            </div>
            {counts.total > 0 && (
              <div className="col-span-full space-y-2 md:col-span-1">
                <div className="flex items-center justify-between text-sm font-bold text-amber-950">
                  <span className="flex items-center gap-1.5 text-green-800">
                    <Check aria-hidden size={18} strokeWidth={3} />
                    已改正
                  </span>
                  <span className="tabular-nums">{counts.resolved} / {counts.total} 题</span>
                </div>
                <Progress
                  aria-label="错题改正进度"
                  aria-valuetext={`共 ${counts.total} 题，已改正 ${counts.resolved} 题`}
                  value={counts.resolved}
                  max={counts.total}
                  color="grass"
                  size="3"
                  radius="full"
                />
              </div>
            )}
          </StickerCard>

          {state && <StickerCard tone="mint"><PixiuPanel state={state} /></StickerCard>}

          <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <div role="group" aria-label="按改正状态筛选" className="flex flex-wrap gap-2">
              {STATUS_TABS.map(({ key, label }) => {
                const active = key === statusFilter
                return (
                  <Button
                    key={key}
                    type="button"
                    aria-pressed={active}
                    color={active ? 'amber' : 'gray'}
                    variant={active ? 'solid' : 'surface'}
                    radius="full"
                    className="min-h-11 grow md:grow-0"
                    onClick={() => setStatusFilter(key)}
                  >
                    {label}
                    <span className="tabular-nums">{key === 'all' ? counts.total : counts[key]}</span>
                  </Button>
                )
              })}
            </div>

            <SegmentedControl.Root
              aria-label="按学科筛选"
              value={moduleFilter}
              onValueChange={(value) => setModuleFilter(value as MistakeModuleFilter)}
              size="2"
              radius="full"
            >
              <SegmentedControl.Item value="all">全部</SegmentedControl.Item>
              {MODULES.map((module) => (
                <SegmentedControl.Item key={module} value={module}>
                  {MODULE_LABEL[module]}
                </SegmentedControl.Item>
              ))}
            </SegmentedControl.Root>
          </div>

          {filtered.length === 0 ? (
            <MistakesEmpty
              status={statusFilter}
              module={moduleFilter}
              onShowAllModules={() => setModuleFilter('all')}
              onShowUnresolved={() => setStatusFilter('unresolved')}
            />
          ) : (
            <div className="space-y-8">
              {MODULES.map((module) => {
                const rows = filtered.filter((item) => item.module === module)
                return rows.length > 0 && (
                  <MistakeSection
                    key={module}
                    module={module}
                    today={today}
                    items={rows}
                    showPractice={module === 'calc' && statusFilter === 'unresolved'}
                  />
                )
              })}
            </div>
          )}
        </div>
      )}
    </PageShell>
  )
}

function MistakeSection({
  module,
  today,
  items,
  showPractice,
}: {
  module: MistakeModule
  today: string
  items: UnifiedMistakeItem[]
  showPractice: boolean
}) {
  const theme = MODULE_STYLE[module]
  return (
    <section aria-labelledby={`mistakes-${module}`}>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <Image src={art[module]} alt="" width={44} height={44} unoptimized className="size-11 object-contain" />
        <h2 id={`mistakes-${module}`} className={`text-xl font-black ${theme.ink}`}>
          {MODULE_LABEL[module]}
        </h2>
        <Badge color={theme.color} radius="full" size="2">{items.length} 题</Badge>
        {showPractice && (
          <Button asChild color="violet" variant="soft" radius="full" className="ml-auto min-h-11">
            <Link href="/calc/session?mode=mistakes&count=3&time=0">
              <LearningIcon name="calculator" />
              口算专项练
            </Link>
          </Button>
        )}
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        {items.map((item) => (
          <MistakeCard key={item.id} item={item} today={today} />
        ))}
      </div>
    </section>
  )
}

function MistakeCard({ item, today }: { item: UnifiedMistakeItem; today: string }) {
  const theme = MODULE_STYLE[item.module]
  const resolved = item.status === 'resolved'
  const interactive = !resolved || !!item.retest
  const when = formatWhen(resolved ? item.resolvedAt ?? '' : item.lastWrongAt, today)
  const content = (
    <>
      <div className="flex-1 px-4 py-3.5 sm:px-5">
        <h3
          className={`font-black wrap-anywhere ${theme.ink} ${item.module === 'math' ? 'text-lg' : 'text-2xl'}`}
        >
          {item.title}
        </h3>
        <p className={`mt-1.5 flex items-start gap-1.5 text-sm leading-relaxed wrap-anywhere ${theme.accent}`}>
          <BookOpen aria-hidden size={16} className="mt-1 shrink-0" />
          {item.subtitle}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2.5 bg-white px-4 py-3 sm:px-5">
        {item.mastery && <Badge color="teal">{item.mastery}</Badge>}
        {resolved ? (
          <Badge radius="full" color="green" size="2">
            <Check aria-hidden size={15} strokeWidth={3} />
            已改正
          </Badge>
        ) : (
          <Badge radius="full" color="amber" size="2">
            <Pencil aria-hidden size={14} />
            未改正
          </Badge>
        )}
        {when && <span className="text-text-secondary text-xs font-semibold">{when}</span>}
        {interactive && (
          <span className={`ml-auto flex items-center gap-1 text-sm font-bold ${theme.accent}`}>
            {item.retest ? '去复测' : '去练习'}
            <span aria-hidden className="motion-safe:ease-spring motion-safe:transition-transform motion-safe:group-hover:translate-x-1">
              <ArrowIcon size={18} />
            </span>
          </span>
        )}
      </div>
    </>
  )

  return (
    <StickerCard
      as="article"
      asChild={interactive}
      interactive={interactive}
      tone={theme.tone}
      size="none"
      elevation={resolved ? 'sm' : 'md'}
      className="group flex min-w-0 flex-col overflow-hidden"
    >
      {!interactive ? content : (
        <Link href={item.href} className="focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-700">
          {content}
        </Link>
      )}
    </StickerCard>
  )
}

function MistakesEmpty({
  status,
  module,
  onShowAllModules,
  onShowUnresolved,
}: {
  status: MistakeStatusFilter
  module: MistakeModuleFilter
  onShowAllModules: () => void
  onShowUnresolved: () => void
}) {
  const subject = module === 'all' ? '' : MODULE_LABEL[module]
  return (
    <StickerCard as="section" variant="dashed" elevation="flat" className="text-center">
      <div className="flex flex-col items-center gap-3 py-6">
        <Image src={status === 'unresolved' ? art.mascot : art.mistakes} alt="" width={96} height={96} unoptimized />
        <h2 className="text-text-primary text-lg font-bold">
          {status === 'unresolved'
            ? `${subject}没有待改正的错题`
            : status === 'resolved'
              ? `${subject}还没有已改正的记录`
              : `${subject}错题本是空的`}
        </h2>
        {module !== 'all' ? (
          <Button onClick={onShowAllModules} variant="soft" className="min-h-11">查看全部学科</Button>
        ) : status !== 'unresolved' && (
          <Button onClick={onShowUnresolved} variant="soft" className="min-h-11">查看未改正</Button>
        )}
      </div>
    </StickerCard>
  )
}
