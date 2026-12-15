'use client'

import Link from 'next/link'
import { useState } from 'react'
import type { WordEntry } from '@rosie/core'
import { StickerCard } from '@rosie/ui'
import { ReadingExercises } from './ReadingExercises'
import type { ReadingLearningSection } from '../../utils/reading-data'
import { resolveReadingWordRef } from '../../utils/reading-data'
import GuidedWriting from './GuidedWriting'
import ReadingGrammarSummary from './ReadingGrammarSummary'
import ReadingLessonVocabulary from './ReadingLessonVocabulary'
import { Button } from '@rosie/ui/themes'

interface Props {
  startWithWriting?: boolean
  explorer?: boolean
  houhaiLessonKey?: string
  sections: ReadingLearningSection[]
  vocab: WordEntry[]
  lessonWords: WordEntry[]
  unitWords: WordEntry[]
  defaultOpen: boolean
  onWordClick: (entry: WordEntry) => void
}

const TABS = [
  { id: 'vocabulary', label: '词汇', tone: 'bg-amber-50 ring-amber-200' },
  { id: 'grammar', label: '语法', tone: 'bg-violet-50 ring-violet-200' },
  { id: 'summary', label: '总结', tone: 'bg-sky-50 ring-sky-200' },
  { id: 'writing', label: '写作', tone: 'bg-rose-50 ring-rose-200' },
  { id: 'video', label: '视频', tone: 'bg-violet-50 ring-violet-200' },
  { id: 'review', label: '自评', tone: 'bg-emerald-50 ring-emerald-200' },
] as const

type TabId = (typeof TABS)[number]['id']

function sectionTab(section: ReadingLearningSection): TabId {
  if (section.type === 'grammar') return 'grammar'
  if (section.type === 'writing' || section.eyebrow === '写作准备') return 'writing'
  if (section.id === 'place-vocabulary') return 'vocabulary'
  if (section.id === 'before-you-watch' || section.id === 'while-you-watch') return 'video'
  if (section.id === 'vocabulary-review') return 'review'
  return 'summary'
}

export default function ReadingLearningSections({
  startWithWriting,
  explorer,
  houhaiLessonKey,
  sections,
  vocab,
  lessonWords,
  unitWords,
  defaultOpen,
  onWordClick,
}: Props) {
  const [open, setOpen] = useState(defaultOpen)
  const [selectedId, setSelectedId] = useState<TabId>(
    startWithWriting ? 'writing' : explorer ? 'summary' : 'vocabulary',
  )
  const tabs = TABS.map((tab) => ({
    ...tab,
    sections: sections.filter((section) => sectionTab(section) === tab.id),
  })).filter((tab) => tab.sections.length > 0 || (tab.id === 'vocabulary' && unitWords.length > 0))
  const activeId = tabs.find((tab) => tab.id === selectedId)?.id ?? tabs[0]?.id
  const tabColumns =
    tabs.length >= 4
      ? 'grid-cols-4'
      : tabs.length === 3
        ? 'grid-cols-3'
        : tabs.length === 2
          ? 'grid-cols-2'
          : 'grid-cols-1'

  if (tabs.length === 0) return null

  return (
    <StickerCard as="section" tone="white" size="none" elevation="sm" className="overflow-hidden">
      <button // native-ok: 整块可点击容器（内含多行内容），Radix Button 是 inline-flex 居中，不适用
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        className="flex w-full items-center justify-between bg-amber-100 px-5 py-4 text-left text-amber-950"
      >
        <span className="font-fredoka flex items-center gap-2.5 text-xl font-black">
          <span aria-hidden="true" className="h-5 w-1 rounded-full bg-amber-500" />
          {explorer ? '本课练习' : '本课总结与练习'}
        </span>
        <span aria-hidden="true" className="grid size-7 shrink-0 place-items-center rounded-full bg-amber-200 text-amber-900">
          <svg
            width="16"
            height="16"
            viewBox="0 0 16 16"
            fill="none"
            className={`motion-safe:transition-transform ${open ? 'rotate-180' : ''}`}
          >
            <path d="m3 5.5 5 5 5-5" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </span>
      </button>

      {open && (
        <div className="p-3 sm:p-4">
          <div
            role="tablist"
            aria-label="本课学习内容"
            className={`bg-surface-dim mb-3 grid gap-1.5 rounded-2xl p-1.5 sm:mb-4 sm:gap-2 sm:p-2 ${tabColumns}`}
          >
            {tabs.map((tab, index) => {
              const active = activeId === tab.id
              return (
                <Button
                  key={tab.id}
                  id={`reading-tab-${tab.id}`}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  aria-controls={`reading-panel-${tab.id}`}
                  tabIndex={active ? 0 : -1}
                  onClick={() => setSelectedId(tab.id)}
                  onKeyDown={(event) => {
                    let nextIndex: number | null = null
                    if (event.key === 'ArrowRight') nextIndex = (index + 1) % tabs.length
                    if (event.key === 'ArrowLeft')
                      nextIndex = (index - 1 + tabs.length) % tabs.length
                    if (event.key === 'Home') nextIndex = 0
                    if (event.key === 'End') nextIndex = tabs.length - 1
                    if (nextIndex === null) return
                    event.preventDefault()
                    const next = tabs[nextIndex]
                    setSelectedId(next.id)
                    document.getElementById(`reading-tab-${next.id}`)?.focus()
                  }}
                  variant={active ? 'solid' : 'soft'}
                  color={active ? 'orange' : 'gray'}
                  size="3"
                  className="sm:text-base"
                >
                  {explorer && tab.id === 'summary' ? '阅读' : tab.label}
                </Button>
              )
            })}
          </div>

          <div>
            {tabs.map((tab) => {
              const content = tab.sections.map((section) => (
                <section key={section.id}>
                  <div className="mb-4">
                    <div className="text-xs font-black tracking-[.16em] text-slate-500 uppercase">
                      {section.eyebrow}
                    </div>
                    <h2 className="font-fredoka mt-1 text-xl font-black text-slate-900 sm:text-2xl">
                      {section.title}
                    </h2>
                    {section.type === 'grammar' && houhaiLessonKey && (
                      <Button asChild size="2" color="violet" variant="soft" className="mt-2">
                        <Link href={`/english/grammar/houhai/${houhaiLessonKey}`}>到厚海语法复习</Link>
                      </Button>
                    )}
                    {section.type === 'exercises' && section.description && (
                      <p className="mt-1 text-sm leading-relaxed text-slate-600">
                        {section.description}
                      </p>
                    )}
                  </div>

                  {section.type === 'grammar' && (
                    <ReadingGrammarSummary
                      refs={section.grammarRefs}
                      summary={section.summary}
                      active={activeId === tab.id}
                    />
                  )}

                  {section.type === 'writing' ? (
                    <GuidedWriting section={section} lessonKey={houhaiLessonKey} />
                  ) : (
                    <div className={section.type === 'grammar' ? 'mt-5' : ''}>
                      {section.type === 'exercises' && section.wordRefs && (
                        <div className="mb-4 flex flex-wrap gap-2">
                          {section.wordRefs.map((ref) => {
                            const entry = resolveReadingWordRef(ref, vocab)
                            return (
                              <Button
                                key={`${ref.stage}-${ref.unit}-${ref.lesson}-${ref.word}`}
                                type="button"
                                disabled={!entry}
                                onClick={() => entry && onWordClick(entry)}
                                variant="outline"
                                color="gray"
                                size="1"
                              >
                                {ref.word}
                              </Button>
                            )
                          })}
                        </div>
                      )}
                      <ReadingExercises groups={section.groups} />
                    </div>
                  )}
                </section>
              ))
              return (
                <article
                  key={tab.id}
                  id={`reading-panel-${tab.id}`}
                  role="tabpanel"
                  aria-labelledby={`reading-tab-${tab.id}`}
                  hidden={activeId !== tab.id}
                  className={`space-y-5 rounded-3xl p-4 ring-1 sm:p-6 ${tab.tone}`}
                >
                  {tab.id === 'vocabulary' ? (
                    <ReadingLessonVocabulary
                      lessonWords={lessonWords}
                      unitWords={unitWords}
                      vocab={vocab}
                      hasTextbookExercises={tab.sections.length > 0}
                    >
                      {content}
                    </ReadingLessonVocabulary>
                  ) : content}
                </article>
              )
            })}
          </div>
        </div>
      )}
    </StickerCard>
  )
}
