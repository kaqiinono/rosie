'use client'

import { useEffect, useRef, useState, type RefObject } from 'react'
import ReadingSelectionToolbar, { type ReadingSelectionSentence } from './ReadingSelectionToolbar'
import { AppDialog, LearningIcon } from '@rosie/ui'
import { Button, IconButton } from '@rosie/ui/themes'
import type { StorySentenceAnchor } from '../../hooks/useStoryDifficultWords'
import { resolveGlossaryMatch, type GlossaryWord } from '../../utils/reading-data'
import { speakWord } from '../../utils/speak'
import { lookupStoryWord, type StoryDictionaryEntry, type StoryLookupLanguage } from '../../utils/story-dictionary'

type Props = {
  root: RefObject<HTMLDivElement | null>
  language: StoryLookupLanguage
  glossaries: ReadonlyMap<string, readonly GlossaryWord[]>
  onAddDifficultWord?: (sentence: StorySentenceAnchor, term: string) => Promise<boolean>
  onExcerpt?: (sentence: ReadingSelectionSentence, term: string) => Promise<boolean>
}

type LookupTerm = { term: string; chapterKey: string }
type Lookup = LookupTerm & (
  | { status: 'authored'; authored: GlossaryWord }
  | { status: 'found'; entry: StoryDictionaryEntry }
  | { status: 'loading' | 'missing' | 'error' }
)

function bodySentence(node: Node) {
  const element = node instanceof Element ? node : node.parentElement
  return element?.closest<HTMLElement>('[data-story-sentence="body"]')
}

function storySentence(range: Range, sourceKey: string) {
  const start = bodySentence(range.startContainer)
  if (start?.dataset.sentenceText && start === bodySentence(range.endContainer)) {
    return { sourceKey, index: Number(start.dataset.sentenceIndex), text: start.dataset.sentenceText }
  }
}

function pronounce(term: string, language: StoryLookupLanguage) {
  if (language === 'en') {
    speakWord(term)
  } else if (window.speechSynthesis) {
    const utterance = new SpeechSynthesisUtterance(term)
    utterance.lang = 'zh-CN'
    utterance.rate = 0.85
    window.speechSynthesis.cancel()
    window.speechSynthesis.speak(utterance)
  }
}

export default function StoryWordLookup({ root, language, glossaries, onAddDifficultWord, onExcerpt }: Props) {
  const [lookup, setLookup] = useState<Lookup | null>(null)
  const button = useRef<HTMLButtonElement>(null)
  const request = useRef<AbortController | null>(null)
  useEffect(() => () => {
    request.current?.abort()
    request.current = null
  }, [])

  function closeLookup() {
    request.current?.abort()
    request.current = null
    setLookup(null)
  }

  async function findWord({ term, chapterKey }: LookupTerm) {
    request.current?.abort()
    request.current = null
    const normalized = term.toLowerCase()
    const glossary = glossaries.get(chapterKey) ?? []
    const authored = glossary.find(({ word }) => word.toLowerCase() === normalized) ?? resolveGlossaryMatch(term, [...glossary])
    if (authored) {
      setLookup({ term, chapterKey, status: 'authored', authored })
      return
    }

    const controller = new AbortController()
    request.current = controller
    setLookup({ term, chapterKey, status: 'loading' })
    const timeout = window.setTimeout(() => controller.abort(), 6500)
    try {
      const entry = await lookupStoryWord(language, normalized, controller.signal)
      if (request.current !== controller) return
      setLookup(entry ? { term, chapterKey, status: 'found', entry } : { term, chapterKey, status: 'missing' })
    } catch {
      if (request.current === controller) setLookup({ term, chapterKey, status: 'error' })
    } finally {
      window.clearTimeout(timeout)
      if (request.current === controller) request.current = null
    }
  }

  return (
    <>
      <ReadingSelectionToolbar root={root} language={language} sentenceForRange={storySentence}
        saveLabel="加入难点词" lookupButtonRef={button}
        onExcerpt={onExcerpt}
        onLookUp={({ term, sourceKey }) => void findWord({ term, chapterKey: sourceKey })}
        onSave={onAddDifficultWord && (({ sourceKey, index, text }, term) =>
          onAddDifficultWord({ chapterKey: sourceKey, index, text }, term))} />
      {lookup && (
        <AppDialog title="查词" open returnFocusRef={button} onOpenChange={(open) => { if (!open) closeLookup() }}>
          <div className="space-y-4">
            <div className="flex items-center gap-2">
              <span className="text-2xl font-bold text-text-primary" lang={language === 'zh' ? 'zh-CN' : 'en'}>{lookup.term}</span>
              <IconButton type="button" size="3" variant="soft" aria-label={`朗读 ${lookup.term}`}
                onClick={() => pronounce(lookup.term, language)}>
                <LearningIcon name="readAloud" size={20} />
              </IconButton>
            </div>
            {lookup.status === 'authored' && (
              <div className="space-y-2">
                {lookup.authored.ipa && <p className="text-sm text-text-secondary">{lookup.authored.ipa}</p>}
                <p className="text-base leading-relaxed text-text-primary">{lookup.authored.meaningCn}</p>
                {lookup.authored.meaningEn && <p lang="en" className="text-base leading-relaxed text-text-secondary">{lookup.authored.meaningEn}</p>}
                <p className="text-sm text-text-secondary">来源 · 本章词注</p>
              </div>
            )}
            {lookup.status === 'loading' && <p role="status">正在查词…</p>}
            {lookup.status === 'missing' && <p role="status">词典里暂时没有这个词。试着只选一个词或字。</p>}
            {lookup.status === 'error' && (
              <div className="space-y-2">
                <p role="status">暂时连不上词典。</p>
                <Button type="button" variant="soft" onClick={() => void findWord(lookup)}>重试</Button>
              </div>
            )}
            {lookup.status === 'found' && (
              <div className="space-y-3">
                {lookup.entry.pronunciation && <p className="text-sm text-text-secondary">{lookup.entry.pronunciation}</p>}
                <ol className="ml-5 list-decimal space-y-2 text-base leading-relaxed text-text-primary" lang={language === 'zh' ? 'zh-Hant' : 'en'}>
                  {lookup.entry.definitions.map(({ text, partOfSpeech, pronunciation }, index) => (
                    <li key={`${index}:${text}`}>
                      {(pronunciation || partOfSpeech) && <span className="mr-2 text-sm text-text-secondary">{[pronunciation, partOfSpeech].filter(Boolean).join(' · ')}</span>}
                      {text}
                    </li>
                  ))}
                </ol>
                <a className="text-sm text-text-secondary underline" href={lookup.entry.sourceUrl} target="_blank" rel="noreferrer">
                  来源 · {lookup.entry.source}
                </a>
              </div>
            )}
          </div>
        </AppDialog>
      )}
    </>
  )
}
