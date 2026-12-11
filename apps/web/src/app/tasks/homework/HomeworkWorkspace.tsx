'use client'

import Image from 'next/image'
import Link from 'next/link'
import { useMemo, useState } from 'react'
import { englishWeeklyPlansStore } from '@rosie/english/hooks/useWeeklyPlan'
import { wordEntriesStore } from '@rosie/english/hooks/useWordData'
import { wordKey } from '@rosie/english/utils/english-helpers'
import { HomeworkPage, useHomeworkData, type Homework } from '@rosie/tasks'
import { Flex, IconButton, Text, Tooltip } from '@rosie/ui/themes'

import HomeworkFieldGuide from '@/components/homework-guide/HomeworkFieldGuide'
import HomeworkJournal from '@/components/time-tree/HomeworkJournal'
import HomeworkCardPreview from '@/components/time-tree/HomeworkCardPreview'
import { availableCourseContent, periodicProgressLabel } from '@/components/time-tree/kidStepCopy'
import { homeworkCardSummary } from '@/components/time-tree/homeworkCardSummary'
import { useTimeTree, useTreeHistory } from '@/components/time-tree/useTimeTree'
import { isDailyEnglishPlanPath } from '@/components/time-tree/weeklyPlanPractice'
import { homeworkCardWindow, previewHomeworkCard } from '@/lib/time-tree/practicePreview'
import { nextPeriodicCourseStart } from '@/lib/time-tree/periodicHomework'
import { shift } from '@/lib/time-tree/types'
import HomeworkBoard from './HomeworkBoard'

export default function HomeworkWorkspace({ view }: { view: 'board' | 'manage' }) {
  const [previewId, setPreviewId] = useState<string | null>(null)
  const { data: homework, user } = useHomeworkData()
  const scene = useTimeTree()
  const history = useMemo(() => {
    const tree = scene.tree
    const cards = new Set<string>()
    const dates = new Set<string>()
    if (view === 'manage' && tree) {
      const since = shift(tree.today, -6)
      for (const item of homework) {
        if (!item.practice_binding && !item.completion_mode) continue
        const window = homeworkCardWindow(tree, item)
        if (!window || window.start >= since || tree.steps.some(step => step.occurrence === window.occurrence)) continue
        cards.add(item.id)
        if (item.cycle === 'custom' && item.completion_mode && item.end_date) {
          dates.add(window.start)
          dates.add(item.end_date)
        } else {
          for (let day = window.start; day < since; day = shift(day, 1)) dates.add(day)
        }
      }
    }
    return { cards, days: [...dates] }
  }, [scene.tree, homework, view])
  const api = useTreeHistory(scene, history.days)
  const hasWordPlan = view === 'manage' && homework.some(item => {
    const path = item.practice_binding?.path
    return isDailyEnglishPlanPath(path) || path?.startsWith('/english/words/weekly/')
  })
  const wordPlans = englishWeeklyPlansStore.useSessionData(hasWordPlan ? user : null)
  const plans = hasWordPlan && !wordPlans.isLoading && !wordPlans.error ? wordPlans.data : undefined
  const needsWordStages = useMemo(() => plans?.some(plan => {
    const courses = plan.dailySelection?.lessons
    return courses && new Set(courses.map(course => JSON.stringify([course.unit, course.lesson]))).size < courses.length
  }), [plans])
  const vocabulary = wordEntriesStore.useSessionData(needsWordStages ? user : null)
  const wordStages = useMemo(() => {
    if (!needsWordStages) return undefined
    const stages = new Map<string, string>()
    for (const entry of vocabulary.data) {
      stages.set(wordKey(entry), entry.stage ?? '')
      if (entry.id) stages.set(entry.id, entry.stage ?? '')
    }
    return stages
  }, [needsWordStages, vocabulary.data])
  const cards = useMemo(() => {
    return new Map((view === 'manage' ? homework : []).map(item => {
      const tree = history.cards.has(item.id) ? api.tree : scene.tree
      const preview = tree ? previewHomeworkCard(tree, item) : null
      const current = tree && preview ? { ...preview, content: availableCourseContent(preview.step, preview.content, tree.today) } : null
      const summary = current ? homeworkCardSummary(current.content, current.date, plans, wordStages) : null
      return [item.id, { current, summary, hasTree: !!tree }] as const
    }))
  }, [api.tree, history.cards, homework, plans, wordStages, scene.tree, view])
  const preview = homework.find(item => item.id === previewId)
  const selected = preview ? cards.get(preview.id) : undefined
  const previewApi = preview && history.cards.has(preview.id) ? api : scene

  function describeNextCourseStart(item: Homework) {
    const source = history.cards.has(item.id) ? api : scene
    if (!source.tree) return source.isLoading ? '正在读取开课日期…' : '暂时无法读取开课日期。'
    const next = nextPeriodicCourseStart(source.tree, item)
    if (next?.date) {
      const start = new Date(next.date + 'T00:00:00Z')
      const date = start.toLocaleDateString('zh-CN', {
        timeZone: 'UTC', month: 'long', day: 'numeric',
        year: next.date.slice(0, 4) === source.tree.today.slice(0, 4) ? undefined : 'numeric',
      })
      const weekday = start.toLocaleDateString('zh-CN', { timeZone: 'UTC', weekday: 'short' })
      return `下一课将于 ${date}（${weekday}）开始。`
    }
    if (next?.currentCourses === 1) return '本期已是最后一课。'
    if (next && next.currentCourses > 1) return '剩余课程均已排入本期。'
    return '暂无后续课程排期。'
  }

  function renderPracticeSummary(item: Homework) {
    if (!item.enabled || item.subject === 'life') return null
    const { current, summary, hasTree } = cards.get(item.id) ?? {}
    const progress = current?.step?.periodic && periodicProgressLabel(current.step)
    if (!item.practice_binding) return progress ? <Text size="2">本期完成 {progress}</Text> : null
    const loading = history.cards.has(item.id) ? api.isLoading : scene.isLoading
    const status = !hasTree ? (loading ? '正在读取…' : '暂时无法读取') : !current ? '本期暂无排期'
      : current.blocked ? '等待上次作业完成' : current.content?.exhausted ? '已到清单末尾' : !summary ? '暂无练习内容' : null
    return <Flex direction="column" gap="1" minWidth="0">
      {progress && <Text as="p" size="2">本期完成 {progress}</Text>}
      <Text as="p" size="2" weight="bold">本期内容{!status && summary && summary.itemCount > 1 ? ` · 共 ${summary.itemCount} 项` : ''}</Text>
      {status ? <Text as="p" size="2" color="gray">{status}</Text> : <>
        {summary?.labels.slice(0, 2).map((label, index) =>
          <Text as="p" key={`${label}-${index}`} size="2" className="line-clamp-2 wrap-anywhere">{label}</Text>)}
        {summary?.wordGroups.map(({ scope, words }) => <Flex key={scope} direction="column" minWidth="0">
          <Text as="p" size="2" weight="bold" className="wrap-anywhere">{scope || '单词'}</Text>
          {!!words.length && <Text as="p" size="2" color="gray" className="wrap-anywhere">
            {words.slice(0, 3).join('、')}{words.length > 3 ? ` 等 ${words.length} 个词` : ''}
          </Text>}
        </Flex>)}
      </>}
    </Flex>
  }

  return (
    <HomeworkPage view={view} renderBoard={onAdd => user && (
      <HomeworkBoard key={user.id} account={user.id} homework={homework} scene={scene} onAdd={onAdd} />
    )} boardGuide={<HomeworkFieldGuide initialChapter="board" tree={scene.tree} />} boardNavigation={
      <Tooltip content="去生命树">
        <IconButton asChild size="2" variant="soft" color="green" radius="full" className="shrink-0 self-center">
          <Link href="/time-tree" aria-label="去生命树">
            <Image src="/icons/time-tree-launcher.png" alt="" width={24} height={24} />
          </Link>
        </IconButton>
      </Tooltip>
    } onPreview={item => setPreviewId(item.id)} renderPracticeSummary={renderPracticeSummary} describeNextCourseStart={describeNextCourseStart}>
      <HomeworkJournal />
      {preview && <HomeworkCardPreview key={preview.id} homework={preview} current={selected?.current ?? null}
        today={previewApi.tree?.today} wordGroups={selected?.summary?.wordGroups} loading={!selected?.hasTree && previewApi.isLoading}
        error={!selected?.hasTree && !previewApi.isLoading ? previewApi.message || '暂时无法读取本期内容。' : undefined}
        onRetry={previewApi.retry} onClose={() => setPreviewId(null)} />}
    </HomeworkPage>
  )
}
