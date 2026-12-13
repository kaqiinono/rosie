'use client'

import { redirect, useSearchParams } from 'next/navigation'
import { Suspense, useState } from 'react'
import { LearningIcon, PageShell, Search, StickerCard } from '@rosie/ui'
import { Badge, Button, SegmentedControl, Spinner, TextField } from '@rosie/ui/themes'
import {
  groupHouhaiGrammar, HOUHAI_GRAMMAR_PATH, houhaiLessons, searchHouhaiGrammar,
} from '../houhai-grammar'
import { HouhaiGrammarCards } from './HouhaiGrammarCards'
import { HouhaiGrammarLessonPage } from './HouhaiGrammarLessonPage'

interface Props {
  lessonKey?: string
}

function catalogSuffix(query: string, byTopic: boolean, titlesOnly: boolean) {
  const filters = new URLSearchParams()
  if (byTopic) filters.set('view', 'topic')
  if (query.trim()) filters.set('q', query.trim())
  if (titlesOnly) filters.set('mode', 'normal')
  return filters.size ? `?${filters}` : ''
}

function HouhaiGrammarBrowser({ lessonKey }: Props) {
  const params = useSearchParams()
  const [query, setQuery] = useState(params.get('q') ?? '')
  const byTopic = params.get('view') === 'topic'
  const titlesOnly = params.get('mode') === 'normal'
  const matches = searchHouhaiGrammar(query, titlesOnly ? 'normal' : 'advanced')
  const groups = groupHouhaiGrammar(matches, byTopic)
  const suffix = catalogSuffix(query, byTopic, titlesOnly)

  // 保留浏览器返回时的检索范围，不给每次输入新增一条历史记录。
  function changeFilters(text: string, topic = byTopic, onlyTitles = false) {
    setQuery(text)
    const next = catalogSuffix(text, topic, onlyTitles)
    window.history.replaceState(null, '', HOUHAI_GRAMMAR_PATH + next)
  }

  if (lessonKey) {
    const lesson = houhaiLessons.find(({ passage }) => passage.key === lessonKey)
    if (!lesson) redirect(HOUHAI_GRAMMAR_PATH)
    const requestedTopic = params.get('topic')
    const group = groups.find(([label, items]) =>
      (!requestedTopic || label === requestedTopic) &&
      items.some(({ passage }) => passage.key === lessonKey),
    )
    const sequence = byTopic ? group?.[1] ?? [] : matches
    const index = sequence.findIndex(({ passage }) => passage.key === lessonKey)
    return (
      <HouhaiGrammarLessonPage
        key={lessonKey}
        lesson={lesson}
        previous={sequence[index - 1]}
        next={index >= 0 ? sequence[index + 1] : undefined}
        suffix={suffix}
        topic={byTopic ? group?.[0] : undefined}
      />
    )
  }

  return (
    <PageShell
      title="厚海语法"
      subtitle={`共 ${houhaiLessons.length} 课`}
      backHref="/english/grammar"
      backLabel="返回语法书架"
      icon={<LearningIcon name="focus" size={32} />}
      showAccount
    >
      <div className="space-y-6">
        <StickerCard tone="mint" className="space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <SegmentedControl.Root
              aria-label="厚海语法目录分组"
              value={byTopic ? 'topic' : 'course'}
              onValueChange={(value) => changeFilters(query, value === 'topic', titlesOnly)}
              radius="full"
              size="3"
            >
              <SegmentedControl.Item value="course">按课次</SegmentedControl.Item>
              <SegmentedControl.Item value="topic">按知识点</SegmentedControl.Item>
            </SegmentedControl.Root>
            <TextField.Root
              type="search"
              aria-label="搜索厚海语法"
              placeholder={titlesOnly ? '搜索课次或语法标题' : '搜课次、知识点或例句，如 U2L1、完成时'}
              value={query}
              onChange={(event) => changeFilters(event.target.value)}
              size="3"
              radius="full"
              color="jade"
              className="min-w-0 sm:flex-1"
            >
              <TextField.Slot><Search size={18} aria-hidden /></TextField.Slot>
            </TextField.Root>
          </div>
          {query.trim() && (
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <span role="status">找到 {matches.length} 课</span>
              {titlesOnly && (
                <Button onClick={() => changeFilters(query)} color="jade" variant="soft">
                  也搜讲解和例句
                </Button>
              )}
              <Button onClick={() => changeFilters('')} color="gray" variant="soft">
                清空搜索
              </Button>
            </div>
          )}
          {groups.length > 1 && (
            <nav aria-label="跳到语法分组" className="flex flex-wrap gap-2">
              {groups.map(([label], index) => (
                <Button key={label} asChild color="jade" variant="soft" radius="full">
                  <a href={`#group-${index}`}>{label}</a>
                </Button>
              ))}
            </nav>
          )}
        </StickerCard>
        {groups.map(([label, lessons], index) => (
          <section key={label} id={`group-${index}`} className="scroll-mt-20">
            <h2 className="mb-3 flex items-center gap-2 text-xl font-black text-emerald-950">
              {label}
              <Badge color="jade" radius="full">{lessons.length} 课</Badge>
            </h2>
            <HouhaiGrammarCards
              lessons={lessons}
              suffix={byTopic ? `${suffix}&topic=${encodeURIComponent(label)}` : suffix}
            />
          </section>
        ))}
        {!matches.length && (
          <StickerCard role="status" className="text-center">
            {query.trim() ? '没有找到相关课程，试试更短的关键词。' : '厚海语法正在准备中。'}
          </StickerCard>
        )}
      </div>
    </PageShell>
  )
}

export default function HouhaiGrammarPage(props: Props) {
  return (
    <Suspense fallback={<Spinner aria-label="正在打开厚海语法" />}>
      <HouhaiGrammarBrowser {...props} />
    </Suspense>
  )
}
