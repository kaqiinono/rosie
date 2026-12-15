'use client'

import { useMemo, useState, useCallback, useEffect, useRef, type RefObject } from 'react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { useWordsContext } from '@rosie/english'
import { useAuth, useBaiduMediaError } from '@rosie/core'
import { useWeeklyPlan } from '@rosie/english'
import { useReadingPassageAudio, useBaiduReadingAudioError } from '@rosie/english'
import { useWordData } from '@rosie/english'
import { usePlaylistPlayer, type PlayerTrack } from '@rosie/player'
import {
  findPassage,
  findPassageByKey,
  isHouhaiStage,
  buildEntryRegex,
  parseFocusLessonKey,
  readingPassages,
} from '@rosie/english'
import { wordKey } from '@rosie/english'
import type { MasteryLevel } from '@rosie/core'
import { todayStr } from '@rosie/core'
import type { WordEntry, WeekDayProgress } from '@rosie/core'
import {
  ListeningDrawer,
  playableListeningClips,
  lessonAudioUrl,
  useAudioSlots,
  PassageView,
  ReadingPlaybackToolbar,
} from '@rosie/english'
import { WordPopup } from '@rosie/english'
import SaveReadingHardWordButton from '@rosie/english/components/reading/SaveReadingHardWordButton'
import { findSentenceForWord } from '@rosie/english/utils/reading-data'
import { ParagraphRecallQuiz } from '@rosie/english'
import { UncoveredWordsReview } from '@rosie/english'
import { PreReadingRecall } from '@rosie/english'
import { GlossaryPanel } from '@rosie/english'
import { ReadingLearningSections } from '@rosie/english'
import { DarkScope, LearningIcon } from '@rosie/ui'
import { Button, Flex, IconButton, SegmentedControl, Spinner, Switch, Theme } from '@rosie/ui/themes'
import { ReadingExplorerFigure, ReadingExplorerVideo } from './ReadingExplorerMedia'
import { useAlignedReadingPassage, useReadingAudioAlignment } from './useReadingAudioAlignment'

const LEGEND: { level: MasteryLevel; label: string; dot: string }[] = [
  { level: 0, label: '未掌握', dot: 'bg-amber-400' },
  { level: 1, label: '学习中', dot: 'bg-sky-400' },
  { level: 2, label: '熟悉', dot: 'bg-violet-400' },
  { level: 3, label: '已掌握', dot: 'bg-emerald-400' },
]

const NO_MISSING_AUDIO = new Set<string>()

export default function ReadingPassageDetail({ passageKey: key, scrollContainerRef, appearance = 'dark', showBackLink = true }: { passageKey: string; scrollContainerRef?: RefObject<HTMLDivElement | null>; appearance?: 'light' | 'dark'; showBackLink?: boolean }) {
  const { masteryMap, recordRecallAttempt } = useWordsContext()
  const { user } = useAuth()
  const { vocab: fullVocab } = useWordData(user)
  const { weeklyPlan, updateDayProgress } = useWeeklyPlan(user)
  const audioUrl = useReadingPassageAudio(user, key)
  const player = usePlaylistPlayer()
  const { audioRef, stop } = player
  const playbackError = useBaiduMediaError(audioRef)
  const baiduError = useBaiduReadingAudioError(user)
  const readingRef = useRef<HTMLElement>(null)
  const lessonHeaderStartRef = useRef<HTMLDivElement>(null)
  const lessonHeaderRef = useRef<HTMLDivElement>(null)
  const toolbarRef = useRef<HTMLDivElement>(null)
  const [headerOffset, setHeaderOffset] = useState(0)
  const [compactHeader, setCompactHeader] = useState(false)
  const playRequest = useRef(0)
  const [loadingAudioUrl, setLoadingAudioUrl] = useState<string | null>(null)
  const [narrationError, setNarrationError] = useState('')
  const [playerMinimized, setPlayerMinimized] = useState(false)
  const [seekMessage, setSeekMessage] = useState('')
  useEffect(() => {
    const media = audioRef.current
    return () => {
      playRequest.current += 1
      media?.pause()
      media?.removeAttribute('src')
      stop()
    }
  }, [audioRef, stop])
  useEffect(() => {
    if (scrollContainerRef) return
    const header = document.querySelector<HTMLElement>('[data-english-words-header]')
    if (!header) return
    const sync = () => setHeaderOffset(header.offsetHeight)
    sync()
    const observer = new ResizeObserver(sync)
    observer.observe(header)
    return () => observer.disconnect()
  }, [scrollContainerRef])
  useEffect(() => {
    const start = lessonHeaderStartRef.current
    if (!start) return
    const observer = new IntersectionObserver(([entry]) => {
      if (entry?.rootBounds) {
        setCompactHeader(!entry.isIntersecting && entry.boundingClientRect.bottom <= entry.rootBounds.top)
      }
    }, {
      root: scrollContainerRef?.current ?? null,
      rootMargin: `-${headerOffset}px 0px 0px`,
    })
    observer.observe(start)
    return () => observer.disconnect()
  }, [headerOffset, scrollContainerRef])
  const loadingNarration = Boolean(audioUrl && loadingAudioUrl === audioUrl)
  const narrationActive = player.current?.url === audioUrl
  const narrationPlaying = narrationActive && player.isPlaying && !player.isPaused
  const searchParams = useSearchParams()
  const focusWord = searchParams.get('focus')
  const passage = findPassageByKey(key)
  const openWriting = searchParams.get('tab') === 'writing' &&
    Boolean(passage?.learningSections?.some(section => section.type === 'writing'))
  const [contentTab, setContentTab] = useState<'article' | 'summary'>(openWriting ? 'summary' : 'article')
  const [hasOpenedSummary, setHasOpenedSummary] = useState(openWriting)
  const showArticle = contentTab === 'article'

  const { data: slots } = useAudioSlots(user)
  const [timingRequest, setTimingRequest] = useState(0)
  const hasBoundAudio = slots.some(slot => slot.startsWith(key + '#'))
  const { tracks } = useReadingAudioAlignment(key, user?.id, hasBoundAudio, timingRequest)
  const readingPassage = useAlignedReadingPassage(passage, audioUrl, tracks?.narration)
  const [missing, setMissing] = useState<{ key: string; urls: Set<string> } | null>(null)
  const missingUrls = missing?.key === key ? missing.urls : NO_MISSING_AUDIO
  const clips = useMemo(() => playableListeningClips(passage, slots, audioUrl, tracks, missingUrls),
    [passage, slots, audioUrl, tracks, missingUrls])
  const markMissing = useCallback((url: string) => {
    setMissing(previous => ({ key, urls: new Set(previous?.key === key ? previous.urls : []).add(url) }))
  }, [key])
  const [listening, setListening] = useState<{
    key: string
    target: string
    mode: 'inline' | 'panel' | 'closed'
  } | null>(null)
  const [listeningCollapsed, setListeningCollapsed] = useState(false)
  const [listeningPaused, setListeningPaused] = useState(true)
  const [clipReplayRequest, setClipReplayRequest] = useState(0)
  const [loadingClipIndex, setLoadingClipIndex] = useState<number | null>(null)
  const [selectedTargets, setSelectedTargets] = useState<string[]>([])
  const selectedClips = clips.flatMap((clip, i) => selectedTargets.includes(clip.target) ? [i] : [])
  const setSelectedClips = (indices: number[]) => setSelectedTargets(indices.map(i => clips[i].target))
  const showClip = useCallback(
    (index: number) => {
      if (clips[index]) setListening({ key, target: clips[index].target, mode: 'panel' })
    },
    [key, clips],
  )
  const activeIndex = listening?.key === key ? clips.findIndex(clip => clip.target === listening.target) : -1
  const listeningActive = activeIndex >= 0 && listening?.mode !== 'closed'
  const listeningOpen = listeningActive && listening?.mode === 'panel'
  const clipIndex = Math.max(0, activeIndex)
  const target = listeningActive ? clips[clipIndex]?.target : undefined
  const selectClip = (index: number, openPanel = false) => {
    setContentTab('article')
    setTimingRequest(request => request + 1)
    if (loadingAudioUrl) {
      playRequest.current += 1
      stop()
      setLoadingAudioUrl(null)
    } else {
      audioRef.current?.pause()
    }
    if (openPanel || listeningOpen) {
      if (openPanel) {
        setListeningCollapsed(false)
        if (!listeningOpen) {
          setListeningPaused(true)
          setSelectedClips([])
        }
      } else if (!selectedClips.includes(index)) {
        setSelectedClips([])
      }
      showClip(index)
    } else {
      setListening({ key, target: clips[index].target, mode: 'inline' })
      setSelectedClips([])
    }
  }
  const closeListening = () => setListening({ key, target: clips[clipIndex].target, mode: 'closed' })
  const clipButton = (cue: string) => {
    const index = clips.findIndex((clip) => clip.target === cue)
    if (index < 0) return null
    const loading = listeningActive && !listeningPaused && clipIndex === index && loadingClipIndex === index
    return (
      <IconButton
        type="button"
        aria-label={loading ? `正在加载第 ${index + 1} 段音频` : `播放第 ${index + 1} 段音频`}
        aria-busy={loading}
        title="播放当前句"
        onClick={() => {
          setListeningPaused(false)
          setClipReplayRequest((request) => request + 1)
          selectClip(index)
        }}
        variant="ghost"
        color={target === cue ? 'orange' : 'gray'}
        m={cue === 'title' ? '0' : undefined}
        size="2"
      >
        {loading ? <Spinner aria-hidden size="1" /> : <LearningIcon name="listen" size={16} />}
      </IconButton>
    )
  }
  useEffect(() => {
    if (!listeningOpen || !showArticle) return
    const drawer = document.getElementById('reading-listening-drawer')
    if (!target || !drawer) return
    const follow = () => {
      const node = (scrollContainerRef?.current ?? document).querySelector(`[data-narration-cue="${target}"]`)
      if (!node?.getClientRects().length) return
      const rect = node.getBoundingClientRect()
      const bottom = drawer.getBoundingClientRect().top - 12
      const top = Math.max(
        lessonHeaderRef.current?.getBoundingClientRect().bottom ?? 0,
        scrollContainerRef?.current?.getBoundingClientRect().top ?? 0,
      ) + 12
      if (rect.top < top || rect.bottom > bottom) {
        const scrollArea = scrollContainerRef?.current ?? window
        scrollArea?.scrollBy({
          top: rect.top - top - Math.max(0, (bottom - top - rect.height) / 2),
          behavior: 'instant',
        })
      }
    }
    follow()
    window.addEventListener('resize', follow)
    const observer = new ResizeObserver(follow)
    observer.observe(drawer)
    return () => {
      window.removeEventListener('resize', follow)
      observer.disconnect()
    }
  }, [target, clipIndex, listeningOpen, scrollContainerRef, showArticle])
  const [stripSelected, setStripSelected] = useState<WordEntry | null>(null)
  /** Two reading modes per design 2C. Defaults to 专注模式 (distraction-free reading). */
  const [readingMode, setReadingMode] = useState<'focus' | 'learn'>('focus')
  const [lessonFocus, setLessonFocus] = useState(Boolean(passage?.explorer))
  const [largeText, setLargeText] = useState(true)
  const [preReadingOpen, setPreReadingOpen] = useState(false)
  const [glossaryOpen, setGlossaryOpen] = useState(false)

  // Mark the daily 读课文 step complete once the learner has scrolled past 50%
  // of the passage. Guarded so we only write once per page mount.
  const readingMarkedRef = useRef(false)
  const isFocusPassage = (() => {
    if (!passage || !weeklyPlan?.focusLessonKey) return false
    const parsed = parseFocusLessonKey(weeklyPlan.focusLessonKey)
    if (!parsed) return false
    if (parsed.stage && parsed.stage !== passage.stage) return false
    return parsed.unit === passage.unit && parsed.lesson === passage.lesson
  })()
  useEffect(() => {
    if (!showArticle || !isFocusPassage || !weeklyPlan) return
    const today = todayStr()
    const todayProgress = weeklyPlan.progress[today]
    if (todayProgress?.readingDone) {
      readingMarkedRef.current = true
      return
    }
    const onScroll = () => {
      if (readingMarkedRef.current) return
      const container = scrollContainerRef?.current
      const scrolled = container ? container.scrollTop + container.clientHeight : window.scrollY + window.innerHeight
      const total = container ? container.scrollHeight : document.documentElement.scrollHeight
      if (total <= 0) return
      if (scrolled / total >= 0.5) {
        readingMarkedRef.current = true
        const next: WeekDayProgress = {
          ...todayProgress,
          quizDone: todayProgress?.quizDone ?? false,
          readingDone: true,
        }
        void updateDayProgress(today, next)
      }
    }
    onScroll()
    const scrollArea = scrollContainerRef?.current ?? window
    scrollArea.addEventListener('scroll', onScroll, { passive: true })
    return () => scrollArea.removeEventListener('scroll', onScroll)
  }, [isFocusPassage, weeklyPlan, updateDayProgress, scrollContainerRef, showArticle])

  const unitWords = useMemo(() => {
    if (!passage) return [] as WordEntry[]
    return fullVocab.filter(
      (w) => w.stage === passage.stage && w.unit === passage.unit,
    )
  }, [fullVocab, passage])
  const lessonWords = useMemo(() => unitWords.filter((word) => word.lesson === passage?.lesson), [unitWords, passage])

  // 只在同系列内扩展高亮，同名词优先本课词义。回想练习仍只考本课。
  const highlightedWords = useMemo(() => {
    if (!passage) return [] as WordEntry[]
    const passageText = passage.paragraphs.join('\n')
    const series = new Set(readingPassages
      .filter((p) => passage.explorer ? Boolean(p.explorer) : isHouhaiStage(p.stage))
      .map((p) => p.stage))
    const ordered = [
      ...lessonWords,
      ...fullVocab.filter((w) => w.stage === passage.stage),
      ...fullVocab.filter((w) => w.stage && w.stage !== passage.stage && series.has(w.stage)),
    ]
    const seen = new Set<string>()
    return ordered.filter((entry) => {
      const normalized = entry.word.trim().toLowerCase()
      if (!normalized || seen.has(normalized) || !buildEntryRegex(entry).test(passageText)) {
        return false
      }
      seen.add(normalized)
      return true
    })
  }, [fullVocab, lessonWords, passage])

  const visibleWords = lessonFocus ? lessonWords : highlightedWords

  // Recall outcomes drive the cute in-passage decorations (🌸 for correct,
  // 💩 for wrong). Distinct from masteryMap because we want a per-attempt visual
  // even when mastery itself doesn't advance (wrong answer doesn't penalise).
  const [recallOutcomes, setRecallOutcomes] = useState<Record<string, 'correct' | 'wrong'>>({})

  const handleRecallAnswer = useCallback(
    (entry: WordEntry, correct: boolean) => {
      setRecallOutcomes((prev) => ({ ...prev, [wordKey(entry)]: correct ? 'correct' : 'wrong' }))
      recordRecallAttempt(entry, correct)
    },
    [recordRecallAttempt],
  )

  // Recall counts per lesson word — drives lowest-count-first picker rotation
  // and the subtle ✓ⁿ mark on word capsules. Zero = never recalled.
  const recallCounts = useMemo(() => {
    const m: Record<string, number> = {}
    for (const w of lessonWords) {
      const info = masteryMap[wordKey(w)]
      m[wordKey(w)] = info?.reviewHistory?.filter((r) => r.source === 'recall').length ?? 0
    }
    return m
  }, [lessonWords, masteryMap])

  const renderQuizFooter = useCallback(
    (paragraphIndex: number) => {
      if (!passage) return null
      return (
        <ParagraphRecallQuiz
          paragraphText={passage.paragraphs[paragraphIndex]}
          lessonWords={lessonWords}
          masteryMap={masteryMap}
          paragraphKey={`${passage.key}-${paragraphIndex}`}
          onAnswer={handleRecallAnswer}
          recallCounts={recallCounts}
        />
      )
    },
    [passage, lessonWords, masteryMap, handleRecallAnswer, recallCounts],
  )

  if (!passage) {
    return (
      <main className="font-nunito relative z-[1] mx-auto max-w-2xl px-4 py-12 text-center">
        <div className="mb-3 text-4xl">📭</div>
        <h2 className="mb-2 text-xl font-bold text-[var(--wm-text)]">课文不存在</h2>
        <p className="mb-6 text-[var(--wm-text-dim)]">
          所请求的课文 <code>{key}</code> 还没有内容。
        </p>
        <div className="flex flex-wrap justify-center gap-2">
          {readingPassages.map((p) => (
            <Link
              key={p.key}
              href={`/english/words/reading/${p.key}`}
              className="rounded-full bg-[var(--wm-surface)] px-4 py-2 text-sm font-bold text-[var(--wm-text)] ring-1 ring-[var(--wm-border)] transition hover:bg-[var(--wm-surface2)]"
            >
              {p.explorer ? `RE · ${p.explorer.reading}` : `${p.unit} · ${p.lesson}`}
            </Link>
          ))}
        </div>
      </main>
    )
  }

  const lessonTrack = (url: string, label: string): PlayerTrack => ({
    url, label, refLink: `/english/words/reading/${key}`, mediaType: 'audio', source: null,
  })
  const narrationTrack = audioUrl ? lessonTrack(audioUrl, passage.title) : null
  const wordPassage = passage.explorer && stripSelected
    ? findPassage(stripSelected.stage, stripSelected.unit, stripSelected.lesson) ?? passage
    : passage

  async function playLessonAudio(track: PlayerTrack, startAt?: number) {
    setListening(null)
    setNarrationError('')
    setSeekMessage('')
    const request = ++playRequest.current
    setLoadingAudioUrl(track.url)
    try {
      await player.playWhenReady(track, startAt)
    } catch {
      if (request !== playRequest.current) return
      if (track.url === audioUrl) {
        const networkError = audioRef.current?.error?.code === 2 || !navigator.onLine
        stop()
        setNarrationError(networkError ? '网络连接失败，请重试。' : '音频暂时无法播放，请重试。')
      } else {
        setNarrationError('网盘音频暂时无法播放，请重试。')
      }
    } finally {
      if (request === playRequest.current) setLoadingAudioUrl(null)
    }
  }

  function toggleLessonAudio(track: PlayerTrack) {
    if (player.current?.url === track.url && player.isPlaying && !loadingAudioUrl) {
      setListening(null)
      setNarrationError('')
      player.togglePause()
    } else {
      void playLessonAudio(track)
    }
  }

  const cues = readingPassage?.narrationCues
  const canPlayFromSentence = narrationActive && cues?.some(paragraph => paragraph.some(([start, end]) => end > start))

  function playFromSentence() {
    if (!narrationTrack || !cues || !readingRef.current) return
    const scrollBounds = scrollContainerRef?.current?.getBoundingClientRect()
    const top = Math.max(0, scrollBounds?.top ?? 0)
    const bottom = Math.min(window.innerHeight, scrollBounds?.bottom ?? Infinity,
      toolbarRef.current?.getBoundingClientRect().top ?? Infinity)
    for (const sentence of readingRef.current.querySelectorAll<HTMLElement>('[data-narration-cue]')) {
      const cue = /^(\d+)-(\d+)$/.exec(sentence.dataset.narrationCue ?? '')
      if (!cue) continue
      const bounds = sentence.getBoundingClientRect()
      if (bounds.bottom <= top || bounds.top >= bottom) continue
      const interval = cues[Number(cue[1])]?.[Number(cue[2])]
      if (!interval || interval[1] <= interval[0]) {
        setSeekMessage('这段录音没有当前句的时间点。')
        return
      }
      void playLessonAudio(narrationTrack, interval[0])
      return
    }
    setSeekMessage('请先滚动到想听的句子。')
  }

  const toolSize = compactHeader ? '1' : '2'
  const toolTextClass = compactHeader ? 'hidden sm:inline' : undefined
  const renderLessonAudioButton = (slot: 'words' | 'recitation', label: string, size: '1' | '2' | '3') => {
    if (!slots.includes(key + '#' + slot)) return null
    const url = lessonAudioUrl(key, slot)
    const active = player.current?.url === url && player.isPlaying
    const playing = active && !player.isPaused
    const actionLabel = (playing ? '暂停' : '播放') + label
    return (
      <Button
        type="button"
        aria-label={actionLabel}
        aria-pressed={playing}
        onClick={() => toggleLessonAudio(lessonTrack(url, passage.title + ' · ' + label))}
        variant="outline"
        color="orange"
        size={size}
      >
        {slot === 'words' && <LearningIcon name={playing ? 'pause' : 'readAloud'} />}
        {slot === 'words' ? <span className={toolTextClass}>单词</span> : actionLabel}
      </Button>
    )
  }

  const hasSummary = unitWords.length > 0 || Boolean(passage.learningSections?.length)
  const contentTabs = (
    <SegmentedControl.Root
      className="col-start-2 row-start-1 justify-self-end"
      aria-label="课文内容"
      size={toolSize}
      radius="full"
      value={contentTab}
      onValueChange={(tab) => {
        if (tab !== 'article' && tab !== 'summary') return
        if (tab === 'summary' && !hasSummary) return
        setContentTab(tab)
        if (tab === 'summary') setHasOpenedSummary(true)
        const scrollArea = scrollContainerRef?.current ?? window
        scrollArea.scrollTo({ top: 0, behavior: 'instant' })
      }}
    >
      <SegmentedControl.Item value="article" aria-controls="reading-article">文章</SegmentedControl.Item>
      <SegmentedControl.Item
        value="summary"
        aria-controls="reading-summary"
        aria-disabled={!hasSummary}
        className="aria-disabled:cursor-default aria-disabled:opacity-50"
      >
        {passage.explorer ? '练习' : '总结'}
      </SegmentedControl.Item>
    </SegmentedControl.Root>
  )

  return (
    <main ref={readingRef}
      className={`font-nunito relative z-[1] mx-auto w-full max-w-[1280px] px-3 pt-6 pb-32 md:px-4 ${appearance === 'light' ? 'bg-kid-paper text-text-primary' : ''}`}
      style={{ colorScheme: 'light', overflowAnchor: 'none' }}
    >
      {/* 全屏深色背景 —— iPhone Safari 深色模式下,某些浏览器版本会因为
          colorScheme: light 把父布局的 var(--wm-bg) 渲染异常;这里显式贴一层
          原色,白色阅读卡在深底上对比更突出。 */}
      {appearance === 'dark' && <div aria-hidden className="fixed inset-0 -z-10 bg-[var(--wm-bg)]" />}

      {/* Page header */}
      <div ref={lessonHeaderStartRef} className="pointer-events-none -mb-px h-px" aria-hidden="true" />
      <Theme
        ref={lessonHeaderRef}
        appearance="light"
        hasBackground={false}
        className={`sticky z-20 mb-5 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 bg-amber-50 sm:gap-x-4 ${
          compactHeader
            ? 'rounded-b-xl border-b border-orange-200/60 px-2 py-1.5 sm:px-4'
            : 'rounded-2xl p-4 ring-1 ring-orange-200/60 sm:p-5'
        }`}
        style={{ top: headerOffset }}
      >
        <div className={compactHeader ? 'hidden' : 'col-start-1 row-start-1 flex flex-wrap items-center gap-1.5'}>
          <div className="inline-flex items-center gap-1.5">
            {showBackLink && (
              <Link
                href={`/english/words/reading?collection=${passage.explorer ? 're' : 'houhai'}&volume=${encodeURIComponent(passage.stage)}`}
                className="inline-flex shrink-0 items-center gap-1 rounded-full bg-white px-2.5 py-1 text-[11px] font-bold text-orange-700 ring-1 ring-orange-200 transition hover:-translate-x-0.5 hover:bg-white"
                aria-label="返回阅读列表"
              >
                <span className="text-[14px] leading-none">←</span>
                <span>返回</span>
              </Link>
            )}
            <div className="inline-flex items-center gap-1.5 rounded-full bg-white px-2.5 py-0.5 text-[11px] font-bold tracking-wide text-orange-700 ring-1 ring-orange-200">
              📖 {passage.explorer ? `RE · ${passage.explorer.reading}` : `${passage.unit} · ${passage.lesson}`}
            </div>
          </div>
          <Button
            onClick={() => {
              setPreReadingOpen((open) => !showArticle || !open)
              setContentTab('article')
            }}
            title="阅读前测 · 测一下全部词"
            aria-label="阅读前测"
            aria-pressed={showArticle && preReadingOpen}
            variant={showArticle && preReadingOpen ? 'solid' : 'outline'}
            color={showArticle && preReadingOpen ? 'sky' : 'orange'}
            size="1"
          >
            <span className="text-[13px] leading-none">📋</span>
            <span>预习</span>
          </Button>
          {passage.glossary && passage.glossary.length > 0 && (
            <Button
              onClick={() => setGlossaryOpen((v) => !v)}
              title="难点词 · 阅读辅助查词"
              aria-label="难点词"
              aria-pressed={glossaryOpen}
              variant={glossaryOpen ? 'solid' : 'outline'}
              color={glossaryOpen ? 'gray' : 'orange'}
              size="1"
            >
              <span className="text-[13px] leading-none">📒</span>
              <span>难点词</span>
              <span
                className={`ml-0.5 inline-flex h-4 min-w-[1rem] items-center justify-center rounded-full px-1 text-[9px] font-extrabold ${
                  glossaryOpen
                    ? 'bg-white/25 text-white'
                    : 'bg-orange-100 text-orange-700 ring-1 ring-orange-200'
                }`}
              >
                {passage.glossary.length}
              </span>
            </Button>
          )}
        </div>

        <h1 className={compactHeader ? 'sr-only' : 'font-fredoka col-span-2 row-start-2 mt-3 text-2xl font-bold text-gray-900 sm:text-3xl'}>
          <span
            data-narration-cue="title"
            className={target === 'title' ? 'rounded bg-amber-100 text-[1.08em]' : undefined}
          >
            {passage.title}
          </span>
          <span className={compactHeader ? 'hidden' : 'ml-2 inline-flex items-center align-middle empty:hidden'}>
            {clipButton('title')}
          </span>
        </h1>
        <div className={compactHeader ? 'col-start-1 row-start-1 min-w-0' : 'col-span-2 row-start-3 mt-3 flex flex-col items-start gap-3 lg:flex-row lg:items-center lg:justify-between'}>
          <div className={compactHeader ? 'hidden' : 'flex flex-wrap gap-x-4 gap-y-1.5 text-[12px] text-gray-600'}>
            {LEGEND.map((l) => (
              <div key={l.level} className="flex items-center gap-1.5">
                <span className={`inline-block h-2 w-2 rounded-full ${l.dot}`} />
                <span>{l.label}</span>
              </div>
            ))}
          </div>
          <div className={compactHeader ? 'flex min-w-0 items-center gap-1.5 overflow-x-auto py-0.5 sm:gap-2' : 'flex w-full flex-wrap items-center gap-2 lg:w-auto'}>
            {clips.length > 0 && (
              <Button
                type="button"
                aria-label="听记"
                onClick={() => selectClip(clipIndex, true)}
                variant="outline"
                color="orange"
                size={toolSize}
                className="shrink-0"
              >
                <LearningIcon name="listen" />
                <span className={toolTextClass}>听记</span>
              </Button>
            )}
            {passage.explorer && (
              <ReadingExplorerVideo
                explorer={passage.explorer}
                compact={compactHeader}
                onOpen={() => {
                  playRequest.current += 1
                  setLoadingAudioUrl(null)
                  setListening(null)
                  setListeningPaused(true)
                  stop()
                }}
              />
            )}
            {!showArticle && passage.explorer?.figure && (
              <ReadingExplorerFigure figure={passage.explorer.figure} toolbar={toolSize} />
            )}
            <Button
              type="button"
              onClick={() => window.open(`/english/words/reading/${passage.key}/print`, '_blank')}
              aria-label="打印"
              title="打开适合打印的课文版"
              variant="outline"
              color="gray"
              size={toolSize}
              className="shrink-0"
            >
              <LearningIcon name="print" />
              <span className={toolTextClass}>打印</span>
            </Button>
            <div className={compactHeader ? 'flex shrink-0 items-center gap-1.5 sm:gap-2' : 'flex max-w-full flex-wrap items-center gap-2'}>
              <Button
                type="button"
                disabled={loadingNarration}
                aria-busy={loadingNarration}
                aria-label={
                  loadingNarration
                    ? '正在加载朗读'
                    : !audioUrl
                      ? '暂无朗读音频'
                      : narrationPlaying
                        ? '暂停朗读'
                        : '播放朗读'
                }
                aria-pressed={narrationPlaying}
                title={
                  !audioUrl ? '暂无朗读音频' : narrationPlaying ? '暂停朗读' : '使用底部播放器朗读'
                }
                onClick={() => {
                  if (!narrationTrack) {
                    setListening(null)
                    setNarrationError('')
                    window.alert('未找到本课朗读音频')
                    return
                  }
                  setTimingRequest(request => request + 1)
                  toggleLessonAudio(narrationTrack)
                }}
                variant={narrationPlaying ? 'solid' : 'outline'}
                color="orange"
                size={toolSize}
                loading={loadingNarration}
              >
                <LearningIcon name={narrationPlaying ? 'pause' : 'readAloud'} />
                <span className={toolTextClass}>{narrationPlaying ? '暂停朗读' : '朗读'}</span>
              </Button>
              {renderLessonAudioButton('words', '全部单词音频', toolSize)}
            </div>
            <label className={`inline-flex shrink-0 items-center whitespace-nowrap font-bold text-gray-700 ${compactHeader ? 'gap-1 text-xs sm:gap-2 sm:text-sm' : 'gap-2 text-sm'}`}>
              <Switch checked={largeText} onCheckedChange={setLargeText} color="orange" size={toolSize} />
              大字
            </label>
            <label className={`ml-auto inline-flex shrink-0 items-center whitespace-nowrap font-bold text-gray-700 ${compactHeader ? 'gap-1 text-xs sm:gap-2 sm:text-sm' : 'gap-2 text-sm'}`}>
              <Switch checked={lessonFocus} onCheckedChange={setLessonFocus} color="orange" size={toolSize} />
              只看本课词
            </label>
          </div>
        </div>
        {contentTabs}
      </Theme>

      {renderLessonAudioButton('recitation', '背诵音频', '3')}
      {(playbackError || narrationError || ((isHouhaiStage(passage.stage) || passage.explorer) && baiduError)) && (
        <p role="alert" className="my-3 text-sm text-red-700">
          {playbackError || narrationError || baiduError}
        </p>
      )}

      {/* 阅读前测 · 由标题卡内「📋 前测」芯片触发,关闭后页面回归纯粹 */}
      <PreReadingRecall
        open={showArticle && preReadingOpen}
        onClose={() => setPreReadingOpen(false)}
        passage={passage}
        lessonWords={lessonWords}
        masteryMap={masteryMap}
        recallCounts={recallCounts}
        onAnswer={handleRecallAnswer}
        onWordClick={setStripSelected}
      />

      {/* 难点词面板 · 由标题卡内「📒 难点词」芯片触发,字典式查询 */}
      <GlossaryPanel
        open={glossaryOpen}
        onClose={() => setGlossaryOpen(false)}
        glossary={passage.glossary ?? []}
      />

      <div id="reading-article" hidden={!showArticle}>
        <Theme appearance="light" hasBackground={false} className="ring-kid-line rounded-2xl bg-white p-5 ring-1 sm:p-7">
          <PassageView
            passage={readingPassage ?? passage}
            canSaveHardWords
            lessonWords={visibleWords}
            masteryMap={masteryMap}
            focusWord={focusWord}
            listeningTarget={target}
            listeningCollapsed={!listeningOpen || listeningCollapsed}
            renderClipButton={clips.length ? clipButton : undefined}
            narrationRef={
              showArticle && narrationActive && !listeningOpen && (listening?.key !== key || narrationPlaying)
                ? player.audioRef
                : undefined
            }
            recallOutcomes={recallOutcomes}
            recallCounts={recallCounts}
            mode={readingMode}
            largeText={largeText}
            sourceLegendActions={
              <SegmentedControl.Root
                aria-label="阅读模式"
                size="2"
                radius="full"
                value={readingMode}
                onValueChange={(mode) => {
                  if (mode === 'learn' || mode === 'focus') setReadingMode(mode)
                }}
              >
                <SegmentedControl.Item value="learn" aria-label="学习模式" title="段落末出现遮词回想题，掌握度会更新">
                  <Flex as="span" align="center" justify="center" gap="1">
                    <LearningIcon name="learn" />
                    学习
                  </Flex>
                </SegmentedControl.Item>
                <SegmentedControl.Item value="focus" aria-label="专注阅读模式" title="只显示词高亮，纯阅读不打断">
                  <Flex as="span" align="center" justify="center" gap="1">
                    <LearningIcon name="focus" />
                    专注
                  </Flex>
                </SegmentedControl.Item>
              </SegmentedControl.Root>
            }
            renderParagraphFooter={readingMode === 'learn' ? renderQuizFooter : undefined}
          />
        </Theme>

        {passage.explorer?.figure && (
          <ReadingExplorerFigure
            figure={passage.explorer.figure}
            onListen={narrationTrack ? (start) => void playLessonAudio(narrationTrack, start) : undefined}
          />
        )}

        {/* 补考区:列出本课还没被段落回想题考过的词,可选完成 */}
        {readingMode === 'learn' && lessonWords.length > 0 && (
          <UncoveredWordsReview
            passage={passage}
            lessonWords={lessonWords}
            recallCounts={recallCounts}
            onAnswer={handleRecallAnswer}
          />
        )}
      </div>

      <div id="reading-summary" hidden={showArticle}>
        {hasSummary && hasOpenedSummary && (
          <DarkScope appearance="light">
            <ReadingLearningSections
              startWithWriting={openWriting}
              explorer={Boolean(passage.explorer)}
              houhaiLessonKey={isHouhaiStage(passage.stage) ? passage.key : undefined}
              sections={passage.learningSections ?? []}
              vocab={fullVocab}
              lessonWords={lessonWords}
              unitWords={unitWords}
              defaultOpen
              onWordClick={setStripSelected}
            />
          </DarkScope>
        )}
      </div>

      <WordPopup
        entry={stripSelected}
        entries={wordPassage === passage ? lessonWords : unitWords.filter(w => w.lesson === wordPassage.lesson)}
        passage={wordPassage}
        actions={stripSelected && <SaveReadingHardWordButton passage={wordPassage} term={stripSelected.word}
          sentence={findSentenceForWord(wordPassage, stripSelected)?.sentence ?? ''} />}
        mastery={stripSelected ? masteryMap[wordKey(stripSelected)] : undefined}
        onEntryChange={setStripSelected}
        onClose={() => setStripSelected(null)}
      />
      <div ref={toolbarRef} className="pointer-events-none fixed inset-x-0 bottom-0 z-50 mx-auto w-full max-w-[42rem] px-3 pb-3 [--player-toolbar-max-height:min(41dvh,17rem)]">
        <ReadingPlaybackToolbar player={player}
          hidden={!player.current || listeningOpen || (listeningActive && !listeningPaused)}
          loading={Boolean(loadingAudioUrl)} minimized={playerMinimized} onMinimizedChange={setPlayerMinimized}
          onTogglePlayback={() => { if (player.current) toggleLessonAudio(player.current) }}
          onRestart={() => { if (player.current) void playLessonAudio(player.current, 0) }}
          onPlayFromSentence={canPlayFromSentence ? playFromSentence : undefined}
          listening={clips.length ? { label: '听记', actionLabel: '打开听记', open: () => selectClip(clipIndex, true) } : undefined}
          showSingleTrackControls message={seekMessage}
        />
      </div>
      {listeningActive && clips[clipIndex] && (
        <DarkScope appearance="light">
          <ListeningDrawer
            panelOpen={listeningOpen}
            clips={clips}
            index={clipIndex}
            replayRequest={clipReplayRequest}
            onLoadingClipChange={setLoadingClipIndex}
            onMissingSource={markMissing}
            select={showClip}
            close={closeListening}
            collapsed={listeningCollapsed}
            setCollapsed={setListeningCollapsed}
            paused={listeningPaused}
            setPaused={setListeningPaused}
            selected={selectedClips}
            setSelected={setSelectedClips}
            largeText={largeText}
          />
        </DarkScope>
      )}
    </main>
  )
}
