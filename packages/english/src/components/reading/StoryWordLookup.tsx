'use client'

import { useCallback, useEffect, useRef, useState, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import { AppDialog, BookOpen, LearningIcon } from '@rosie/ui'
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
}

type LookupTerm = { term: string; chapterKey: string }
type SelectedTerm = LookupTerm & {
  top: number; left: number; width: number; portal: HTMLElement; canLookUp: boolean; sentence?: StorySentenceAnchor
}
type Lookup = LookupTerm & (
  | { status: 'authored'; authored: GlossaryWord }
  | { status: 'found'; entry: StoryDictionaryEntry }
  | { status: 'loading' | 'missing' | 'error' }
)

const lookupButtonHeight = 44
const lookupButtonGap = 8

function bodySentence(node: Node) {
  const element = node instanceof Element ? node : node.parentElement
  return element?.closest<HTMLElement>('[data-story-sentence="body"]')
}

function readSelection(root: HTMLDivElement | null, language: StoryLookupLanguage, canAdd: boolean): SelectedTerm | null {
  const selection = window.getSelection()
  if (!root || !selection?.rangeCount || selection.isCollapsed) return null
  const range = selection.getRangeAt(0)
  const ancestor = range.commonAncestorContainer
  const element = ancestor instanceof Element ? ancestor : ancestor.parentElement
  const article = element?.closest<HTMLElement>('article[data-story-dictionary-chapter]')
  const chapterKey = article?.dataset.storyDictionaryChapter
  if (!article || !chapterKey || !root.contains(article)) return null
  if (element?.closest('rt, rp')) return null
  const content = range.cloneContents()
  content.querySelectorAll('rt, rp, [aria-hidden="true"]').forEach((annotation) => annotation.remove())
  const term = (content.textContent ?? '').normalize('NFKC').replace(/’/g, "'")
    .replace(/[‐‑–]/g, '-').replace(/\s+/g, ' ').replace(/^[\s\p{P}]+|[\s\p{P}]+$/gu, '')
  const canLookUp = language === 'zh' ? [...term].length <= 16 && /^\p{Script=Han}+(?:[·・]\p{Script=Han}+)*$/u.test(term)
    : term.length <= 48 && /^[a-z]+(?:[' -][a-z]+)*$/i.test(term)
  const start = bodySentence(range.startContainer)
  const canSave = canAdd && [...term].length <= 48 && /^[\p{L}\p{N}][\p{L}\p{N}\p{M}\p{P} ]*$/u.test(term)
  const sentence = canSave && start?.dataset.sentenceText && start === bodySentence(range.endContainer)
    ? { chapterKey, index: Number(start.dataset.sentenceIndex), text: start.dataset.sentenceText }
    : undefined
  if (!canLookUp && !sentence) return null
  const rect = range.getBoundingClientRect()
  const viewport = window.visualViewport
  const passage = root.getBoundingClientRect()
  const screenTop = viewport?.offsetTop ?? 0
  const screenLeft = viewport?.offsetLeft ?? 0
  const viewportTop = Math.max(screenTop, passage.top)
  const viewportLeft = Math.max(screenLeft, passage.left)
  const viewportBottom = Math.min(screenTop + (viewport?.height ?? window.innerHeight), passage.bottom)
  const viewportRight = Math.min(screenLeft + (viewport?.width ?? window.innerWidth), passage.right)
  if (!rect.height || rect.bottom <= viewportTop || rect.top >= viewportBottom) return null
  const above = rect.top - lookupButtonHeight - lookupButtonGap
  const below = rect.bottom + lookupButtonGap
  const width = sentence ? (canLookUp ? 216 : 128) : 88
  const inset = width / 2 + lookupButtonGap
  const minTop = viewportTop + lookupButtonGap
  const maxTop = viewportBottom - lookupButtonHeight - lookupButtonGap
  if (maxTop < minTop || viewportRight - viewportLeft < width + 2 * lookupButtonGap) return null
  return {
    term, chapterKey, sentence, width, canLookUp,
    top: above >= minTop ? above : Math.min(below, maxTop),
    left: Math.max(viewportLeft + inset, Math.min(viewportRight - inset, (rect.left + rect.right) / 2)),
    portal: article.closest<HTMLElement>('.radix-themes') ?? document.body,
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

export default function StoryWordLookup({ root, language, glossaries, onAddDifficultWord }: Props) {
  const [selection, setSelection] = useState<SelectedTerm | null>(null)
  const [lookup, setLookup] = useState<Lookup | null>(null)
  const [saveState, setSaveState] = useState<{ key: string; status: 'saving' | 'saved' | 'error' } | null>(null)
  const selectionActions = useRef<HTMLDivElement>(null)
  const button = useRef<HTMLButtonElement>(null)
  const request = useRef<AbortController | null>(null)
  const hasSelection = selection !== null
  const canAdd = Boolean(onAddDifficultWord)
  const selectionKey = selection?.sentence ? `${selection.chapterKey}:${selection.sentence.index}:${selection.term}` : null
  const saveStatus = saveState && saveState.key === selectionKey ? saveState.status : null

  const updateSelection = useCallback(() => {
    const next = readSelection(root.current, language, canAdd)
    if (!next && selectionActions.current?.contains(document.activeElement)) return
    setSelection((current) => {
      if (next?.term === current?.term && next?.chapterKey === current?.chapterKey
        && next?.sentence?.index === current?.sentence?.index && next?.width === current?.width
        && next?.top === current?.top && next?.left === current?.left && next?.portal === current?.portal) return current
      return next
    })
  }, [root, language, canAdd])

  useEffect(() => {
    document.addEventListener('selectionchange', updateSelection)
    return () => document.removeEventListener('selectionchange', updateSelection)
  }, [updateSelection])

  useEffect(() => {
    if (!hasSelection) return
    const viewport = window.visualViewport
    window.addEventListener('scroll', updateSelection, { capture: true, passive: true })
    window.addEventListener('resize', updateSelection)
    viewport?.addEventListener('resize', updateSelection)
    viewport?.addEventListener('scroll', updateSelection)
    return () => {
      window.removeEventListener('scroll', updateSelection, true)
      window.removeEventListener('resize', updateSelection)
      viewport?.removeEventListener('resize', updateSelection)
      viewport?.removeEventListener('scroll', updateSelection)
    }
  }, [hasSelection, updateSelection])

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

  async function saveSelectedWord() {
    if (!selection?.sentence || !selectionKey || !onAddDifficultWord) return
    const key = selectionKey
    setSaveState({ key, status: 'saving' })
    const saved = await onAddDifficultWord(selection.sentence, selection.term).catch(() => false)
    setSaveState((current) => current?.key === key ? { key, status: saved ? 'saved' : 'error' } : current)
  }

  return (
    <>
      {selection && createPortal(
        <div ref={selectionActions} className="fixed z-50 -translate-x-1/2" style={{
          top: selection.top, left: selection.left, width: selection.width,
        }} onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) updateSelection() }}>
          <div className="flex gap-2">
            {selection.canLookUp && <Button ref={button} className="min-h-11 flex-1" type="button" size="2" color="amber" variant="surface" radius="full"
              aria-haspopup="dialog" aria-label={`查词 ${selection.term}`}
              onPointerDown={(event) => event.preventDefault()} onClick={() => void findWord(selection)}>
              <BookOpen size={16} aria-hidden />
              查词
            </Button>}
            {selection.sentence && <Button className="min-h-11 flex-1" type="button" size="2" color="orange" variant="solid"
              loading={saveStatus === 'saving'} disabled={saveStatus === 'saved'}
              onPointerDown={(event) => event.preventDefault()} onClick={() => void saveSelectedWord()}>
              {saveStatus === 'saved' ? '已加入难点词' : '加入难点词'}
            </Button>}
          </div>
          {saveStatus === 'error' && <p role="status" className="mt-1 rounded-full bg-white px-2 py-1 text-sm font-bold text-rose-700">添加失败，请重试。</p>}
        </div>, selection.portal,
      )}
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
