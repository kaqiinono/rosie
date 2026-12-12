'use client'

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { withAbortTimeout } from '@rosie/core'
import { StickerCard, Trash2 } from '@rosie/ui'
import { Button, Badge, IconButton } from '@rosie/ui/themes'
import type { StorySentenceAnchor } from '../../hooks/useStoryDifficultWords'
import { useHardWordDefinition } from '../../hooks/useHardWordDefinition'
import { buildGlossaryRegex, resolveGlossaryMatch, type GlossaryWord } from '../../utils/reading-data'
import { lookupStoryCardWord, type StoryCardDefinition } from '../../utils/story-dictionary'
import type { StorySentence } from '../../utils/story-types'

type WordSentence = StorySentence & { personalTerms: string[] }
type WordEntry = { term: string; form: string; glossary?: GlossaryWord; savedTerm?: string }

type Props = {
  chapterKey?: string
  activeSentenceIndex?: number
  sentences: WordSentence[]
  glossary: GlossaryWord[]
  language: 'en' | 'zh'
  sideBySide: boolean
  focusOnOpen: boolean
  loading: boolean
  failed: boolean
  onRemoveWord?: (sentence: StorySentenceAnchor, term: string) => Promise<boolean>
  onLocateWord: (sentenceId: string, form: string) => void
  onClose: () => void
}

function getEntries({ text, personalTerms }: WordSentence, glossary: GlossaryWord[], language: Props['language'], matcher: RegExp | null) {
  const entries = new Map<string, WordEntry>()
  if (language === 'en') {
    for (const match of (matcher ? text.match(matcher) : null) ?? []) {
      const entry = resolveGlossaryMatch(match, glossary)
      if (entry && !entries.has(entry.word.toLowerCase())) {
        entries.set(entry.word.toLowerCase(), { term: entry.word, form: match, glossary: entry })
      }
    }
  } else {
    for (const entry of glossary) {
      const form = [entry.word, ...(entry.matchForms ?? [])].find((candidate) => candidate && text.includes(candidate))
      if (form) entries.set(entry.word, { term: entry.word, form, glossary: entry })
    }
  }
  for (const term of personalTerms) {
    const key = term.toLowerCase()
    const entry = entries.get(key)
    entries.set(key, { ...(entry ?? { term, form: term }), savedTerm: term })
  }
  return [...entries.values()]
}

function escapeRegExp(text: string) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function GroupSentence({ text, forms, language }: { text: string; forms: string[]; language: Props['language'] }) {
  const unique = [...new Set(forms.filter(Boolean))].sort((a, b) => b.length - a.length)
  const pattern = unique.length ? new RegExp(`(${unique.map(escapeRegExp).join('|')})`, 'gi') : null
  const parts = pattern ? text.split(pattern) : [text]
  return (
    <p lang={language === 'zh' ? 'zh-CN' : 'en'}
      className="mb-1.5 break-words whitespace-pre-line px-1 text-sm leading-relaxed text-text-secondary">
      {parts.map((part, index) => pattern && index % 2 === 1
        ? <strong key={index} className="font-bold text-text-primary">{part}</strong>
        : part)}
    </p>
  )
}

function WordCard({ entry, language, current, onLocate, onRemove }: {
  entry: WordEntry; language: Props['language']; current: boolean; onLocate: () => void; onRemove?: () => Promise<boolean>
}) {
  const { term, savedTerm, glossary } = entry
  const personal = Boolean(savedTerm)
  const card = useRef<HTMLLIElement>(null)
  const [visibleTerm, setVisibleTerm] = useState<string>()
  const english = useHardWordDefinition(term, personal && language === 'en' && visibleTerm === term)
  const [lookup, setLookup] = useState<StoryCardDefinition | null>()
  const [removal, setRemoval] = useState<'idle' | 'pending' | 'error'>('idle')
  useEffect(() => {
    if (!personal || !card.current) return
    const controller = new AbortController()
    const observer = new IntersectionObserver(([visible]) => {
      if (!visible?.isIntersecting) return
      observer.disconnect()
      if (language === 'en') {
        setVisibleTerm(term)
        return
      }
      void withAbortTimeout(controller.signal, 14_000, (signal) => lookupStoryCardWord(language, term, signal))
        .then((definition) => { if (!controller.signal.aborted) setLookup(definition) },
          () => { if (!controller.signal.aborted) setLookup(null) })
    })
    observer.observe(card.current)
    return () => { observer.disconnect(); controller.abort() }
  }, [language, personal, term])

  async function remove() {
    if (!onRemove || removal === 'pending') return
    setRemoval('pending')
    const removed = await onRemove().catch(() => false)
    setRemoval(removed ? 'idle' : 'error')
  }

  const lang = language === 'zh' ? 'zh-CN' : 'en'
  const detail = !personal ? undefined : language === 'zh' ? lookup
    : english.definition ?? (english.error ? null : undefined)
  const pronunciation = [glossary?.ipa || detail?.ipa, detail?.partOfSpeech].filter(Boolean).join(' · ')
  const meaningCn = glossary?.meaningCn || detail?.meaningCn
  const meaningEn = glossary?.meaningEn || detail?.meaningEn
  return (
    <li ref={card}>
      <StickerCard tone={current ? 'accent' : 'white'} variant={current ? 'outlined' : 'soft'} elevation="flat" radius="md" size="sm" className="relative space-y-1 break-words">
        <div className="flex items-start gap-1">
          <Button type="button" size="2" variant="ghost" color="orange" className="static m-0 min-h-9 min-w-0 flex-1 justify-start text-left after:absolute after:inset-0"
            onClick={onLocate} title="定位到正文" aria-label={`${term}，定位到正文`}>
            <span lang={lang} className="min-w-0 whitespace-normal break-words text-base font-bold text-text-primary">{term}</span>
          </Button>
          {onRemove && <IconButton type="button" size="2" variant="ghost" color="gray" className="relative z-10 m-0 min-h-11 min-w-11 shrink-0"
            aria-label={`从难词本移除 ${term}`} title="从难词本移除" disabled={removal === 'pending'}
            aria-busy={removal === 'pending'} onClick={() => void remove()}>
            <Trash2 aria-hidden size={16} />
          </IconButton>}
        </div>
        {removal === 'error' && <p role="alert" className="text-sm text-rose-700">移除失败，请重试。</p>}
        {pronunciation && <p className="text-sm text-text-secondary">{pronunciation}</p>}
        {detail?.generated && (!glossary?.meaningCn || !glossary?.meaningEn) && (
          <Badge variant="soft" color="gray" size="1" radius="full">AI 释义</Badge>
        )}
        {meaningCn && <p lang="zh-CN" className="text-sm text-text-primary">{meaningCn}</p>}
        {meaningEn && <p lang="en" className="text-sm text-text-secondary">{meaningEn}</p>}
        {personal && detail === undefined && !meaningCn && <p className="text-sm text-text-secondary">正在查词…</p>}
        {personal && detail !== undefined && !meaningCn && <p className="text-sm text-text-secondary">暂无中文释义</p>}
      </StickerCard>
    </li>
  )
}

function scrollWordGroup(area: HTMLDivElement, target: HTMLLIElement, center: boolean, behavior: ScrollBehavior) {
  const group = target.getBoundingClientRect()
  const offset = center ? Math.max(0, (area.clientHeight - group.height) / 2) : 0
  area.scrollTo({ top: group.top - area.getBoundingClientRect().top + area.scrollTop - offset, behavior })
}

export default function StoryDifficultWordsPanel({ chapterKey, activeSentenceIndex, sentences, glossary, language, sideBySide, focusOnOpen, loading, failed, onRemoveWord, onLocateWord, onClose }: Props) {
  const closeButton = useRef<HTMLButtonElement>(null)
  const scrollArea = useRef<HTMLDivElement>(null)
  const listRef = useRef<HTMLOListElement>(null)
  const targetRef = useRef<HTMLLIElement>(null)
  const previousChapter = useRef<string | undefined>(undefined)
  const groups = useMemo(() => {
    const matcher = language === 'en' ? buildGlossaryRegex(glossary) : null
    return sentences.map((sentence) => ({ ...sentence, entries: getEntries(sentence, glossary, language, matcher) }))
      .filter(({ entries }) => entries.length > 0)
  }, [glossary, language, sentences])
  const lastGroupId = groups.at(-1)?.id
  const firstMatch = groups.find(({ index }) => index >= (activeSentenceIndex ?? 0))
  const targetId = firstMatch?.id ?? lastGroupId

  useEffect(() => {
    if (focusOnOpen) closeButton.current?.focus({ preventScroll: sideBySide })
  }, [focusOnOpen, sideBySide])

  useLayoutEffect(() => {
    const area = scrollArea.current
    const target = targetRef.current
    if (!area || !target) return
    const behavior = previousChapter.current === chapterKey ? 'auto' : 'instant'
    previousChapter.current = chapterKey
    scrollWordGroup(area, target, sideBySide, behavior)
  }, [activeSentenceIndex, chapterKey, groups, sideBySide, targetId])

  useLayoutEffect(() => {
    const area = scrollArea.current
    const list = listRef.current
    const target = targetRef.current
    if (!sideBySide || !area || !list || !target) return
    let targetHeight = target.offsetHeight
    let listHeight = list.offsetHeight
    let viewportHeight = area.clientHeight
    const observer = new ResizeObserver(() => {
      if (targetHeight === target.offsetHeight && listHeight === list.offsetHeight && viewportHeight === area.clientHeight) return
      targetHeight = target.offsetHeight
      listHeight = list.offsetHeight
      viewportHeight = area.clientHeight
      scrollWordGroup(area, target, true, 'instant')
    })
    observer.observe(target)
    observer.observe(list)
    observer.observe(area)
    return () => observer.disconnect()
  }, [sideBySide, targetId])

  return (
    <StickerCard as="aside" id="story-sentence-difficult-words" aria-labelledby="story-sentence-difficult-words-title"
      size="sm" tone="paper" elevation="sm"
      className={sideBySide
        ? 'story-reader-words flex min-h-0 min-w-0 flex-col'
        : 'my-4 flex min-w-0 max-h-[min(22rem,48dvh)] flex-col'}
      onKeyDown={(event) => { if (event.key === 'Escape') onClose() }}>
      <header className="mb-2 flex shrink-0 items-center justify-between gap-2">
        <h2 id="story-sentence-difficult-words-title" className="font-bold text-text-primary">逐句难词</h2>
        <Button ref={closeButton} type="button" size="2" variant="ghost" color="gray" className="min-h-11" onClick={onClose}>收起</Button>
      </header>
      {loading && <p role="status" className="mb-2 shrink-0 text-sm text-text-secondary">正在读取个人难点词…</p>}
      {failed && <p role="status" className="mb-2 shrink-0 text-sm text-text-secondary">个人难点词读取失败。</p>}
      {!groups.length && !loading && !failed && (
        <p className="text-sm text-text-secondary">本章暂无难点词。选中正文里的词或短语即可添加。</p>
      )}
      {groups.length > 0 && (
        <div ref={scrollArea} role="region" aria-label="按句排列的难点词" tabIndex={0}
          className={`min-h-0 overflow-y-auto overscroll-contain pr-3 motion-safe:scroll-smooth [overflow-anchor:none] [scrollbar-gutter:stable] ${sideBySide ? 'flex-1' : ''}`}>
          <ol ref={listRef} className="space-y-3">
            {groups.map(({ id, index, text, entries }) => {
              const current = index === activeSentenceIndex
              return (
                <li key={id} ref={id === targetId ? targetRef : undefined} aria-current={current ? 'step' : undefined}>
                  <GroupSentence text={text} forms={entries.map(({ form }) => form)} language={language} />
                  <ul className="space-y-2">
                    {entries.map((entry) => {
                      const { savedTerm } = entry
                      return <WordCard key={entry.term} entry={entry} language={language} current={current}
                        onLocate={() => onLocateWord(id, entry.form)}
                        onRemove={chapterKey && savedTerm && onRemoveWord
                          ? () => onRemoveWord({ chapterKey, index, text }, savedTerm) : undefined} />
                    })}
                  </ul>
                </li>
              )
            })}
          </ol>
        </div>
      )}
    </StickerCard>
  )
}
