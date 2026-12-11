'use client'

import { useMemo } from 'react'
import { useAuth } from '@rosie/core'
import { englishWeeklyPlansStore } from '@rosie/english/hooks/useWeeklyPlan'
import { wordEntriesStore } from '@rosie/english/hooks/useWordData'
import { planWordIndex, planWordLegacyKey } from '@rosie/english/utils/english-helpers'
import { Button, Flex, Heading, Text } from '@rosie/ui/themes'
import { weeklyPlanForDate } from './weeklyPlanPractice'

export default function DailyHomeworkWordList({ date }: { date: string }) {
  const { user } = useAuth()
  const plans = englishWeeklyPlansStore.useSessionData(user)
  const plan = weeklyPlanForDate(plans.data, date)
  const day = plan?.days.find(item => item.date === date)
  const vocabulary = wordEntriesStore.useSessionData(day?.newWordKeys.length ? user : null)
  const byKey = useMemo(() => planWordIndex(plan ?? {}, vocabulary.data), [plan, vocabulary.data])

  if (!user) return null
  if (plans.isLoading) return <Text size="2" role="status">正在读取当日新词…</Text>
  if (plans.error || vocabulary.error) {
    const store = plans.error ? englishWeeklyPlansStore : wordEntriesStore
    return <Flex align="center" gap="2">
      <Text size="2" role="alert">暂时无法读取{plans.error ? '单词计划' : '词库'}。</Text>
      <Button type="button" size="1" variant="soft"
        onClick={() => void store.refreshInBackground(user.id).catch(() => { /* The store shows the error above. */ })}>重试</Button>
    </Flex>
  }
  if (!plan || !day?.newWordKeys.length) return <Text size="2">这一天没有安排新词。</Text>

  const keys = [...new Set(day.newWordKeys)]
  return <Flex direction="column" gap="1" minWidth="0">
    <Heading as="h4" size="3">{plan.practice ? '当日单词' : '当日新词'} · {keys.length} 个</Heading>
    {vocabulary.isLoading && <Text size="2" color="gray" role="status">正在读取释义…</Text>}
    <ul aria-label={plan.practice ? '当日单词' : '当日新词'} className="m-0 max-h-[45dvh] list-none divide-y divide-kid-line overflow-y-auto p-0">
      {keys.map(key => {
        const word = byKey.get(key) ?? byKey.get(`${plan.unit}::${plan.lesson}::${key}`)
        const spelling = word?.word ?? (planWordLegacyKey(key).split('::').slice(2).join('::') || key)
        return <li key={key} className="min-w-0 space-y-1 py-3 break-words">
          <Flex align="baseline" gap="2" wrap="wrap">
            <Text lang="en" size="4" weight="bold">{spelling}</Text>
            {word && (plan.dailySelection?.stages.length ?? 0) > 1 &&
              <Text size="2" color="gray">{[word.stage || '未分词库', word.unit, word.lesson].filter(Boolean).join(' · ')}</Text>}
            {plan.practice && <Text size="2" color="gray">{plan.wordKinds?.[key] === 'preview' ? '预习' : '必做'}</Text>}
            {word?.ipa && <Text size="2" color="gray">{word.ipa}</Text>}
          </Flex>
          {word?.explanation && <Text as="p" lang="en" size="4" weight="medium">{word.explanation}</Text>}
          {word?.chineseDef && <Text as="p" lang="zh-CN" size="2" color="gray">{word.chineseDef}</Text>}
          {word?.example && <Text as="p" size="3"><Text size="2" color="gray">例句 </Text><span lang="en">{word.example}</span></Text>}
        </li>
      })}
    </ul>
  </Flex>
}
