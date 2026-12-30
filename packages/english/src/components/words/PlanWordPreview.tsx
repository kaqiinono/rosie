'use client'

import { memo, useMemo } from 'react'
import type { WordEntry } from '@rosie/core'
import { Button, Flex, Spinner, Text } from '@rosie/ui/themes'
import { initialPlanProgress, planLevelKey, type PlanLevelMap } from '../../utils/planQuestionPairs'
import PlanWordList from './PlanWordList'

type Props = {
  words: ReadonlyMap<string, WordEntry>
  isPreview?: (entry: WordEntry) => boolean
  levels: PlanLevelMap | null | undefined
  retry: () => void
  inDrawer?: boolean
}

export default memo(function PlanWordPreview({ words, isPreview, levels, retry, inDrawer }: Props) {
  const groups = useMemo(() => {
    const items = Array.from(words, ([key, entry]) => {
      const stage = levels ? levels.get(planLevelKey(entry)) ?? initialPlanProgress() : undefined
      const kind = isPreview?.(entry) ? 'preview' : 'consolidate'
      return { key, entry, stage, kind, met: !!stage?.mastered } as const
    })
    return [
      { items: items.filter(item => item.kind === 'consolidate') },
      { items: items.filter(item => item.kind === 'preview') },
    ]
  }, [words, isPreview, levels])

  if (!words.size) return null
  return (
    <section aria-label="计划内单词" className={inDrawer ? undefined : 'mx-auto w-full max-w-[800px] px-4 pt-3'}>
      {groups.every(group => group.items.length > 0) && (
        <Text as="p" size="2" weight="bold" mb="2" aria-live="polite">计划内单词 · {words.size} 词</Text>
      )}
      {levels === undefined && (
        <Flex align="center" gap="1" role="status">
          <Spinner size="1" /><Text size="1" color="gray">正在读取等级…</Text>
        </Flex>
      )}
      {levels === null && (
        <Flex align="center" gap="2" wrap="wrap">
          <Text role="alert" size="2" color="orange">暂时无法读取单词等级</Text>
          <Button type="button" size="1" variant="soft" onClick={retry}>重试</Button>
        </Flex>
      )}
      <div className={inDrawer ? 'py-1' : 'max-h-[min(40dvh,22rem)] overflow-y-auto p-1'}>
        <PlanWordList groups={groups} batchSize={48} />
      </div>
    </section>
  )
})
