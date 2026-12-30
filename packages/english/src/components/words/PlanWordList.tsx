'use client'

import { useState } from 'react'
import type { EnglishPlanPair } from '@rosie/core'
import { Button, Popover, SegmentedControl, Table, Text } from '@rosie/ui/themes'
import { lessonChipTag, type DailySessionWord } from '../../utils/english-helpers'

type Item = DailySessionWord & {
  key: string
  stage?: Pick<EnglishPlanPair, 'level' | 'mastered'>
  icon?: string
}

type WordGroup = { items: Item[]; questions?: number }

function LevelMark({ stage, icon }: Pick<Item, 'stage' | 'icon'>) {
  if (stage?.level === 0 || (!stage && !icon)) return null
  if (!stage || stage.mastered) {
    return <span aria-hidden="true" className="absolute -right-1.5 bottom-0.5 text-[11px] leading-none">
      {stage?.mastered ? '✓' : icon}
    </span>
  }
  return (
    <span aria-hidden="true" className="absolute bottom-1 left-1/2 flex -translate-x-1/2 gap-0.5">
      {[1, 2, 3, 4, 5].map(tick => (
        <span key={tick} className={`h-[3px] w-1 rounded-full bg-current ${tick > stage.level ? 'opacity-20' : ''}`} />
      ))}
    </span>
  )
}

export default function PlanWordList({ groups, batchSize }: { groups: WordGroup[]; batchSize?: number }) {
  const [view, setView] = useState<'levels' | 'details'>('levels')
  const [batches, setBatches] = useState({ consolidate: 1, preview: 1 })
  const visible = groups.filter(group => group.items.length)
  if (!visible.length) return null
  const firstBook = visible[0].items[0].entry.stage
  const multiBook = visible.some(group => group.items.some(item => item.entry.stage !== firstBook))

  return visible.map(({ items, questions }, index) => {
    const kind = items[0].kind
    const preview = kind === 'preview'
    const title = preview ? '预习' : '必记'
    const shown = batchSize ? items.slice(0, batchSize * batches[kind]) : items
    const rows = shown.map(item => {
      const { entry, stage, met, icon } = item
      const lesson = [multiBook && entry.stage, lessonChipTag(entry.unit, entry.lesson)].filter(Boolean).join(' ')
      const level = !stage ? icon : stage.level === 0 ? undefined : stage.mastered ? '已达标' : `Lv${stage.level}`
      const passed = stage ? stage.mastered : !preview && met
      const color = passed ? 'green' : preview ? 'orange' : 'blue'
      return { item, level, lesson, color } as const
    })
    return (
      <section key={title} className="mb-3" aria-label={`${title}词`}>
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <Text size="2" weight="bold" color={preview ? 'orange' : 'blue'}>
            {title} · {items.length} 词{questions !== undefined && ` · ${questions} 题`}
          </Text>
          {index === 0 && (
            <SegmentedControl.Root size="2" aria-label="词表展示方式" value={view}
              onValueChange={value => { if (value === 'levels' || value === 'details') setView(value) }}>
              <SegmentedControl.Item value="levels">等级</SegmentedControl.Item>
              <SegmentedControl.Item value="details">明细</SegmentedControl.Item>
            </SegmentedControl.Root>
          )}
        </div>
        {view === 'levels' ? (
          <div className="flex flex-wrap gap-1.5">
            {rows.map(({ item, level, lesson, color }) => {
              const info = [level, lesson].filter(Boolean).join(' · ') || '暂无等级和课次'
              return (
                <Popover.Root key={item.key}>
                  <Popover.Trigger>
                    <Button type="button" color={color} size="2" variant="soft" radius="large"
                      className="h-auto min-w-10 max-w-full" aria-label={`${item.entry.word}，${info}`}>
                      <span className="relative min-h-10 min-w-0 pt-2 pb-3">
                        <span lang="en" className="block wrap-anywhere whitespace-normal">{item.entry.word}</span>
                        <LevelMark stage={item.stage} icon={item.icon} />
                      </span>
                    </Button>
                  </Popover.Trigger>
                  <Popover.Content side="top" align="center" size="1" aria-label={`${item.entry.word} 的等级和课次`}>
                    <Text size="2" weight="medium">{info}</Text>
                  </Popover.Content>
                </Popover.Root>
              )
            })}
          </div>
        ) : (
          <Table.Root size="1" layout="fixed">
            <Table.Header>
              <Table.Row>
                <Table.ColumnHeaderCell>单词</Table.ColumnHeaderCell>
                <Table.ColumnHeaderCell width="4rem" justify="center">等级</Table.ColumnHeaderCell>
                <Table.ColumnHeaderCell width="4.5rem" justify="end">课次</Table.ColumnHeaderCell>
              </Table.Row>
            </Table.Header>
            <Table.Body>
              {rows.map(({ item, level, lesson, color }) => (
                <Table.Row key={item.key} align="center">
                  <Table.RowHeaderCell>
                    <Text lang="en" color={color} weight="medium" className="wrap-anywhere">{item.entry.word}</Text>
                  </Table.RowHeaderCell>
                  <Table.Cell justify="center">{level || '—'}</Table.Cell>
                  <Table.Cell justify="end"><span className="wrap-anywhere">{lesson || '—'}</span></Table.Cell>
                </Table.Row>
              ))}
            </Table.Body>
          </Table.Root>
        )}
        {shown.length < items.length && (
          <div className="mt-2 flex justify-center">
            <Button type="button" size="2" color="gray" variant="soft"
              onClick={() => setBatches(prev => ({ ...prev, [kind]: prev[kind] + 1 }))}>
              查看更多{title}词（剩余 {items.length - shown.length} 词）
            </Button>
          </div>
        )}
      </section>
    )
  })
}
