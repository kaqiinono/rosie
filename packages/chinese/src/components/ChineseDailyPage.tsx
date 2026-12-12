'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { todayStr, useAuth } from '@rosie/core'
import { useChineseContext } from '../context/ChineseContext'
import CharFlashCard from './chars/CharFlashCard'
import { getChineseBook } from '../utils/chinese-books'
import { buildChineseRoadmap } from '../utils/chinese-roadmap'
import { getLessonDisplayInfo } from '../utils/chinese-lesson-display'
import { masteryKey } from '../utils/chinese-helpers'
import { useChineseRoadmapPlan } from '../hooks/useChineseRoadmapPlan'
import { useChineseSpecialPlans } from '../special/plans'
import { specialOrderLabel, specialPracticeHref, specialScopeLabel } from '../special/selection'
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
import { ChinesePageShell, ChineseSectionHero } from './ChinesePageLayout'
import { Badge, Button, Progress, SegmentedControl } from '@rosie/ui/themes'
import { ArrowIcon, Check, LearningIcon, LoadingOverlay, StickerCard } from '@rosie/ui'

interface LessonChar {
  char: string
  pinyin: string
  charKey: string
  done: boolean
}

const tracks = ['recognize', 'write'] as const
const trackNames = { recognize: '会认字', write: '会写字' }

function DailyCharGroup({ track, items, onPreview, onPractice }: {
  track: CharTrack
  items: LessonChar[]
  onPreview: (index: number) => void
  onPractice: (chars?: string) => void
}) {
  const [picked, setPicked] = useState<string[]>([])
  const selected = items.filter(item => picked.includes(item.char))
  const remaining = items.filter(item => !item.done)
  const reading = track === 'recognize'
  const color = reading ? 'sky' : 'ruby'
  const action = reading ? '练认读' : '练书写'
  const chars = (list: LessonChar[]) => list.map(item => item.char).join('')

  return (
    <StickerCard as="section" aria-label={trackNames[track]} className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <LearningIcon name={reading ? 'focus' : 'learn'} size={24} />
        <h2 className={reading ? 'text-lg font-black text-sky-800' : 'text-lg font-black text-rose-800'}>
          {trackNames[track]}
        </h2>
        <span className="text-sm text-text-secondary">{reading ? '看字选读音' : '按笔顺写字'}</span>
        <Badge color={remaining.length ? color : 'green'} radius="full" size="2" className="ml-auto">
          已答对 {items.length - remaining.length} / {items.length}
        </Badge>
      </div>
      <div className="grid grid-cols-[repeat(auto-fill,minmax(3rem,1fr))] gap-2.5">
        {items.map(({ char, charKey, pinyin, done }, index) => {
          const chosen = picked.includes(char)
          return (
            <Button key={charKey} type="button" size="2" radius="large" className="relative min-h-12"
              title={pinyin} aria-pressed={chosen} aria-label={`${char}，${done ? '已答对' : '待练习'}`}
              color={chosen ? 'orange' : done ? 'green' : color} variant={chosen ? 'solid' : 'soft'}
              onClick={() => {
                setPicked(prev => prev.includes(char) ? prev.filter(ch => ch !== char) : [...prev, char])
                onPreview(index)
              }}>
              <span className="text-xl font-bold">{char}</span>
              {done && <Check size={12} aria-hidden="true" className="absolute right-0.5 top-0.5" />}
            </Button>
          )
        })}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" size="3" color={selected.length ? 'orange' : color} className="min-h-11"
          variant={selected.length ? 'solid' : 'soft'}
          onClick={() => onPractice(selected.length && selected.length < items.length ? chars(selected) : undefined)}>
          {action} · {selected.length ? `已选 ${selected.length} 字` : `全部 ${items.length} 字`}
        </Button>
        {selected.length > 0 ? (
          <Button type="button" size="3" color="gray" variant="soft" className="min-h-11" onClick={() => setPicked([])}>取消选字</Button>
        ) : remaining.length > 0 && remaining.length < items.length && (
          <Button type="button" size="3" color="orange" variant="soft" className="min-h-11" onClick={() => onPractice(chars(remaining))}>
            只练未答对的 {remaining.length} 字
          </Button>
        )}
      </div>
    </StickerCard>
  )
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
  const [previewState, setPreviewState] = useState<{
    lessonKey: string; track: CharTrack; index: number; flipped: boolean
  } | null>(null)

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

  const groups = useMemo(() => {
    const out: Record<CharTrack, LessonChar[]> = { recognize: [], write: [] }
    if (!focusGroup) return out
    for (const track of tracks) {
      const pinyins = track === 'recognize' ? focusGroup.recognizePinyin : focusGroup.writePinyin
      out[track] = focusGroup[track].map((char, index) => {
        const charKey = charKeyForBook(char)
        return { char, charKey, pinyin: pinyins[index] ?? '',
          done: (masteryMap[masteryKey(charKey, track)]?.correct ?? 0) > 0 }
      })
    }
    return out
  }, [focusGroup, masteryMap, charKeyForBook])

  const available = tracks.filter(track => groups[track].length > 0)
  const saved = previewState && previewState.lessonKey === focusGroup?.lessonKey &&
    groups[previewState.track][previewState.index] ? previewState : null
  const previewTrack = saved?.track ?? available.find(track => groups[track].some(item => !item.done)) ?? available[0]
  const lessonChars = previewTrack ? groups[previewTrack] : []
  const previewIdx = saved?.index ?? Math.max(0, lessonChars.findIndex(item => !item.done))
  const preview = lessonChars[previewIdx]
  const previewProfile = preview ? getCharProfile(preview.charKey) : undefined
  function showPreview(track: CharTrack, index: number, flipped = false) {
    if (focusGroup) setPreviewState({ lessonKey: focusGroup.lessonKey, track, index, flipped })
  }

  const headerTitle = activePlan
    ? (planLesson?.lessonTitle ?? activePlan.currentLessonKey)
    : (currentNode?.lessonTitle ?? '')
  const headerLesson = activePlan ? planLesson : lessonRow
  const headerMeta = headerLesson
    ? `第${headerLesson.unit}单元${headerLesson.lesson > 0 ? ` · 第${headerLesson.lesson}课` : ''}`
    : activePlan?.title ?? ''

  if (plansLoading || specialLoading || (!activeSpecialPlan && isCharDataLoading && !isCharDataReady)) {
    return <ChinesePageShell><div className="relative min-h-64"><LoadingOverlay visible placement="content" /></div></ChinesePageShell>
  }

  const hero = (
    <ChineseSectionHero section="daily" bookLabel={getChineseBook(focusBook ?? bookSlug)?.label}
      title="今日语文" description={today} />
  )

  if (activeSpecialPlan) {
    return (
      <ChinesePageShell className="space-y-5 sm:space-y-6">
        {hero}
        <StickerCard as="section" className="grid items-center gap-5 sm:grid-cols-[minmax(0,1fr)_auto]">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <Badge color="orange" radius="full" size="2">专项计划</Badge>
              <span className="text-sm font-bold text-text-secondary">{specialOrderLabel(activeSpecialPlan)}</span>
            </div>
            <h2 className="text-xl font-black text-text-primary wrap-anywhere sm:text-2xl">{activeSpecialPlan.title}</h2>
            <p className="text-sm leading-relaxed text-text-secondary">{specialScopeLabel(activeSpecialPlan)}</p>
            <div className="flex flex-wrap gap-2">
              {activeSpecialPlan.kinds.map(kind => (
                <Badge key={kind} color="orange" radius="full" size="2">{specialKindLabels[kind]}</Badge>
              ))}
            </div>
          </div>
          <Button asChild color="orange" size="4">
            <Link href={specialPracticeHref(activeSpecialPlan, { start: true })}>开始练习 <ArrowIcon size={20} /></Link>
          </Button>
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

  if (planCompleted || (!activePlan && !currentNode)) {
    return (
      <ChinesePageShell className="space-y-5 sm:space-y-6">
        {hero}
        <StickerCard as="section" className="flex flex-col items-center gap-3 text-center">
          <LearningIcon name="crown" size={48} />
          <h2 className="text-xl font-black text-text-primary">{planCompleted ? '计划已通关！' : '全部课程已通关！'}</h2>
          <p className="text-sm text-text-secondary">
            {completedPlan?.title && `「${completedPlan.title}」已完成，`}可以回到路线图复习任意一课。
          </p>
          <Button asChild color="orange" size="4">
            <Link href="/chinese/weekly">查看学习路线 <ArrowIcon size={20} /></Link>
          </Button>
        </StickerCard>
      </ChinesePageShell>
    )
  }

  function startGroup(track: CharTrack, chars?: string) {
    if (!focusGroup) return
    const book = activePlan?.bookSlug ?? bookSlug
    const params = new URLSearchParams({ lessons: focusGroup.lessonKey, track })
    if (chars) params.set('chars', chars)
    setActiveChineseBook(book)
    router.push(`${chineseRoute(book, 'chars/practice')}?${params}`)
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

  const total = activePlan ? orderedKeys.length : roadmap?.totalCount ?? 0
  const completed = activePlan
    ? orderedKeys.filter(key => activePlan.completedLessonKeys.includes(key)).length
    : roadmap?.completedCount ?? 0
  const progressLabel = activePlan ? '计划进度' : '学习路线'

  return (
    <ChinesePageShell width="wide" className="space-y-5 sm:space-y-6">
      {hero}
      <StickerCard as="section" className="grid items-center gap-4 md:grid-cols-[minmax(0,1fr)_18rem] md:gap-8">
        <div className="min-w-0 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <Badge color="orange" radius="full" size="2">{headerMeta}</Badge>
            {batchKeys.length > 1 && <Badge color="orange" radius="full" size="2">本批 {batchKeys.length} 关</Badge>}
          </div>
          <h2 className="text-xl font-black text-text-primary wrap-anywhere sm:text-2xl">{headerTitle}</h2>
          {activePlan && (
            <p className="text-sm font-bold text-orange-800">{formatPlanQuizTypes(activePlan.quizTypes)}</p>
          )}
          <p className="text-sm leading-relaxed text-text-secondary">
            {activePlan
              ? '单练只更新生字进度，完成本批计划后进入下一关。'
              : '每组的字都答对过一次，就能解锁下一课。辅助练写不计入答对数。'}
          </p>
        </div>
        <div className="space-y-4">
          {total > 0 && (
            <div className="space-y-2">
              <p className="flex justify-between gap-2 text-sm font-bold text-text-secondary">
                {progressLabel}
                <span className="text-emerald-800 tabular-nums">已通关 {completed} / {total} 关</span>
              </p>
              <Progress value={completed / total * 100} color="jade" size="2" radius="full"
                aria-label={`${progressLabel}，已通关 ${completed} / ${total} 关`} />
            </div>
          )}
          <Button type="button" onClick={startPractice} color="orange" size="4" className="w-full">
            {activePlan ? '开始练习本批' : '本课综合练习'} <ArrowIcon size={20} />
          </Button>
        </div>
      </StickerCard>

      {focusGroup && preview && (
        <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(20rem,26rem)] lg:gap-6">
          <div className="min-w-0 space-y-4">
            <p className="text-sm font-semibold text-text-secondary">点选想练的字，或直接练习整组。</p>
            {available.map(track => (
              <DailyCharGroup key={`${focusGroup.lessonKey}:${track}`} track={track} items={groups[track]}
                onPreview={index => showPreview(track, index)} onPractice={chars => startGroup(track, chars)} />
            ))}
          </div>

          <StickerCard as="section" className="min-w-0">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 text-lg font-black text-text-primary">
                <LearningIcon name="wordCards" size={24} /> 本课生字预览
              </h2>
              {available.length > 1 && (
                <SegmentedControl.Root aria-label="预览字表" value={previewTrack} size="3"
                  onValueChange={value => {
                    if (value === 'recognize' || value === 'write') showPreview(value, 0)
                  }}>
                  {available.map(track => (
                    <SegmentedControl.Item key={track} value={track}>{trackNames[track]}</SegmentedControl.Item>
                  ))}
                </SegmentedControl.Root>
              )}
            </div>
            <CharFlashCard
              key={`${previewTrack}:${preview.charKey}`}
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
              flipped={saved?.flipped ?? false}
              onFlip={() => showPreview(previewTrack, previewIdx, !saved?.flipped)}
            />
            {lessonChars.length > 1 && (
              <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
                <Button
                  type="button"
                  disabled={previewIdx === 0}
                  onClick={() => showPreview(previewTrack, previewIdx - 1)}
                  variant="soft"
                  color="orange"
                  size="3"
                  className="min-h-11"
                >
                  上一字
                </Button>
                <span className="text-sm font-bold text-text-secondary tabular-nums" aria-live="polite">
                  {previewIdx + 1} / {lessonChars.length}
                </span>
                <Button
                  type="button"
                  disabled={previewIdx >= lessonChars.length - 1}
                  onClick={() => showPreview(previewTrack, previewIdx + 1)}
                  variant="soft"
                  color="orange"
                  size="3"
                  className="min-h-11"
                >
                  下一字
                </Button>
              </div>
            )}
          </StickerCard>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-center gap-3">
        <Button asChild variant="soft" color="orange" size="3" className="min-h-11">
          <Link href="/chinese/weekly"><LearningIcon name="plan" /> 查看学习路线</Link>
        </Button>
        {unresolvedWrong.length > 0 && (
          <Button asChild variant="soft" color="ruby" size="3" className="min-h-11">
            <Link href="/chinese/wrong">错题本（{unresolvedWrong.length}）<ArrowIcon size={16} /></Link>
          </Button>
        )}
      </div>
    </ChinesePageShell>
  )
}
