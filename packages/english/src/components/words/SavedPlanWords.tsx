'use client'

import { useEffect, useMemo, useState } from 'react'
import { useAuth, type WeeklyPlan, type WordEntry } from '@rosie/core'
import { Button, Flex, Spinner, Text } from '@rosie/ui/themes'
import { useAdaptiveWordPlan } from '../../hooks/useAdaptiveWordPlan'
import { usePlanEditorLevels } from '../../hooks/usePlanEditorLevels'
import { wordEntriesStore } from '../../hooks/useWordData'
import { adaptiveLevel } from '../../utils/adaptivePlanInit'
import { loadAdaptivePracticeLogs } from '../../utils/adaptivePlanPracticeLog'
import { buildDailyTask } from '../../utils/adaptivePlanScheduler'
import { resolveAdaptiveSessionSnapshot } from '../../utils/adaptivePlanSessionSnapshot'
import type { AdaptivePlanWordProgress, AdaptiveWordPlan } from '../../utils/adaptivePlanTypes'
import { configuredPreviewAccess } from '../../utils/configuredEnglishPlan'
import { classifyPlanWords, planWordIndex, planWordKey, wordKey } from '../../utils/english-helpers'
import PlanWordList from './PlanWordList'
import PlanWordPreview from './PlanWordPreview'

type Props = {
  plan: WeeklyPlan | AdaptiveWordPlan
  date?: string
  dayDone?: boolean
  rows?: AdaptivePlanWordProgress[]
  stageVocab?: WordEntry[]
}

function Reading({ retry }: { retry?: () => void }) {
  return (
    <Flex align="center" gap="2" wrap="wrap" role={retry ? 'alert' : 'status'}>
      {retry ? <>
        <Text size="2" color="orange">暂时无法读取单词列表</Text>
        <Button type="button" variant="soft" size="2" onClick={retry}>重试</Button>
      </> : <><Spinner size="1" /><Text size="2">正在读取单词…</Text></>}
    </Flex>
  )
}

function MissingWords({ count, missing }: { count: number; missing: number }) {
  if (!count) return <Text as="p" size="2" color="gray">暂无单词记录</Text>
  if (!missing) return null
  return <Text as="p" size="2" mb="2" color="orange">词库中未找到 {missing} 个计划单词</Text>
}

function WeeklyWords({ plan, date, vocab, owner }: {
  plan: WeeklyPlan; date?: string; vocab: WordEntry[]; owner: string
}) {
  const selection = useMemo(() => {
    const byKey = planWordIndex(plan, vocab)
    const kinds = classifyPlanWords(plan, vocab)
    // The home card counts today's assignment. The plan card covers every scheduled date.
    const access = date && plan.practice ? configuredPreviewAccess(plan, date) : null
    const keys = new Set(access ? [...access.required, ...access.unlocked]
      : plan.days.flatMap(day => !date || day.date === date ? day.newWordKeys : []))
    const words = new Map<string, WordEntry>()
    for (const key of keys) {
      const entry = byKey.get(key)
      if (entry) words.set(key, entry)
    }
    return {
      words, count: keys.size, entries: [...words.values()],
      isPreview: (entry: WordEntry) => kinds.get(planWordKey(plan, entry)) === 'preview',
    }
  }, [plan, date, vocab])
  const { levels, retry } = usePlanEditorLevels(owner, vocab, selection.entries)
  return <>
    <MissingWords count={selection.count} missing={selection.count - selection.words.size} />
    <PlanWordPreview inDrawer words={selection.words} isPreview={selection.isPreview} levels={levels} retry={retry} />
  </>
}

type AdaptiveProps = Pick<Props, 'date' | 'dayDone' | 'rows'> & {
  plan: AdaptiveWordPlan
  vocab: WordEntry[]
}

async function adaptiveKeys(plan: AdaptiveWordPlan, rows: AdaptivePlanWordProgress[], date?: string, done?: boolean) {
  if (!date) {
    // Completion archives the entire roster, including the words that passed.
    return rows.filter(row => !row.archivedAt || plan.status === 'completed').map(row => row.wordKey)
  }
  if (done) {
    const sessions = await loadAdaptivePracticeLogs(plan.userId, plan.id, date)
    return sessions.flatMap(session => session.words.map(word => word.wordKey))
  }
  const saved = await resolveAdaptiveSessionSnapshot(plan.userId, plan.id, { readOnly: true })
  if (saved) return [...saved.roundReviewKeys, ...saved.roundActivateKeys]
  const task = buildDailyTask(plan, rows, date)
  return task.mode === 'boss' ? task.bossKeys : [...task.reviewKeys, ...task.activateKeys]
}

function AdaptiveWords({ plan, rows, date, dayDone, vocab }: AdaptiveProps) {
  const { user } = useAuth()
  const { loadProgress } = useAdaptiveWordPlan(user)
  const [attempt, setAttempt] = useState(0)
  const request = useMemo(() => ({ plan, rows, date, dayDone, attempt, loadProgress }),
    [plan, rows, date, dayDone, attempt, loadProgress])
  const [result, setResult] = useState<{
    request: typeof request
    data?: { keys: Set<string>; progress: AdaptivePlanWordProgress[] }
  }>()
  useEffect(() => {
    let active = true
    async function read() {
      const progress = request.rows ?? await request.loadProgress(request.plan.id)
      const keys = await adaptiveKeys(request.plan, progress, request.date, request.dayDone)
      return { keys: new Set(keys), progress }
    }
    void read().then(
      data => { if (active) setResult({ request, data }) },
      () => { if (active) setResult({ request }) },
    )
    return () => { active = false }
  }, [request])

  if (result?.request !== request) return <Reading />
  if (!result.data) return <Reading retry={() => setAttempt(n => n + 1)} />
  const { keys, progress } = result.data
  const stages = plan.scope.stages
  const entries = new Map<string, WordEntry>()
  for (const entry of vocab) {
    if (stages?.length && !stages.includes(entry.stage ?? '')) continue
    const key = wordKey(entry)
    if (keys.has(key) && !entries.has(key)) entries.set(key, entry)
  }
  const byKey = new Map(progress.map(row => [row.wordKey, row]))
  const items = [...keys].flatMap(key => {
    const entry = entries.get(key)
    if (!entry) return []
    const row = byKey.get(key)
    const met = row?.status === 'MASTERED'
    const stage = met ? { level: 5 as const, mastered: true } : row && adaptiveLevel(row)
    return [{ key, entry, kind: 'consolidate' as const, met, stage }]
  })
  return <>
    <MissingWords count={keys.size} missing={keys.size - items.length} />
    <PlanWordList groups={[{ items }]} batchSize={48} />
  </>
}

export default function SavedPlanWords({ plan, date, dayDone, rows, stageVocab }: Props) {
  const { user } = useAuth()
  // Daily and configured plans can bind the same word in different textbooks.
  const supplied = useMemo(() => {
    if (!stageVocab?.length) return
    if (!('days' in plan)) return plan.scope.stages?.length === 1 ? stageVocab : undefined
    if (plan.practice || plan.planKind === 'daily' || plan.dailyWordEntryIds) return
    const keys = new Set(stageVocab.map(wordKey))
    if (plan.days.every(day => day.newWordKeys.every(key => keys.has(key)))) return stageVocab
  }, [plan, stageVocab])
  const library = wordEntriesStore.useSessionData(supplied ? null : user)
  if (!user || ('userId' in plan && plan.userId !== user.id)) return null
  if (!supplied && library.isLoading) return <Reading />
  if (!supplied && library.error) {
    return <Reading retry={() => { void wordEntriesStore.ensureLoaded(user.id).catch(() => undefined) }} />
  }
  const vocab = supplied ?? library.data
  return 'days' in plan
    ? <WeeklyWords plan={plan} date={date} vocab={vocab} owner={user.id} />
    : <AdaptiveWords plan={plan} date={date} dayDone={dayDone} rows={rows} vocab={vocab} />
}
