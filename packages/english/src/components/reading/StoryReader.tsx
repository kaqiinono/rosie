'use client'

import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import type { WordEntry } from '@rosie/core'
import { useAuth } from '@rosie/core'
import { STORY_CEFR_LEVELS, useStoryCefrWords } from '../../hooks/useStoryCefrWords'
import { useStoryWordSources } from '../../hooks/useStoryWordSources'
import { useStageIndex } from '../../hooks/useWordData'
import { useStoryReadingProgress } from '../../hooks/useStoryReadingProgress'
import { useStoryChapters } from '../../hooks/useStoryChapters'
import { useStorySentencePreview } from '../../hooks/useStorySentencePreview'
import { useStoryDifficultWords } from '../../hooks/useStoryDifficultWords'
import type { ReadingPassage } from '../../utils/reading-data'
import { buildEntryMatchRegex, buildGlossaryRegex, resolveGlossaryMatch, resolveMatchedWord } from '../../utils/reading-data'
import type { StoryChapter, StoryVolume } from '../../utils/story-types'
import { hasSeparateStoryChapterNumber, hasStoryPinyin, splitStorySentences, storyContentKey } from '../../utils/story-types'
import type { VocabularyLevel } from '../../utils/vocabulary-assessment'
import { getWordFormCandidates } from '../../utils/word-forms'
import PassageView from './PassageView'
import GlossaryPanel from './GlossaryPanel'
import StoryNarration, { useStoryNarration } from './StoryNarration'
import StoryListeningPanel from './StoryListeningPanel'
import StoryDifficultWordsPanel from './StoryDifficultWordsPanel'
import StoryRecorder from './StoryRecorder'
import StoryWordLookup from './StoryWordLookup'
import { saveExcerpt } from '../../writing/materials/notes'
import StoryPinyinSwitch, { useStoryPinyinPreference } from './StoryPinyinSwitch'
import { Button, Checkbox, IconButton, Popover, SegmentedControl, Spinner, Switch } from '@rosie/ui/themes'
import { Check, ChevronDown, Eye, LearningIcon, LoadingOverlay, Pencil, StickerCard } from '@rosie/ui'

type Props = {
  seriesSlug: string
  language: 'en' | 'zh'
  volume: Pick<StoryVolume, 'slug' | 'title' | 'kind' | 'originalAudioFiles'>
  directory: StoryChapter[]
  version: string
  viewMode: 'chapter' | 'volume'
  navigation?: ReactNode
  footer?: ReactNode
  chapterShortcuts?: { previous?: ReactNode; next?: ReactNode }
}

const StoryPassageView = memo(PassageView)
const emptyMasteryMap = {}
const emptyVocabulary: WordEntry[] = []
const sideBySideMinWidth = 672
const compactToolbarMaxWidth = 900

function storyWordPanelPlacement(chapter: StoryChapter | undefined, paragraphIndex = 0) {
  if (!chapter) return null
  const firstBodyParagraph = chapter.castPrefaceParagraphs ? chapter.castPrefaceParagraphs + 1 : 0
  const index = Math.max(firstBodyParagraph, paragraphIndex)
  return index < chapter.paragraphs.length ? { chapterKey: chapter.key, paragraphIndex: index } : null
}

function firstVisibleBodySentence(passage: HTMLElement, sentences: NodeListOf<HTMLElement>) {
  const { top, bottom } = storyViewport(passage)
  if (bottom <= top) return null
  let first = 0
  let last = sentences.length
  while (first < last) {
    const middle = Math.floor((first + last) / 2)
    if (sentences[middle].getBoundingClientRect().bottom <= top) first = middle + 1
    else last = middle
  }
  const sentence = sentences[first]
  return sentence && sentence.getBoundingClientRect().top < bottom ? sentence.id : null
}

function storyViewport(passage: HTMLElement) {
  const top = passage.getBoundingClientRect().top + passage.clientTop
  return { top, bottom: top + passage.clientHeight }
}

function storyHighlightViewport(passage: HTMLElement) {
  const { top, bottom } = storyViewport(passage)
  const { scrollPaddingTop, scrollPaddingBottom } = getComputedStyle(passage)
  const maxInset = (bottom - top) / 4
  return {
    top: top + Math.min(maxInset, parseFloat(scrollPaddingTop) || 0),
    bottom: bottom - Math.min(maxInset, parseFloat(scrollPaddingBottom) || 0),
  }
}

function visibleSentences(passage: HTMLElement) {
  const { top, bottom } = storyViewport(passage)
  const fullyVisible: HTMLElement[] = []
  const partlyVisible: HTMLElement[] = []
  for (const element of passage.querySelectorAll<HTMLElement>('[data-story-sentence]')) {
    const rect = element.getBoundingClientRect()
    if (rect.bottom > top && rect.top < bottom) partlyVisible.push(element)
    if (rect.top >= top && rect.bottom <= bottom) fullyVisible.push(element)
  }
  return fullyVisible.length ? fullyVisible : partlyVisible
}

function storyPassage(
  volume: Pick<StoryVolume, 'slug' | 'title'>,
  chapter: StoryChapter,
  vocabRegex: RegExp | null,
): ReadingPassage {
  const glossary = chapter.glossary.filter((entry) => {
    if (!vocabRegex) return true
    return !new RegExp(vocabRegex.source, vocabRegex.flags).test(entry.word)
  })
  return {
    key: `${volume.slug}-${chapter.key}`,
    stage: 'story',
    unit: volume.title,
    lesson: chapter.key,
    title: chapter.title,
    paragraphs: chapter.paragraphs,
    glossary,
  }
}

function wordsInChapter(chapter: StoryChapter, byForm: Map<string, WordEntry[]>, regex: RegExp | null): WordEntry[] {
  if (!regex) return []
  const text = chapter.paragraphs.join('\n')
  const matches = text.match(regex) ?? []
  const found = new Map<string, WordEntry>()
  for (const match of new Set(matches.map((text) => text.toLowerCase()))) {
    const candidates = byForm.get(match)
    const entry = candidates && resolveMatchedWord(match, candidates)
    if (!entry) continue
    const sourceKey = [entry.stage ?? '', entry.unit, entry.lesson, entry.word.toLowerCase()].join(
      '::',
    )
    if (!found.has(sourceKey)) found.set(sourceKey, entry)
  }
  return [...found.values()]
}

export default function StoryReader(props: Props) {
  const { user } = useAuth()
  if (!user) return <LoadingOverlay visible placement="content" />
  const readerKey = [user.id, props.seriesSlug, props.volume.slug, props.version, props.viewMode, props.directory[0]?.key].join(':')
  return <StorySession key={readerKey} {...props} owner={user.id} />
}

type Pages = ReturnType<typeof useStoryChapters>

function ChapterError({ pages, chapterKey }: { pages: Pages; chapterKey: string }) {
  const changed = pages.errors.get(chapterKey) === 'changed'
  return (
    <div role="alert" className="flex flex-wrap items-center justify-center gap-3 font-bold text-text-primary">
      {changed ? '这本书有更新，请重新打开。' : '章节加载失败，请稍后重试。'}
      <Button variant="soft" onClick={() => changed ? window.location.reload() : pages.retry(chapterKey)}>
        {changed ? '重新打开' : '重试'}
      </Button>
    </div>
  )
}

function StorySession(props: Props & { owner: string }) {
  const { user } = useAuth()
  const { owner, seriesSlug, volume, version, directory, viewMode } = props
  const reading = useStoryReadingProgress(user, volume.slug)
  const full = viewMode === 'volume'
  const first = full && reading.isLoading ? undefined
    : directory.find(chapter => chapter.key === reading.progress?.chapterKey)?.key ?? directory[0]?.key
  const pages = useStoryChapters({ owner, series: seriesSlug, volume: volume.slug, version, directory, first, full })
  if (first && pages.errors.has(first)) {
    return <div className="flex flex-1 flex-col items-center justify-center gap-5">
      <ChapterError pages={pages} chapterKey={first} />
      {props.navigation}
    </div>
  }
  if (!pages.ready) return <LoadingOverlay visible placement="content" appearance="quiet" />
  return <AccountStoryReader {...props} pages={pages} reading={reading} />
}

function AccountStoryReader({ seriesSlug, language, volume, directory, viewMode, navigation, footer, chapterShortcuts,
  pages, reading }: Props & { pages: Pages; reading: ReturnType<typeof useStoryReadingProgress> }) {
  const { user } = useAuth()
  const { chapters, passageRef, load: loadChapter } = pages
  const vocabularyUser = language === 'en' ? user : null
  const sectionUnit = volume.kind === 'guide' ? '节' : '章'
  // Keep the complete track list stable when a new section of a book arrives.
  const narration = useStoryNarration({ series: seriesSlug, volume, chapters: viewMode === 'volume' ? directory : chapters,
    full: viewMode === 'volume' })
  const [listeningAnchor, setListeningAnchor] = useState<string | null>(null)
  const [continuousReading, setContinuousReading] = useState(false)
  const listeningOpen = listeningAnchor !== null
  const [glossaryChapterKey, setGlossaryChapterKey] = useState<string | null>(null)
  const [glossaryAudioId, setGlossaryAudioId] = useState<string | null>(null)
  const [wordPanelState, setWordPanelState] = useState<'default' | 'open' | 'closed'>('default')
  const difficultWordsOpen = wordPanelState !== 'closed'
  const [wordsSideBySide, setWordsSideBySide] = useState(false)
  const [compactToolbar, setCompactToolbar] = useState(false)
  const [moreVocabularyOpen, setMoreVocabularyOpen] = useState(false)
  const [toolsCollapsed, setToolsCollapsed] = useState(false)
  const hideTools = !wordsSideBySide && toolsCollapsed
  const [inlineWordsPlacement, setInlineWordsPlacement] = useState(() => storyWordPanelPlacement(chapters[0]))
  const [inlineWordsHost, setInlineWordsHost] = useState<HTMLDivElement | null>(null)
  const [narratedSentenceId, setNarratedSentenceId] = useState<string | null>(null)
  const [visibleSentenceId, setVisibleSentenceId] = useState<string | null>(null)
  const [wordLocation, setWordLocation] = useState<{ sentenceId: string; form: string; followingId: string | null } | null>(null)
  const difficultWordsTrigger = useRef<HTMLButtonElement>(null)
  const preview = useStorySentencePreview(listeningOpen || glossaryChapterKey !== null ? narration.previewTracks : undefined)
  const { stages, error: stageError, isLoading: loadingStages } = useStageIndex(vocabularyUser)
  const { selected, words: sourceWords, toggle, load, status } = useStoryWordSources(vocabularyUser?.id)
  const [filterMode, setFilterMode] = useState<'cefr' | 'library'>('library')
  const [cefrLevels, setCefrLevels] = useState<VocabularyLevel[]>([])
  const { words: cefrWords, cefrLabels, status: cefrStatus, retry: retryCefr } = useStoryCefrWords(vocabularyUser?.id, cefrLevels)
  const byLevel = filterMode === 'cefr'
  const cefrFilterLabel = cefrLevels.length > 1 ? `CEFR · ${cefrLevels.length} 级`
    : cefrLevels.length === 1 ? `CEFR ${cefrLevels[0]}` : '等级'
  const vocab = language === 'zh' ? emptyVocabulary : byLevel ? cefrWords : sourceWords
  const { progress, saveProgress } = reading
  const [readingMode, setReadingMode] = useState<'focus' | 'learn'>('focus')
  const condensedToolbar = compactToolbar || (language === 'en' && readingMode === 'focus')
  const [largeText, setLargeText] = useState(language === 'en')
  const [pinyinEnabled, setPinyinEnabled] = useStoryPinyinPreference()
  const pinyinAvailable = language === 'zh' && chapters.some(hasStoryPinyin)
  const showPinyin = pinyinAvailable && pinyinEnabled
  const [annotatedChapters, setAnnotatedChapters] = useState<ReadonlySet<string>>(() => new Set([chapters[0].key]))
  const readerRef = useRef<HTMLDivElement>(null)
  const pinyinAnchor = useRef<{ element: HTMLElement; top: number } | null>(null)
  const [recordChapter, setRecordChapter] = useState<StoryChapter | null>(null)
  const [recordBusy, setRecordBusy] = useState(false)
  const [narrationErrorHost, setNarrationErrorHost] = useState<HTMLDivElement | null>(null)
  const [playerHost, setPlayerHost] = useState<HTMLDivElement | null>(null)
  const resumeNarrationRef = useRef<((startAt?: number) => void) | null>(null)
  const [bookmarkState, setBookmarkState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle')
  const restoredRef = useRef(false)
  const bookmarkRestoreFrame = useRef(0)
  const [bookmarkFlash, setBookmarkFlash] = useState<string | null>(null)
  useEffect(() => {
    if (!bookmarkFlash) return
    const timer = window.setTimeout(() => setBookmarkFlash(null), 2000)
    return () => window.clearTimeout(timer)
  }, [bookmarkFlash])
  useEffect(() => () => cancelAnimationFrame(bookmarkRestoreFrame.current), [])

  function togglePinyin(checked: boolean) {
    const element = passageRef.current && visibleSentences(passageRef.current)[0]
    pinyinAnchor.current = element ? { element, top: element.getBoundingClientRect().top } : null
    const key = checked && element?.dataset.chapterKey
    setAnnotatedChapters(new Set(key ? [key] : []))
    setPinyinEnabled(checked)
  }

  useLayoutEffect(() => {
    const anchor = pinyinAnchor.current
    if (!anchor) return
    pinyinAnchor.current = null
    passageRef.current?.scrollBy({ top: anchor.element.getBoundingClientRect().top - anchor.top, behavior: 'instant' })
  }, [passageRef, showPinyin])

  useEffect(() => {
    const passage = passageRef.current
    if (!passage || !showPinyin || chapters.length < 2) return
    const observer = new IntersectionObserver((entries) => {
      const visible = entries.filter((entry) => entry.isIntersecting).map(({ target }) => target.id)
      setAnnotatedChapters((previous) => visible.every((key) => previous.has(key))
        ? previous
        : new Set([...previous, ...visible]))
    }, { root: passage, rootMargin: '320px 0px' })
    passage.querySelectorAll('[data-story-chapter-section]').forEach((section) => observer.observe(section))
    return () => observer.disconnect()
  }, [showPinyin, chapters, passageRef])

  const glossaries = useMemo(() => new Map(chapters.map(({ key, glossary }) => [key, glossary])), [chapters])

  const { matcher, byForm } = useMemo(() => {
    const byForm = new Map<string, WordEntry[]>()
    for (const entry of vocab) {
      for (const { text } of getWordFormCandidates(entry)) {
        const key = text.toLowerCase()
        const entries = byForm.get(key)
        if (entries) entries.push(entry)
        else byForm.set(key, [entry])
      }
    }
    return { matcher: buildEntryMatchRegex(vocab), byForm }
  }, [vocab])
  const prepare = useMemo(() => {
    const build = (chapter: StoryChapter) => ({
      chapter,
      passage: storyPassage(volume, chapter, matcher),
      sentences: splitStorySentences(chapter),
      chapterWords: wordsInChapter(chapter, byForm, matcher),
    })
    // Loading a neighbouring chapter should not re-tokenize the whole book.
    const cache = new WeakMap<StoryChapter, ReturnType<typeof build>>()
    return (chapter: StoryChapter) => {
      const entry = cache.get(chapter) ?? build(chapter)
      cache.set(chapter, entry)
      return entry
    }
  }, [volume, byForm, matcher])
  const prepared = useMemo(() => chapters.map(prepare), [chapters, prepare])
  const sentenceById = useMemo(() => new Map(prepared.flatMap(({ chapter, sentences }) =>
    sentences.flatMap((group, paragraphIndex) => group.map(({ id, index, text }) =>
      [id, { chapterKey: chapter.key, index, text, paragraphIndex }] as const)),
  )), [prepared])
  const preparedByKey = useMemo(() => new Map(prepared.map(entry => [entry.chapter.key, entry])), [prepared])
  const glossaryChapter = prepared.find(({ chapter }) => chapter.key === glossaryChapterKey)
  const glossarySentenceIds = useMemo(() => {
    const ids = new Map<string, string>()
    const cues = preview.cues
    if (!glossaryChapter || !cues?.size) return ids
    const timedSentences = glossaryChapter.sentences.flat().filter((sentence) => cues.has(sentence.id))
    for (const entry of glossaryChapter.chapter.glossary) {
      const entries = [entry]
      const matcher = buildGlossaryRegex(entries)
      if (!matcher) continue
      const sentence = timedSentences.find(({ text }) =>
        text.match(matcher)?.some((match) => resolveGlossaryMatch(match, entries)),
      )
      if (sentence) ids.set(entry.word, sentence.id)
    }
    return ids
  }, [glossaryChapter, preview.cues])

  function stopGlossaryAudio() {
    preview.stop()
    setGlossaryAudioId(null)
  }

  function toggleGlossaryAudio(sentenceId: string) {
    if (glossaryAudioId === sentenceId && preview.playing) {
      stopGlossaryAudio()
      return
    }
    window.speechSynthesis?.cancel()
    setGlossaryAudioId(sentenceId)
    void preview.play([sentenceId])
  }
  const { listeningClips, orderById } = useMemo(() => {
    const cues = preview.cues
    const listeningClips: { id: string; text: string; chapterKey: string; order: number }[] = []
    const orderById = new Map<string, number>()
    if (listeningOpen && cues?.size) {
      // Keep all timed sentences selectable before their chapters have loaded.
      // Selecting one brings its chapter into the viewport and resolves its text.
      const pending = new Map<string, { id: string; index: number }[]>()
      if (prepared.length < directory.length) {
        for (const id of cues.keys()) {
          const match = /^(.+)-s(\d+)$/.exec(id)
          if (!match || preparedByKey.has(match[1])) continue
          const list = pending.get(match[1]) ?? []
          list.push({ id, index: Number(match[2]) })
          pending.set(match[1], list)
        }
      }
      for (const { key, title } of directory) {
        const sentences = preparedByKey.get(key)?.sentences.flat()
          ?? pending.get(key)?.sort((a, b) => a.index - b.index).map(({ id, index }) => ({ id, text: `${title} · 第 ${index} 句` }))
          ?? []
        for (const { id, text } of sentences) {
          const order = orderById.size
          orderById.set(id, order)
          if (cues.has(id)) listeningClips.push({ id, text, chapterKey: key, order })
        }
      }
    }
    return { listeningClips, orderById }
  }, [directory, listeningOpen, prepared.length, preparedByKey, preview.cues])
  const listeningOrder = listeningAnchor ? (orderById.get(listeningAnchor) ?? 0) : 0
  const nextListeningIndex = listeningClips.findIndex(({ order }) => order >= listeningOrder)
  const listeningIndex = nextListeningIndex < 0 ? Math.max(0, listeningClips.length - 1) : nextListeningIndex
  const { cues, play: playPreview, preload } = preview
  const playbackId = listeningOpen && !glossaryAudioId ? preview.lastPlayedId : null
  const playingClip = playbackId ? listeningClips.find(({ id }) => id === playbackId) : undefined
  const listeningSentence = playingClip ?? listeningClips[listeningIndex]
  const listeningSentenceId = listeningSentence?.id
  const focusedSentenceId = listeningSentenceId
  const focusedChapterKey = listeningSentence?.chapterKey
  const previewChapterKey = glossaryAudioId ? glossaryChapterKey : focusedChapterKey
  const preloadSentenceId = preview.playing ? undefined : listeningSentenceId
  const activeReadingSentenceId = preview.activeId ?? focusedSentenceId ?? (listeningOpen ? null : narratedSentenceId)
  const followingActiveSentence = Boolean(activeReadingSentenceId)
  const locatedWord = wordLocation?.followingId === activeReadingSentenceId ? wordLocation : null
  if (wordLocation && !locatedWord) setWordLocation(null)
  const wordSentenceId = locatedWord?.sentenceId ?? activeReadingSentenceId ?? visibleSentenceId
  const wordSentence = difficultWordsOpen && wordSentenceId ? sentenceById.get(wordSentenceId) : undefined
  const wordChapterKey = difficultWordsOpen ? wordSentence?.chapterKey ?? inlineWordsPlacement?.chapterKey ?? prepared[0]?.chapter.key : undefined
  const wordChapter = prepared.find(({ chapter }) => chapter.key === wordChapterKey)
  const { getTerms, loading: difficultWordsLoading, failed: difficultWordsFailed, add: addDifficultWord, remove: removeDifficultWord } =
    useStoryDifficultWords(user?.id, seriesSlug, volume.slug, wordChapterKey)
  const chapterWordSentences = useMemo(() => {
    if (!wordChapter) return []
    return wordChapter.sentences.flat().map((sentence) => ({
      ...sentence,
      personalTerms: getTerms({ chapterKey: wordChapter.chapter.key, index: sentence.index, text: sentence.text }),
    }))
  }, [getTerms, wordChapter])
  const inlineWordsInsert = useMemo(() => difficultWordsOpen && !wordsSideBySide && inlineWordsPlacement
    ? { index: inlineWordsPlacement.paragraphIndex, content: <div ref={setInlineWordsHost} /> }
    : undefined, [difficultWordsOpen, inlineWordsPlacement, wordsSideBySide])

  useEffect(() => preload(preloadSentenceId), [preload, preloadSentenceId])

  useLayoutEffect(() => {
    const reader = readerRef.current
    if (!reader) return
    const update = () => {
      const { clientWidth } = reader
      setWordsSideBySide(clientWidth >= sideBySideMinWidth)
      setCompactToolbar(clientWidth <= compactToolbarMaxWidth)
    }
    update()
    const observer = new ResizeObserver(update)
    observer.observe(reader)
    return () => observer.disconnect()
  }, [])

  useLayoutEffect(() => {
    const passage = passageRef.current
    if (!passage || !difficultWordsOpen || followingActiveSentence) return
    const sentences = passage.querySelectorAll<HTMLElement>('[data-story-sentence="body"]')
    const update = () => {
      const id = firstVisibleBodySentence(passage, sentences)
      if (id) setVisibleSentenceId(id)
    }
    let frame = 0
    const schedule = () => {
      if (frame) return
      frame = requestAnimationFrame(() => {
        frame = 0
        update()
      })
    }
    const observer = new ResizeObserver(schedule)
    observer.observe(passage)
    update()
    passage.addEventListener('scroll', schedule, { passive: true })
    return () => {
      cancelAnimationFrame(frame)
      observer.disconnect()
      passage.removeEventListener('scroll', schedule)
    }
  }, [chapters, difficultWordsOpen, followingActiveSentence, passageRef])

  function closeDifficultWords() {
    setWordPanelState('closed')
    setWordLocation(null)
    difficultWordsTrigger.current?.focus({ preventScroll: true })
  }

  function locateDifficultWord(sentenceId: string, form: string) {
    restoredRef.current = true
    cancelAnimationFrame(bookmarkRestoreFrame.current)
    setWordLocation({ sentenceId, form, followingId: activeReadingSentenceId })
  }

  function resumePassageFollowing({ target }: { target: EventTarget | null }) {
    if (locatedWord && !(target instanceof Element && target.closest('#story-sentence-difficult-words'))) setWordLocation(null)
  }

  function toggleDifficultWords() {
    if (difficultWordsOpen) {
      closeDifficultWords()
      return
    }
    const passage = passageRef.current
    const visibleId = passage && firstVisibleBodySentence(passage, passage.querySelectorAll<HTMLElement>('[data-story-sentence="body"]'))
    setVisibleSentenceId(visibleId)
    const id = activeReadingSentenceId ?? visibleId
    const anchor = id ? sentenceById.get(id) : undefined
    const chapter = chapters.find(({ key }) => key === anchor?.chapterKey) ?? currentChapter()?.chapter
    setInlineWordsPlacement(storyWordPanelPlacement(chapter, anchor?.paragraphIndex))
    setWordPanelState('open')
  }

  const playListening = useCallback((ids: string[], continuous = false) => {
    const firstId = ids[0]
    if (!firstId) return
    setGlossaryAudioId(null)
    setListeningAnchor(firstId)
    void playPreview(ids, continuous)
  }, [playPreview])

  const playListeningFrom = useCallback((id: string, lastIndex = listeningClips.length - 1) => {
    if (!continuousReading) {
      playListening([id])
      return
    }
    const startIndex = listeningClips.findIndex((clip) => clip.id === id)
    const current = listeningClips[startIndex]
    if (!current) return
    const ids = listeningClips.slice(startIndex, lastIndex + 1)
      .filter(({ chapterKey }) => chapterKey === current.chapterKey)
      .map((clip) => clip.id)
    playListening(ids, true)
  }, [continuousReading, listeningClips, playListening])

  const renderListeningClipButton = useCallback((id: string) => {
    if (!cues?.has(id)) return null
    return (
      <span className="relative">
        <IconButton type="button" size="1" variant="ghost" color="orange" lang="zh-CN"
          aria-label="从本句开始朗读"
          className="absolute bottom-full left-1 z-[1] m-0 min-h-6 min-w-6 -translate-x-1/2 translate-y-1/2 select-none [@media(pointer:coarse)]:min-h-11 [@media(pointer:coarse)]:min-w-11"
          onClick={() => playListeningFrom(id)}>
          <LearningIcon name="listen" size={14} />
        </IconButton>
      </span>
    )
  }, [cues, playListeningFrom])

  function closeListening() {
    stopGlossaryAudio()
    setContinuousReading(false)
    setListeningAnchor(null)
  }

  function changeNarrationTrack(slot: string) {
    closeListening()
    if (viewMode !== 'volume' || !slot.startsWith('chapter:')) return
    const key = slot.slice('chapter:'.length)
    restoredRef.current = true
    cancelAnimationFrame(bookmarkRestoreFrame.current)
    setWordLocation(null)
    setNarratedSentenceId(null)
    loadChapter(key)
    bookmarkRestoreFrame.current = requestAnimationFrame(() => {
      const passage = passageRef.current
      const section = document.getElementById(key)
      if (!passage || !section || !passage.contains(section)) return
      const { top } = storyHighlightViewport(passage)
      passage.scrollBy({ top: section.getBoundingClientRect().top - top, behavior: 'instant' })
    })
  }

  function toggleListening() {
    if (listeningOpen) {
      closeListening()
      return
    }
    stopGlossaryAudio()
    const passage = passageRef.current
    restoredRef.current = true
    cancelAnimationFrame(bookmarkRestoreFrame.current)
    setBookmarkFlash(null)
    setListeningAnchor(activeReadingSentenceId ?? (passage && visibleSentences(passage)[0]?.id) ?? '')
  }

  function resumeNarration() {
    const cue = listeningSentence && preview.cues?.get(listeningSentence.id)?.find(({ src }) => src === narration.current?.src)
    resumeNarrationRef.current?.(cue ? cue.startMs / 1000 : undefined)
  }

  function toggleRecording() {
    if (recordChapter) {
      setRecordChapter(null)
    } else {
      setToolsCollapsed(false)
      setRecordChapter(currentChapter()?.chapter ?? null)
    }
  }

  useEffect(() => {
    const passage = passageRef.current
    if (!passage || !progress || restoredRef.current) return
    if (!chapters.some((chapter) => chapter.key === progress.chapterKey)) return
    const section = document.getElementById(progress.chapterKey)
    if (!section || !passage.contains(section)) return
    const expectedId = `${progress.chapterKey}-s${String(progress.startSentenceIndex).padStart(3, '0')}`
    const byId = document.getElementById(expectedId)
    const target = byId && byId.dataset.sentenceText === progress.startSentenceText ? byId
      : [...section.querySelectorAll<HTMLElement>('[data-story-sentence]')].find(
        element => element.dataset.sentenceText === progress.startSentenceText,
      ) ?? section
    const frame = requestAnimationFrame(() => {
      restoredRef.current = true
      const { top } = storyHighlightViewport(passage)
      passage.scrollBy({ top: target.getBoundingClientRect().top - top, behavior: 'instant' })
      setBookmarkFlash(target.id)
    })
    bookmarkRestoreFrame.current = frame
    return () => cancelAnimationFrame(frame)
  }, [chapters, passageRef, progress])

  const followedSentenceId = locatedWord?.sentenceId ?? (listeningOpen ? listeningSentenceId : narratedSentenceId)
  const followingLoaded = Boolean(followedSentenceId && sentenceById.has(followedSentenceId))
  useLayoutEffect(() => {
    const passage = passageRef.current
    if (passage && followedSentenceId && !followingLoaded) {
      const key = followedSentenceId.replace(/-s\d+$/, '')
      const placeholder = document.getElementById(key)
      if (placeholder?.hasAttribute('data-story-placeholder') && passage.contains(placeholder)) {
        loadChapter(key)
        placeholder.scrollIntoView({ block: 'center' })
      }
      return
    }
    const target = followedSentenceId && document.getElementById(followedSentenceId)
    if (!passage || !target || !passage.contains(target)) return

    const follow = (center: boolean) => {
      const { top, bottom } = storyHighlightViewport(passage)
      const height = bottom - top
      if (height <= 0) return
      let rect = target.getBoundingClientRect()
      if (rect.height > height) {
        const anchor = target.querySelector('[data-story-located-word]') ?? target
        rect = anchor.getClientRects()[0] ?? rect
      }
      if (!center && rect.top >= top && rect.bottom <= bottom) return
      const offset = Math.max(0, (height - rect.height) / 2)
      passage.scrollBy({ top: rect.top - top - offset, behavior: 'instant' })
    }
    follow(Boolean(locatedWord))
    const observer = new ResizeObserver(() => follow(false))
    observer.observe(passage)
    return () => observer.disconnect()
  }, [followedSentenceId, followingLoaded, largeText, loadChapter, locatedWord, passageRef, showPinyin])

  const markPosition = useCallback(async () => {
    const passage = passageRef.current
    if (!passage) return
    const current = focusedSentenceId && document.getElementById(focusedSentenceId)
    // A seek can select the next chapter's cue before its text arrives.
    if (focusedSentenceId && !current) return
    const visible = current ? [current] : visibleSentences(passage)
    const first = visible[0]
    const last = visible.at(-1)
    if (!first || !last) {
      setBookmarkState('error')
      return
    }
    setBookmarkState('saving')
    const result = await saveProgress({
      chapterKey: first.dataset.chapterKey ?? '',
      startSentenceIndex: Number(first.dataset.sentenceIndex),
      startSentenceText: first.dataset.sentenceText ?? '',
      endSentenceIndex: Number(last.dataset.sentenceIndex),
      endSentenceText: last.dataset.sentenceText ?? '',
      viewMode,
    })
    setBookmarkState(result.error ? 'error' : 'saved')
    if (!result.error) window.setTimeout(() => setBookmarkState('idle'), 1800)
  }, [focusedSentenceId, passageRef, saveProgress, viewMode])

  const hasGlossary = chapters.some((chapter) => chapter.glossary.length > 0)

  const currentChapter = useCallback(() => {
    const passage = passageRef.current
    if (!passage) return prepared[0]
    const chapterKey = focusedChapterKey ?? visibleSentences(passage)[0]?.dataset.chapterKey
    const { top, bottom } = storyViewport(passage)
    const viewportMiddle = (top + bottom) / 2
    const nearestChapter = [...prepared]
      .reverse()
      .find(
        (entry) =>
          (document.getElementById(entry.chapter.key)?.getBoundingClientRect().top ?? Infinity) <=
          viewportMiddle,
      )
    return (
      prepared.find((entry) => entry.chapter.key === chapterKey) ??
      nearestChapter ??
      prepared[0]
    )
  }, [prepared, focusedChapterKey, passageRef])

  const wordPanel = difficultWordsOpen ? (
    <StoryDifficultWordsPanel chapterKey={wordChapterKey} activeSentenceIndex={wordSentence?.index}
      sentences={chapterWordSentences} glossary={wordChapter?.chapter.glossary ?? []}
      language={language} sideBySide={wordsSideBySide} focusOnOpen={wordPanelState === 'open'} loading={difficultWordsLoading}
      onRemoveWord={user ? removeDifficultWord : undefined}
      failed={difficultWordsFailed} onLocateWord={locateDifficultWord} onClose={closeDifficultWords} />
  ) : null

  const recordButton = (
    <Button type="button" variant="soft" highContrast color="amber" disabled={recordBusy} data-soft-outline="none"
      className={condensedToolbar ? 'justify-start' : undefined} aria-expanded={!!recordChapter}
      onClick={toggleRecording}>
      <LearningIcon name="record" size={16} />
      录制
    </Button>
  )
  const chapterGlossaryButton = hasGlossary && (
    <Button type="button" variant="soft" color="gray" size="2" data-soft-outline="none" className={condensedToolbar ? 'justify-start' : undefined}
      onClick={() => {
        const chapter = currentChapter()?.chapter
        if (chapter?.glossary.length) setGlossaryChapterKey(chapter.key)
      }}>
      <LearningIcon name="focus" size={16} />
      本章词表
    </Button>
  )
  const largeTextControl = (
    <label className="inline-flex items-center gap-2 whitespace-nowrap text-sm font-bold text-text-primary">
      <Switch checked={largeText} onCheckedChange={setLargeText} color="orange" />
      大字
    </label>
  )
  const bookmarkButton = (
    <Button type="button" title="标记从这里离开" onClick={() => void markPosition()}
      disabled={bookmarkState === 'saving' || Boolean(focusedSentenceId && !sentenceById.has(focusedSentenceId))}
      variant="soft" highContrast color="amber" size="2" data-soft-outline="none"
      className={condensedToolbar ? 'justify-start font-bold' : 'font-bold'}>
      {bookmarkState === 'saving' ? '保存中…' : (
        <>
          {bookmarkState === 'saved' ? <Check aria-hidden size={16} /> : <LearningIcon name="bookmark" size={16} />}
          {bookmarkState === 'saved' ? '已标记' : '书签'}
        </>
      )}
    </Button>
  )

  return (
    <div
      ref={readerRef}
      data-story-reading-mode={listeningOpen ? '' : undefined}
      data-story-words-side-by-side={difficultWordsOpen && wordsSideBySide ? '' : undefined}
      className="story-reader min-h-0 min-w-0 flex-1"
    >
      <video ref={preview.audioRef} hidden playsInline preload={listeningOpen ? 'auto' : 'none'} />
      <div className="story-reader-tools min-w-0 overflow-y-auto overscroll-contain px-0.5 pb-1"
        data-story-toolbar-compact={compactToolbar ? '' : undefined}>
        <StickerCard size="sm" variant="soft" tone="paper" radius="md" className="flex flex-wrap items-center gap-2">
          {navigation}
          {!wordsSideBySide && (
            <Button type="button" size="2" variant="soft" color="gray" data-soft-outline="none"
              className={`story-toolbar-button min-h-11 shrink-0 ${hideTools ? 'ml-auto' : ''}`}
              aria-label={hideTools ? '展开顶部' : '收起顶部'} title={hideTools ? '展开顶部' : '收起顶部'}
              aria-controls="story-reader-shortcuts" aria-expanded={!hideTools}
              onClick={() => setToolsCollapsed((collapsed) => !collapsed)}>
              <span className="story-toolbar-icon"><ChevronDown aria-hidden size={18} className={hideTools ? undefined : 'rotate-180'} /></span>
              <span className="story-toolbar-label">{hideTools ? '展开顶部' : '收起顶部'}</span>
            </Button>
          )}
          <div id="story-reader-shortcuts" hidden={hideTools} className={hideTools ? 'hidden' : 'contents'}>
            {pinyinAvailable && <StoryPinyinSwitch checked={showPinyin} onCheckedChange={togglePinyin} />}
            {!condensedToolbar && largeTextControl}
            <div className="flex flex-wrap items-center gap-2">
              <StoryNarration narration={narration} errorHost={narrationErrorHost} playerHost={playerHost}
                compactToolbar={compactToolbar}
                beforePlayback={closeListening} beforeTrackChange={changeNarrationTrack} listeningOpen={listeningOpen}
                onEnterListening={narration.previewTracks.length ? toggleListening : undefined}
                onToggleRecording={toggleRecording} recordingOpen={Boolean(recordChapter)} recordingBusy={recordBusy}
                resumeRef={resumeNarrationRef}
                onActiveSentenceChange={setNarratedSentenceId}
                getReadingSentenceId={() => {
                  const passage = passageRef.current
                  return activeReadingSentenceId ?? (passage && firstVisibleBodySentence(passage, passage.querySelectorAll<HTMLElement>('[data-story-sentence="body"]')))
                }} />
              {narration.previewTracks.length > 0 && (
                <Button
                  type="button"
                  variant={listeningOpen ? 'solid' : 'soft'}
                  color="orange"
                  data-soft-outline="none"
                  className="story-toolbar-button"
                  aria-label="逐句模式"
                  title="逐句模式"
                  aria-expanded={listeningOpen}
                  onClick={toggleListening}
                >
                  <span className="story-toolbar-icon"><LearningIcon name="listen" size={18} /></span>
                  <span className="story-toolbar-label">逐句模式</span>
                </Button>
              )}
              {language === 'en' && <SegmentedControl.Root
                aria-label="阅读模式"
                value={readingMode}
                onValueChange={value => {
                  if (value === 'focus' || value === 'learn') setReadingMode(value)
                }}
                size="2"
                radius="full"
              >
                <SegmentedControl.Item value="learn" aria-label="学习" title="学习" className="story-toolbar-button">
                  <span className="story-toolbar-icon"><Pencil aria-hidden size={18} /></span>
                  <span className="story-toolbar-label">学习</span>
                </SegmentedControl.Item>
                <SegmentedControl.Item value="focus" aria-label="专注" title="专注" className="story-toolbar-button">
                  <span className="story-toolbar-icon"><Eye aria-hidden size={18} /></span>
                  <span className="story-toolbar-label">专注</span>
                </SegmentedControl.Item>
              </SegmentedControl.Root>}
              {!condensedToolbar && recordButton}
            </div>
            <div className="flex flex-wrap items-center gap-2 sm:ml-auto">
              {(language === 'en' || condensedToolbar) && <Popover.Root onOpenChange={(open) => {
                if (!open) setMoreVocabularyOpen(false)
              }}>
                <Popover.Trigger>
                  {condensedToolbar ? (
                    <IconButton type="button" size="2" variant="soft" color="gray" highContrast className="story-toolbar-button" aria-label="更多阅读操作" title="更多">
                      <span aria-hidden="true" className="text-xl leading-none">⋯</span>
                    </IconButton>
                  ) : (
                    <Button type="button" variant="soft" highContrast color="gray" data-soft-outline="none">
                      {byLevel ? cefrFilterLabel : '词库'} ▾
                    </Button>
                  )}
                </Popover.Trigger>
                <Popover.Content align="end" sideOffset={8} aria-label={condensedToolbar ? '更多阅读操作' : '单词高亮筛选'}
                  className="max-h-[var(--radix-popover-content-available-height)] overflow-y-auto"
                  style={{ width: 'min(20rem, calc(100vw - 2rem))' }}>
                  {condensedToolbar && (
                    <div className="grid gap-2">
                      {largeTextControl}
                      <Popover.Close>{recordButton}</Popover.Close>
                      {compactToolbar && bookmarkButton}
                      {chapterGlossaryButton && <Popover.Close>{chapterGlossaryButton}</Popover.Close>}
                      {language === 'en' && <Button type="button" variant="soft" color="gray" data-soft-outline="none" className="justify-start"
                        aria-expanded={moreVocabularyOpen} aria-controls="story-vocabulary-filters"
                        onClick={() => setMoreVocabularyOpen((open) => !open)}>
                        {byLevel ? cefrFilterLabel : '词库'} ▾
                      </Button>}
                    </div>
                  )}
                  {language === 'en' && <div id="story-vocabulary-filters" hidden={condensedToolbar && !moreVocabularyOpen}
                    className={condensedToolbar ? 'mt-3 border-t border-kid-line pt-3' : undefined}>
                    <SegmentedControl.Root
                      aria-label="高亮方式"
                      className="mb-4 w-full"
                      value={filterMode}
                      onValueChange={(value) => {
                        if (value === 'cefr' || value === 'library') setFilterMode(value)
                      }}
                    >
                      <SegmentedControl.Item value="cefr">按等级</SegmentedControl.Item>
                      <SegmentedControl.Item value="library">按词库</SegmentedControl.Item>
                    </SegmentedControl.Root>
                    {byLevel ? (
                      <fieldset className="grid grid-cols-3 gap-3">
                        <legend className="mb-2 font-bold">CEFR 等级</legend>
                        {STORY_CEFR_LEVELS.map((level) => (
                          <label key={level} className="flex cursor-pointer items-center gap-1.5">
                            <Checkbox checked={cefrLevels.includes(level)} onCheckedChange={() => {
                              setCefrLevels((current) => current.includes(level)
                                ? current.filter((item) => item !== level)
                                : [...current, level])
                            }} />
                            {level}
                          </label>
                        ))}
                        <p role="status" className="col-span-3 text-sm text-text-secondary">
                          {cefrStatus === 'loading' ? '正在加载等级词汇…'
                            : cefrStatus === 'error' ? '等级词汇加载失败。'
                            : cefrStatus === 'loaded' && !prepared.some(({ chapterWords }) => chapterWords.length) ? '当前正文没有匹配所选等级的词汇。'
                            : '可勾选多个等级，高亮匹配的已审核词汇。'}
                        </p>
                        {cefrStatus === 'error' && <Button className="col-span-3" variant="soft" onClick={retryCefr}>重试</Button>}
                      </fieldset>
                    ) : (
                      <fieldset className="grid grid-cols-2 gap-3">
                        <legend className="mb-2 font-bold">词库来源</legend>
                        {stages.map((stage) => (
                          <label key={stage} className="flex cursor-pointer items-center gap-1.5">
                            <Checkbox checked={selected.includes(stage)} onCheckedChange={() => toggle(stage)} />
                            {stage}
                          </label>
                        ))}
                        <Button className="col-span-2" variant="soft" highContrast disabled={status === 'loading' || !stages.some((stage) => selected.includes(stage))}
                          onClick={() => void load(stages)}>
                          {status === 'loading' ? '加载中…' : '加载所选词库'}
                        </Button>
                        <span role="status" className="col-span-2 empty:hidden text-sm">
                          {stageError ? '获取词库列表失败' : loadingStages ? '正在获取词库列表…'
                            : status === 'error' ? '加载失败，请重试' : status === 'loaded' ? '词库已加载' : ''}
                        </span>
                      </fieldset>
                    )}
                  </div>}
                </Popover.Content>
              </Popover.Root>}
              {!condensedToolbar && chapterGlossaryButton}
              <Button ref={difficultWordsTrigger} type="button" size="2" color="orange"
                variant={difficultWordsOpen ? 'solid' : 'soft'} data-soft-outline="none" aria-expanded={difficultWordsOpen}
                className="story-toolbar-button" aria-label="逐句难词" title="逐句难词"
                aria-controls={difficultWordsOpen ? 'story-sentence-difficult-words' : undefined}
                onClick={toggleDifficultWords}>
                <span className="story-toolbar-icon"><LearningIcon name="wordCards" size={18} /></span>
                <span className="story-toolbar-label">逐句难词</span>
              </Button>
              {!compactToolbar && bookmarkButton}
            </div>
            {recordChapter && (
              <div className="max-h-[45dvh] w-full overflow-y-auto pt-2">
                <StoryRecorder
                  key={recordChapter.key}
                  contentKey={storyContentKey(volume, recordChapter)}
                  scope="chapter"
                  title={`${volume.title} — ${recordChapter.title}`}
                  downloadName={`${volume.title.replace(/\s+/g, '-')}-${String(recordChapter.number).padStart(2, '0')}-${recordChapter.title.replace(/\s+/g, '-')}.mp3`}
                  heading={<strong>{hasSeparateStoryChapterNumber(recordChapter)
                    ? `第 ${recordChapter.number} ${sectionUnit} · ${recordChapter.title}`
                    : recordChapter.title}</strong>}
                  onBusyChange={setRecordBusy}
                />
              </div>
            )}
            {bookmarkState === 'error' && (
              <span role="alert" className="text-xs font-bold text-rose-600">
                当前位置标记失败，请稍后重试
              </span>
            )}
            <div ref={setNarrationErrorHost} className="w-full empty:hidden" />
          </div>
        </StickerCard>
      </div>

      <GlossaryPanel
        open={Boolean(glossaryChapter?.chapter.glossary.length)}
        onClose={() => {
          if (glossaryAudioId) stopGlossaryAudio()
          setGlossaryChapterKey(null)
        }}
        glossary={glossaryChapter?.chapter.glossary ?? []}
        originalAudio={{
          sentenceIds: glossarySentenceIds,
          activeId: glossaryAudioId ? preview.activeId : null,
          error: preview.timingError ? '原句时间轴加载失败，请重新打开难点词。'
            : glossaryAudioId ? preview.playbackError : '',
          onToggle: toggleGlossaryAudio,
          onStop: stopGlossaryAudio,
        }}
      />

      <div className="story-reader-body grid min-h-0 min-w-0 grid-rows-[minmax(0,1fr)]">
        <div ref={passageRef} role="region" aria-label="故事正文" tabIndex={0}
          onWheel={resumePassageFollowing}
          onTouchMove={resumePassageFollowing}
          onKeyDown={(event) => {
            if (locatedWord && event.target === event.currentTarget && ['ArrowDown', 'ArrowUp', 'PageDown', 'PageUp', 'Home', 'End', ' '].includes(event.key)) setWordLocation(null)
          }}
          className="story-reader-passage min-h-0 min-w-0 space-y-4 overflow-y-auto overscroll-contain px-0.5">
          {!wordsSideBySide && !inlineWordsPlacement && wordPanel}
          {directory.map(({ key, title }) => {
            const entry = preparedByKey.get(key)
            if (!entry) return (
              <div key={key} id={key} data-story-placeholder className="flex min-h-[75dvh] flex-col items-center justify-center gap-3">
                <strong>{title}</strong>
                {pages.errors.has(key)
                  ? <ChapterError pages={pages} chapterKey={key} />
                  : <Spinner size="3" aria-label="正在加载章节" />}
              </div>
            )
            const { chapter, passage, sentences, chapterWords } = entry
            return (
              <StickerCard
                as="section"
                size="none"
                elevation="sm"
                radius="md"
                className={bookmarkFlash === chapter.key ? 'overflow-hidden reading-flash' : 'overflow-hidden'}
                key={chapter.key}
                id={chapter.key}
                data-story-chapter-section
              >
                <StoryPassageView
                  passage={passage}
                  lessonWords={chapterWords}
                  masteryMap={emptyMasteryMap}
                  storyChapter={chapter}
                  storyLanguage={language}
                  showStoryPinyin={showPinyin && (chapters.length === 1 || annotatedChapters.has(chapter.key))}
                  storySectionUnit={sectionUnit}
                  sentenceGroups={sentences}
                  mode={readingMode}
                  cefrLabels={byLevel ? cefrLabels : undefined}
                  listeningTarget={chapter.key === previewChapterKey ? preview.activeId ?? undefined : undefined}
                  renderClipButton={listeningOpen ? renderListeningClipButton : undefined}
                  storySpeakingId={narratedSentenceId && sentenceById.get(narratedSentenceId)?.chapterKey === chapter.key ? narratedSentenceId : undefined}
                  storyFlashId={bookmarkFlash && sentenceById.get(bookmarkFlash)?.chapterKey === chapter.key ? bookmarkFlash : undefined}
                  storyReadingSentenceId={chapter.key === focusedChapterKey ? focusedSentenceId : undefined}
                  storyWordLocation={locatedWord && chapter.key === wordSentence?.chapterKey ? locatedWord : undefined}
                  storyParagraphInsert={chapter.key === inlineWordsPlacement?.chapterKey ? inlineWordsInsert : undefined}
                  largeText={largeText}
                />
              </StickerCard>
            )
          })}
          {footer && <div key="footer">{footer}</div>}
        </div>
      </div>
      {wordsSideBySide && wordPanel}
      {!wordsSideBySide && inlineWordsHost && wordPanel && createPortal(wordPanel, inlineWordsHost)}
      <StoryWordLookup root={passageRef} language={language} glossaries={glossaries}
        onExcerpt={language === 'en' && user ? async ({ sourceKey, text }, term) => {
          const chapter = chapters.find(item => item.key === sourceKey)
          return !!chapter && saveExcerpt(user.id, volume.title + ' · ' + chapter.title, text, term)
        } : undefined}
        onAddDifficultWord={user ? addDifficultWord : undefined} />
      <div className="story-reader-player-row min-w-0">
        <div className="story-reader-player-layout" data-chapter-shortcuts={chapterShortcuts?.previous || chapterShortcuts?.next ? '' : undefined}>
          {chapterShortcuts?.previous && <div className="story-reader-chapter-shortcut justify-self-start" data-direction="previous">
            {chapterShortcuts.previous}
          </div>}
          <div ref={setPlayerHost}
            data-story-player-matches-passage={listeningOpen && wordsSideBySide ? '' : undefined}
            className="story-reader-player min-h-0 w-full max-w-2xl justify-self-center overflow-y-auto overscroll-contain">
            {listeningOpen && (
              <StoryListeningPanel key={narration.current?.src} clips={listeningClips} index={listeningIndex}
                largeText={largeText}
                continuousReading={continuousReading} onContinuousReadingChange={setContinuousReading}
                playbackId={playbackId} playing={preview.playing && !glossaryAudioId} loading={preview.loading}
                error={(glossaryAudioId ? '' : preview.playbackError) || (preview.timingError ? '逐句时间轴读取失败。' : '')}
                onSelect={(index) => {
                  const clip = listeningClips[index]
                  if (clip) setListeningAnchor(clip.id)
                }}
                onPlay={playListening} onPlayFrom={playListeningFrom}
                onStop={preview.stop} onClose={closeListening} onResumeNarration={resumeNarration} />
            )}
          </div>
          {chapterShortcuts?.next && <div className="story-reader-chapter-shortcut justify-self-end" data-direction="next">
            {chapterShortcuts.next}
          </div>}
        </div>
      </div>
    </div>
  )
}
