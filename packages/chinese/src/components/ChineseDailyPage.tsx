'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { todayStr, useAuth } from '@rosie/core'
import { useChineseContext } from '../context/ChineseContext'
import CharFlashCard from './chars/CharFlashCard'
import { buildChineseRoadmap } from '../utils/chinese-roadmap'
import { getLessonDisplayInfo } from '../utils/chinese-lesson-display'
import { masteryKey } from '../utils/chinese-helpers'
import { useChineseRoadmapPlan } from '../hooks/useChineseRoadmapPlan'
import { useChineseSpecialPlans } from '../special/plans'
import { specialPracticeHref, specialScopeLabel } from '../special/selection'
import { specialKindLabels } from '../special/types'
import { setActiveChineseBook } from '../hooks/useActiveChineseBook'
import {
  buildChinesePlanPracticeHref,
  currentBatchLessonKeys,
  orderedPlanLessonKeys,
} from '../utils/chineseRoadmapPlanLogic'
import { chineseRoute } from '../utils/chinese-routes'
import type { CharTrack } from '../utils/chinese-helpers'
import { formatPlanQuizTypes } from './plans/chinese-roadmap-plan-shared'
import { ChinesePageHeader, ChinesePageShell } from './ChinesePageLayout'
import { Badge, Button } from '@rosie/ui/themes'
import { LoadingOverlay, StickerCard } from '@rosie/ui'

interface LessonChar {
  char: string
  pinyin: string
  charKey: string
  track: CharTrack
  done: boolean
}

export default function ChineseDailyPage() {
  const router = useRouter()
  const { user } = useAuth()
  const {
    lessons,
    lessonGroups,
    getCharProfile,
    masteryMap,
    isCharDataReady,
    isCharDataLoading,
    unresolvedWrong,
    bookSlug,
    charKeyForBook,
  } = useChineseContext()
  const { activePlan, completedPlan, isLoading: plansLoading } = useChineseRoadmapPlan(user)
  const { activeSpecialPlan, isLoading: specialLoading } = useChineseSpecialPlans(user)
  const planCompleted = !activeSpecialPlan && !activePlan && !!completedPlan
  const focusBook = activeSpecialPlan?.book ?? activePlan?.bookSlug ?? completedPlan?.bookSlug
  const today = todayStr()
  const [flipped, setFlipped] = useState(false)
  const [previewIdx, setPreviewIdx] = useState(0)

  useEffect(() => {
    if (focusBook) setActiveChineseBook(focusBook)
  }, [focusBook])

  const orderedKeys = useMemo(
    () => orderedPlanLessonKeys(lessons, activePlan?.bookSlug ?? bookSlug),
    [lessons, activePlan?.bookSlug, bookSlug],
  )

  const batchKeys = useMemo(() => {
    if (!activePlan) return []
    return currentBatchLessonKeys(
      orderedKeys,
      activePlan.currentLessonKey,
      activePlan.lessonsPerBatch,
      new Set(activePlan.completedLessonKeys),
    )
  }, [activePlan, orderedKeys])

  const planLesson = useMemo(() => {
    if (!activePlan) return null
    return lessons.find((l) => l.lessonKey === activePlan.currentLessonKey) ?? null
  }, [activePlan, lessons])

  const planDisplay = useMemo(() => {
    if (!planLesson) return null
    return getLessonDisplayInfo(
      planLesson,
      lessons.filter((l) => l.unit === planLesson.unit),
    )
  }, [planLesson, lessons])

  const roadmap = useMemo(
    () =>
      isCharDataReady ? buildChineseRoadmap(lessons, lessonGroups, masteryMap, bookSlug) : null,
    [isCharDataReady, lessons, lessonGroups, masteryMap, bookSlug],
  )
  const currentNode = roadmap?.nodes.find((n) => n.state === 'current') ?? null

  const lessonRow = currentNode
    ? lessons.find((l) => l.lessonKey === currentNode.lessonKey)
    : undefined
  const display = lessonRow
    ? getLessonDisplayInfo(
        lessonRow,
        lessons.filter((l) => l.unit === lessonRow.unit),
      )
    : null

  const focusGroup = useMemo(() => {
    if (activePlan) {
      return lessonGroups.find((g) => g.lessonKey === activePlan.currentLessonKey) ?? null
    }
    return currentNode?.group ?? null
  }, [activePlan, lessonGroups, currentNode])

  const lessonChars = useMemo<LessonChar[]>(() => {
    const group = focusGroup
    if (!group) return []
    const out: LessonChar[] = []
    const push = (ch: string, pinyin: string, track: CharTrack) => {
      const key = charKeyForBook(ch)
      out.push({
        char: ch,
        pinyin: pinyin || '',
        charKey: key,
        track,
        done: (masteryMap[masteryKey(key, track)]?.correct ?? 0) > 0,
      })
    }
    group.recognize.forEach((ch, i) => push(ch, group.recognizePinyin[i] ?? '', 'recognize'))
    group.write.forEach((ch, i) => push(ch, group.writePinyin[i] ?? '', 'write'))
    return out
  }, [focusGroup, masteryMap, charKeyForBook])

  const preview = lessonChars[previewIdx] ?? lessonChars[0]
  const previewProfile = preview ? getCharProfile(preview.charKey) : undefined

  const headerTitle = activePlan
    ? (planLesson?.lessonTitle ?? activePlan.currentLessonKey)
    : (currentNode?.lessonTitle ?? '')
  const headerMeta = activePlan
    ? planLesson
      ? `第${planLesson.unit}单元 · ${planDisplay?.label ?? planLesson.lessonTitle}`
      : activePlan.title
    : currentNode
      ? `第${currentNode.unit}单元 · ${display?.label ?? currentNode.lessonTitle}`
      : ''

  if (plansLoading || specialLoading || (!activeSpecialPlan && isCharDataLoading && !isCharDataReady)) {
    return <ChinesePageShell><div className="relative min-h-64"><LoadingOverlay visible placement="content" /></div></ChinesePageShell>
  }

  if (activeSpecialPlan) {
    return (
      <ChinesePageShell>
        <ChinesePageHeader title="今日语文" description={today} />
        <StickerCard as="section" tone="peach" size="lg" className="space-y-3">
          <Badge color="orange" variant="soft" radius="full">专项计划</Badge>
          <h2 className="break-words text-xl font-black text-text-primary">{activeSpecialPlan.title}</h2>
          <p className="text-sm text-text-secondary">{specialScopeLabel(activeSpecialPlan)}</p>
          <p className="text-sm text-text-secondary">{activeSpecialPlan.kinds.map(kind => specialKindLabels[kind]).join(' · ')}</p>
          <Button asChild color="orange" size="3"><Link href={specialPracticeHref(activeSpecialPlan, { start: true })}>练习</Link></Button>
        </StickerCard>
      </ChinesePageShell>
    )
  }

  if (!isCharDataReady) {
    return (
      <p className="p-6 text-center text-sm text-text-secondary">
        字库未就绪。请在 Supabase 执行 chinese-char-entries.sql，再按 docs/sql/chinese-g1b/README.md
        灌库。
      </p>
    )
  }

  if (planCompleted) {
    return (
      <div className="mx-auto max-w-md p-6 text-center">
        <p className="text-4xl">🎉</p>
        <p className="mt-3 text-lg font-extrabold text-text-primary">计划已通关！</p>
        <p className="mt-1 text-sm text-text-secondary">
          {completedPlan?.title ? `「${completedPlan.title}」` : '本计划'}
          已完成，可以回到路线图复习任意一课。
        </p>
        <Button asChild variant="solid" color="green" size="3" className="mt-6">
          <Link href="/chinese/weekly">查看学习路线 →</Link>
        </Button>
      </div>
    )
  }

  if (!activePlan && !currentNode) {
    return (
      <div className="mx-auto max-w-md p-6 text-center">
        <p className="text-4xl">🎉</p>
        <p className="mt-3 text-lg font-extrabold text-text-primary">全部课程已通关！</p>
        <p className="mt-1 text-sm text-text-secondary">可以回到路线图复习任意一课。</p>
        <Button asChild variant="solid" color="green" size="3" className="mt-6">
          <Link href="/chinese/weekly">查看学习路线 →</Link>
        </Button>
      </div>
    )
  }

  const startPractice = () => {
    if (activePlan && batchKeys.length > 0) {
      setActiveChineseBook(activePlan.bookSlug)
      router.push(buildChinesePlanPracticeHref(activePlan, batchKeys))
      return
    }
    if (currentNode) {
      setActiveChineseBook(bookSlug)
      router.push(
        `${chineseRoute(bookSlug, 'chars/practice')}?lessons=${encodeURIComponent(currentNode.lessonKey)}`,
      )
    }
  }

  return (
    <ChinesePageShell width="wide">
      <ChinesePageHeader title="今日语文" description={today} />

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(20rem,26rem)] lg:gap-8">
        <StickerCard as="section" size="lg" className="lg:min-h-full">
          <p className="text-xs font-semibold tracking-wide text-orange-700">{headerMeta}</p>
          <h2 className="mt-1 text-lg font-extrabold text-text-primary">{headerTitle}</h2>
          {activePlan && (
            <p className="mt-1 text-xs font-medium text-orange-700">
              {formatPlanQuizTypes(activePlan.quizTypes)}
              {batchKeys.length > 1 ? ` · 本批 ${batchKeys.length} 关` : ''}
            </p>
          )}

          {!activePlan && currentNode && (
            <div className="mt-3 flex items-center gap-3">
              <div className="h-2 flex-1 overflow-hidden rounded-full bg-orange-100">
                <div
                  className="h-full rounded-full bg-emerald-400 transition-all"
                  style={{
                    width: `${
                      currentNode.status.total > 0
                        ? Math.round((currentNode.status.correct / currentNode.status.total) * 100)
                        : 0
                    }%`,
                  }}
                />
              </div>
              <span className="text-xs font-bold text-text-secondary">
                {currentNode.status.correct}/{currentNode.status.total}
              </span>
            </div>
          )}

          {lessonChars.length > 0 && (
            <ul className="mt-4 flex flex-wrap gap-2">
              {lessonChars.map((item) => (
                <li key={`${item.charKey}-${item.track}`} className="relative list-none">
                  <Badge
                    variant="soft"
                    radius="medium"
                    color={item.done ? 'green' : 'orange'}
                    className="text-lg font-bold"
                    title={item.pinyin}
                  >
                    {item.char}
                    {item.track === 'write' && (
                      <span className="ml-1 text-[10px] font-semibold text-rose-500">写</span>
                    )}
                  </Badge>
                  {item.done && (
                    <span className="absolute -top-1 -right-1 text-xs text-emerald-500">✓</span>
                  )}
                </li>
              ))}
            </ul>
          )}

          <Button
            type="button"
            onClick={startPractice}
            variant="solid"
            color="orange"
            size="3"
            className="mt-5 w-full"
          >
            {activePlan ? '开始练习本批' : '开始练习本课'}
          </Button>
          <p className="mt-2 text-center text-[11px] text-text-muted">
            {activePlan
              ? '完成本批计划题型后，将自动推进下一关'
              : '本课生字全部答对后，将自动解锁下一课'}
          </p>
        </StickerCard>

        {preview && (
          <section className="min-w-0">
            <h2 className="mb-3 text-sm font-bold text-text-secondary">本课生字预览</h2>
            <CharFlashCard
              key={preview.charKey}
              data={{
                char: preview.char,
                pinyin: preview.pinyin,
                lessonKey: focusGroup?.lessonKey,
                reviewHolds: focusGroup?.reviewHolds,
                unit: planLesson?.unit ?? currentNode?.unit ?? 0,
                unitLessonNo: (planDisplay ?? display)?.unitLessonNo ?? undefined,
                bookLessonNo: (planDisplay ?? display)?.bookLessonNo ?? undefined,
                lessonTitle: headerTitle,
                radical: previewProfile?.radical,
                radicalName: previewProfile?.radicalName,
                structure: previewProfile?.structure,
                phrases: previewProfile?.phrases,
                strokeCount: previewProfile?.strokeCount,
              }}
              flipped={flipped}
              onFlip={() => setFlipped((f) => !f)}
            />
            {lessonChars.length > 1 && (
              <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
                <Button
                  type="button"
                  disabled={previewIdx === 0}
                  onClick={() => {
                    setPreviewIdx((i) => i - 1)
                    setFlipped(false)
                  }}
                  variant="outline"
                  color="gray"
                  size="3"
                >
                  上一字
                </Button>
                <span className="self-center text-xs text-text-muted">
                  {previewIdx + 1} / {lessonChars.length}
                </span>
                <Button
                  type="button"
                  disabled={previewIdx >= lessonChars.length - 1}
                  onClick={() => {
                    setPreviewIdx((i) => i + 1)
                    setFlipped(false)
                  }}
                  variant="outline"
                  color="gray"
                  size="3"
                >
                  下一字
                </Button>
              </div>
            )}
          </section>
        )}

        <div className="flex flex-wrap items-center justify-center gap-3 lg:col-span-2">
          <Button asChild variant="outline" color="orange" size="3">
            <Link href="/chinese/weekly">查看学习路线 →</Link>
          </Button>

          {unresolvedWrong.length > 0 && (
            <Button asChild variant="outline" color="ruby" size="3">
              <Link href="/chinese/wrong">错题本（{unresolvedWrong.length}）→</Link>
            </Button>
          )}
        </div>
      </div>
    </ChinesePageShell>
  )
}
