'use client'

import { Fragment, useEffect, useMemo, useRef, useState, type RefObject, type ReactNode } from 'react'
import type { WordEntry, WordMasteryMap } from '@rosie/core'
import type { GlossaryWord, ReadingPassage } from '../../utils/reading-data'
import { readingSegments } from '../../utils/listening-clips'
import type { StoryChapter, StoryIllustration, StorySentence } from '../../utils/story-types'
import { hasSeparateStoryChapterNumber } from '../../utils/story-types'
import {
  buildEntryMatchRegex,
  buildEntryRegex,
  buildGlossaryRegex,
  findSentenceForWord,
  resolveGlossaryMatch,
  resolveWordFormMatch,
} from '../../utils/reading-data'
import type { WordFormMatch } from '../../utils/word-forms'
import { wordKey } from '../../utils/english-helpers'
import { getWordMasteryLevel, type MasteryLevel } from '@rosie/core'
import WordPopup, { type WordSourceContext } from './WordPopup'
import GlossaryPopup from './GlossaryPopup'
import StoryIllustrationFigure from './StoryIllustrationFigure'
import SaveReadingHardWordButton from './SaveReadingHardWordButton'
import TextbookSelectionToolbar from './TextbookSelectionToolbar'
import HardWordDetails from '../words/HardWordDetails'
import { useHardWords } from '../../hooks/useHardWords'
import { hardWordHighlight } from '../../utils/hard-words'

interface PassageViewProps {
  passage: ReadingPassage
  lessonWords: WordEntry[]
  masteryMap: WordMasteryMap
  focusWord?: string | null
  /**
   * Per-word recall outcome (keyed by `wordKey(entry)`).
   * Drives the cute floral / 粑粑 decoration on matched words.
   */
  recallOutcomes?: Record<string, 'correct' | 'wrong'>
  /** Cross-session recall count per word key. Renders ✓ⁿ subtly on word capsules. */
  recallCounts?: Record<string, number>
  /** Reading mode — drives capsule styling intensity.
   *  'learn' = full color capsule. 'focus' = subtle bold + tint, no bg. */
  mode?: 'learn' | 'focus'
  sourceLegendActions?: ReactNode
  cefrLabels?: ReadonlyMap<string, string>
  /** Optional render slot injected at the end of each paragraph (e.g. recall quiz). */
  renderParagraphFooter?: (paragraphIndex: number) => ReactNode
  /** Optional sentence anchors for continuous Story reading/bookmarks. */
  listeningTarget?: string
  listeningCollapsed?: boolean
  renderClipButton?: (cue: string) => ReactNode
  narrationRef?: RefObject<HTMLVideoElement | null>
  sentenceGroups?: StorySentence[][]
  storyChapter?: Pick<StoryChapter, 'key' | 'number' | 'title' | 'castPrefaceParagraphs' | 'illustrations' | 'summary' | 'pinyin'>
  storyLanguage?: 'en' | 'zh'
  showStoryPinyin?: boolean
  storySectionUnit?: '章' | '节'
  storySpeakingId?: string
  storyFlashId?: string
  storyReadingSentenceId?: string
  storyWordLocation?: { sentenceId: string; form: string }
  storyParagraphInsert?: { index: number; content: ReactNode }
  largeText?: boolean
  canSaveHardWords?: boolean
}

const LEVEL_CLASS: Record<MasteryLevel, string> = {
  0: 'bg-amber-200 text-amber-900 border-b-2 border-amber-500 hover:bg-amber-300',
  1: 'bg-sky-100 text-sky-900 border-b-2 border-sky-400 hover:bg-sky-200',
  2: 'bg-violet-100 text-violet-900 border-b border-violet-400 hover:bg-violet-200',
  3: 'bg-emerald-50 text-emerald-800 border-b border-emerald-300 hover:bg-emerald-100',
}

// Focus mode — minimal: no bg, bold + a mastery-tinted text color so the kid
// still sees "this is a key word" but the reading flow isn't interrupted.
const LEVEL_CLASS_FOCUS: Record<MasteryLevel, string> = {
  0: 'font-extrabold text-amber-700 hover:bg-amber-50',
  1: 'font-extrabold text-sky-700 hover:bg-sky-50',
  2: 'font-extrabold text-violet-700 hover:bg-violet-50',
  3: 'font-extrabold text-emerald-700 hover:bg-emerald-50',
}

const SOURCE_STYLES = [
  { dot: 'bg-rose-400' },
  { dot: 'bg-sky-400' },
  { dot: 'bg-violet-400' },
  { dot: 'bg-orange-400' },
  { dot: 'bg-teal-400' },
] as const

function sourceStyle(stage: string | undefined) {
  const source = stage?.trim() || '未分级'
  let hash = 0
  for (const char of source) hash = (hash * 31 + char.charCodeAt(0)) >>> 0
  return SOURCE_STYLES[hash % SOURCE_STYLES.length]
}

function slugForWord(word: string, paragraphIndex: number, occurrence: number): string {
  const slug = word
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
  return `pw-${paragraphIndex}-${slug}-${occurrence}`
}

const SUP_DIGITS = '⁰¹²³⁴⁵⁶⁷⁸⁹'
function toSuperscript(n: number): string {
  return String(n)
    .split('')
    .map((d) => SUP_DIGITS[Number(d)] ?? d)
    .join('')
}

function renderPinyin(text: string, annotations: NonNullable<StoryChapter['pinyin']>[number], start: number) {
  let cursor = start
  return Array.from(text, (character) => {
    const offset = cursor
    cursor += character.length
    const pinyin = annotations[offset]
    return pinyin ? (
      <ruby key={offset}>
        {character}<rt aria-hidden="true" className="select-none text-[0.55em] text-text-secondary">{pinyin}</rt>
      </ruby>
    ) : character
  })
}

function storyTermMatch(text: string, form: string, language?: 'en' | 'zh') {
  const pattern = form.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    .replace(/['’]/g, "['’]").replace(/[-‐‑–]/g, '[-‐‑–]').replace(/\s+/g, '\\s+')
  const exact = language === 'en' ? new RegExp(`(?<![\\p{L}\\p{N}])${pattern}(?![\\p{L}\\p{N}])`, 'iu').exec(text) : null
  return exact ?? new RegExp(pattern, 'iu').exec(text)
}

export default function PassageView({
  passage,
  lessonWords,
  masteryMap,
  focusWord,
  recallOutcomes,
  recallCounts,
  mode = 'learn',
  sourceLegendActions,
  cefrLabels,
  renderParagraphFooter,
  listeningTarget,
  listeningCollapsed = false,
  renderClipButton,
  narrationRef,
  sentenceGroups,
  storyChapter,
  storyLanguage,
  showStoryPinyin = false,
  storySectionUnit = '章',
  storySpeakingId,
  storyFlashId,
  storyReadingSentenceId,
  storyWordLocation,
  storyParagraphInsert,
  largeText = false,
  canSaveHardWords = false,
}: PassageViewProps) {
  const listeningHighlight = listeningCollapsed
    ? 'box-decoration-clone rounded-sm bg-[#fde68a]'
    : 'box-decoration-clone rounded-sm bg-amber-50'
  const levelClass = mode === 'focus' ? LEVEL_CLASS_FOCUS : LEVEL_CLASS
  const [selected, setSelected] = useState<WordEntry | null>(null)
  const selectedCefrLevel = selected?.headwordId ? cefrLabels?.get(selected.headwordId) : undefined
  const [selectedMatch, setSelectedMatch] = useState<WordFormMatch | null>(null)
  const [glossarySelected, setGlossarySelected] = useState<GlossaryWord | null>(null)
  const [sourceContext, setSourceContext] = useState<WordSourceContext>()
  const [hardSelection, setHardSelection] = useState<{ key: string; context: WordSourceContext; entry?: WordEntry }>()
  const { match: matchHardWords, savedWords } = useHardWords(storyLanguage !== 'zh')
  const hardSources = hardSelection ? savedWords.get(hardSelection.key)?.sources ?? [] : []
  const savedCurrentQuote = hardSources.some(
    (source) => source.kind === 'reading' && source.href.endsWith('/' + encodeURIComponent(passage.key))
      && source.sentence === hardSelection?.context.sentence,
  )
  const containerRef = useRef<HTMLDivElement>(null)

  const [activeCue, setActiveCue] = useState('')
  useEffect(() => {
    const media = narrationRef?.current
    const cues = passage.narrationCues
    if (!media || !cues) {
      setActiveCue('')
      return
    }
    const sync = () => {
      const time = media.currentTime
      for (const [paragraph, intervals] of cues.entries()) {
        const sentence = intervals.findIndex(([start, end]) => time >= start && time < end)
        if (sentence >= 0) {
          setActiveCue(`${paragraph}-${sentence}`)
          return
        }
      }
      setActiveCue('')
    }
    sync()
    media.addEventListener('timeupdate', sync)
    media.addEventListener('seeking', sync)
    return () => {
      media.removeEventListener('timeupdate', sync)
      media.removeEventListener('seeking', sync)
    }
  }, [narrationRef, passage])

  useEffect(() => {
    if (!activeCue) return
    const sentence = containerRef.current?.querySelector(`[data-narration-cue="${activeCue}"]`)
    if (!sentence) return
    const rect = sentence.getBoundingClientRect()
    if (rect.top < 80 || rect.bottom > window.innerHeight - 150) {
      sentence.scrollIntoView({ block: 'center', behavior: 'instant' })
    }
  }, [activeCue])

  const regex = useMemo(() => buildEntryMatchRegex(lessonWords), [lessonWords])

  const glossary = useMemo(() => passage.glossary ?? [], [passage.glossary])
  const glossaryRegex = useMemo(() => buildGlossaryRegex(glossary), [glossary])
  const sourceStages = useMemo(
    () => [...new Set(lessonWords.map((word) => word.stage?.trim() || '未分级'))],
    [lessonWords],
  )
  const showSourceLegend = sourceStages.length > 1 || (Boolean(sourceLegendActions) && sourceStages.length === 1)

  // Handle ?focus=<word> scroll-to-paragraph + flash.
  const [flashId, setFlashId] = useState<string | null>(null)
  useEffect(() => {
    if (!focusWord || !containerRef.current) return
    const target = lessonWords.find((w) => w.word.toLowerCase() === focusWord.toLowerCase())
    if (!target) return
    let id: string | null = null
    for (let pi = 0; pi < passage.paragraphs.length; pi++) {
      const test = buildEntryRegex(target)
      if (test.test(passage.paragraphs[pi])) {
        id = slugForWord(target.word, pi, 0)
        break
      }
    }
    if (!id) return
    const el = document.getElementById(id)
    if (!el) return
    el.scrollIntoView({ behavior: 'smooth', block: 'center' })
    let timer: number | undefined
    const frame = requestAnimationFrame(() => {
      setFlashId(id)
      timer = window.setTimeout(() => setFlashId(null), 2200)
    })
    return () => {
      cancelAnimationFrame(frame)
      window.clearTimeout(timer)
      setFlashId(null)
    }
  }, [focusWord, lessonWords, passage])

  // Scan plain (non-lessonWord) text for glossary matches and turn them into
  // gray dotted-underline buttons. Used for every text slice that isn't
  // claimed by the lessonWord pipeline, so the two pipelines never collide.
  const renderGlossary = (text: string, keyPrefix: string, sentence: string): ReactNode[] => {
    if (!glossaryRegex) return [text]
    const re = new RegExp(glossaryRegex.source, glossaryRegex.flags)
    const out: ReactNode[] = []
    let lastIdx = 0
    let m: RegExpExecArray | null
    while ((m = re.exec(text)) !== null) {
      if (m.index > lastIdx) out.push(text.slice(lastIdx, m.index))
      const matched = m[0]
      const gw = resolveGlossaryMatch(matched, glossary)
      if (!gw) {
        out.push(matched)
      } else {
        // Proper nouns = italic + lighter underline; common difficulty words =
        // bolder dotted underline. Story mode fills difficulty words with a
        // solid orange marker so the sentence panel cue is visible; textbook
        // mode stays color-neutral to not compete with lessonWord capsules.
        const isProper = !!gw.isProperNoun
        const cls = isProper
          ? 'italic underline decoration-dotted decoration-slate-300 underline-offset-2 text-slate-700/85 hover:text-slate-900 hover:bg-slate-100/60'
          : storyChapter
            ? 'bg-orange-200 text-orange-950 underline decoration-dotted decoration-orange-600 underline-offset-2 hover:bg-orange-300'
            : 'underline decoration-dotted decoration-slate-400 underline-offset-2 text-slate-700/90 hover:text-slate-900 hover:bg-slate-100/60'
        out.push(
          // native-ok: 嵌在课文段落中的行内难点词（虚线下划线文本），Radix Button 会破坏文字排版
          <button
            key={`${keyPrefix}-g-${m.index}`}
            onClick={() => {
              setGlossarySelected(gw)
              setSourceContext({ title: passage.title, sentence, matchedForm: matched })
            }}
            className={`cursor-pointer rounded-sm px-0.5 transition-colors ${cls}`}
            title={`难点词 · ${gw.meaningCn}`}
          >
            {matched}
          </button>,
        )
      }
      lastIdx = m.index + matched.length
      if (m.index === re.lastIndex) re.lastIndex++
    }
    if (lastIdx < text.length) out.push(text.slice(lastIdx))
    return out
  }

  const renderParagraph = (
    text: string,
    paragraphIndex: number,
    occurrenceMap = new Map<string, number>(),
    sentence = text,
  ): ReactNode => {
    if (!regex) return renderGlossary(text, `p${paragraphIndex}`, sentence)
    // Reset regex state (it has /g flag in some constructions)
    const re = new RegExp(regex.source, regex.flags)
    const parts: ReactNode[] = []
    let lastIndex = 0
    let m: RegExpExecArray | null

    while ((m = re.exec(text)) !== null) {
      if (m.index > lastIndex) {
        parts.push(
          ...renderGlossary(text.slice(lastIndex, m.index), `p${paragraphIndex}-pre${m.index}`, sentence),
        )
      }
      const matched = m[0]
      const wordFormMatch = resolveWordFormMatch(matched, lessonWords)
      const entry = wordFormMatch?.entry
      if (!entry || !wordFormMatch) {
        parts.push(...renderGlossary(matched, `p${paragraphIndex}-m${m.index}`, sentence))
      } else {
        const level = getWordMasteryLevel(masteryMap[wordKey(entry)]?.correct ?? 0)
        const occKey = entry.word.toLowerCase()
        const occ = occurrenceMap.get(occKey) ?? 0
        occurrenceMap.set(occKey, occ + 1)
        const id = slugForWord(entry.word, paragraphIndex, occ)
        // Focus mode skips per-session recall outcome decorations (🌸/💩) —
        // those belong to learn mode; focus is for distraction-free reading.
        const outcome = mode === 'focus' ? undefined : recallOutcomes?.[wordKey(entry)]
        const outcomeClass =
          outcome === 'correct'
            ? 'recall-mark-correct'
            : outcome === 'wrong'
              ? 'recall-mark-wrong'
              : ''
        const recalls = recallCounts?.[wordKey(entry)] ?? 0
        const source = entry.stage?.trim() || '未分级'
        const cefrLevel = entry.headwordId ? cefrLabels?.get(entry.headwordId) : undefined
        const isCurrentLesson =
          entry.stage === passage.stage &&
          entry.unit === passage.unit &&
          entry.lesson === passage.lesson
        const lessonEmphasisClass = isCurrentLesson ? 'font-black' : 'opacity-80 hover:opacity-100'
        parts.push(
          // native-ok: 嵌在课文段落中的行内高亮生词（按掌握度着色），Radix Button 会破坏文字排版
          <button
            key={`${id}-${m.index}`}
            id={id}
            onClick={() => {
              setSelected(entry)
              setSelectedMatch(wordFormMatch)
              setSourceContext({ title: passage.title, sentence, matchedForm: matched })
            }}
            className={`relative inline cursor-pointer rounded-md px-1 py-[0.08em] leading-[1.25] font-bold transition-colors ${levelClass[level]} ${lessonEmphasisClass} ${outcomeClass} ${flashId === id ? 'reading-flash' : ''}`}
            title={`${cefrLevel ? `CEFR ${cefrLevel}` : isCurrentLesson ? '本课重点词' : `来自 ${source} 词库`} · 点击查看词卡`}
          >
            {matched}
            {isCurrentLesson && mode === 'focus' && (
              <span
                aria-hidden
                className="absolute bottom-0 left-1/2 h-1 w-1 -translate-x-1/2 rounded-full bg-orange-400/50"
              />
            )}
            {recalls > 0 && (
              <span
                aria-hidden
                title={`已回想 ${recalls} 次`}
                className="ml-0.5 align-super text-[9px] leading-none font-extrabold text-emerald-600/70"
              >
                ✓{recalls >= 2 ? toSuperscript(recalls) : ''}
              </span>
            )}
          </button>,
        )
      }
      lastIndex = m.index + matched.length
      if (m.index === re.lastIndex) re.lastIndex++ // safeguard against empty matches
    }
    if (lastIndex < text.length) {
      parts.push(...renderGlossary(text.slice(lastIndex), `p${paragraphIndex}-tail`, sentence))
    }
    return parts
  }

  const renderHardWords = (
    text: string,
    fallback: (slice: string) => ReactNode,
    sentence = text,
    paragraphIndex?: number,
    occurrences?: Map<string, number>,
  ): ReactNode => {
    const matches = matchHardWords(text)
    if (!matches.length) return fallback(text)
    const parts: ReactNode[] = []
    let cursor = 0
    for (const match of matches) {
      if (cursor < match.index) {
        parts.push(<Fragment key={cursor}>{fallback(text.slice(cursor, match.index))}</Fragment>)
      }
      const entry = resolveWordFormMatch(match.text, lessonWords)?.entry
      const glossaryEntry = entry ? undefined : resolveGlossaryMatch(match.text, glossary)
      const knownEntry = entry ?? (glossaryEntry ? {
        word: glossaryEntry.word, unit: '', lesson: '', ipa: glossaryEntry.ipa,
        explanation: glossaryEntry.meaningEn ?? '',
        chineseDef: glossaryEntry.meaningCn,
      } : undefined)
      let id: string | undefined
      if (entry && occurrences && paragraphIndex !== undefined) {
        const key = entry.word.toLowerCase()
        const count = occurrences.get(key) ?? 0
        occurrences.set(key, count + 1)
        id = slugForWord(entry.word, paragraphIndex, count)
      }
      const context = { title: passage.title, sentence, matchedForm: match.text }
      parts.push(
        // native-ok: 正文里的行内难词高亮需要随句子自然换行
        <button key={'hard-' + match.index} id={id} type="button" className={hardWordHighlight + ' inline cursor-pointer' + (flashId === id ? ' reading-flash' : '')}
          title="难词本 · 查看详情" onClick={() => setHardSelection({ key: match.key, context, entry: knownEntry })}>
          {match.text}
        </button>,
      )
      cursor = match.index + match.text.length
    }
    if (cursor < text.length) parts.push(<Fragment key={cursor}>{fallback(text.slice(cursor))}</Fragment>)
    return parts
  }

  const renderTextbookParagraph = (text: string, index: number) => {
    const cues = passage.narrationCues?.[index]
    const occurrences = new Map<string, number>()
    const renderSentence = (sentence: string) => renderHardWords(sentence,
      (slice) => renderParagraph(slice, index, occurrences, sentence), sentence, index, occurrences)
    const sentences = readingSegments(passage, index)
    if (!renderClipButton && (!cues || sentences.length !== cues.length)) {
      return text.split(/((?<=[.!?])\s+|\n)/u).map((part, i) => <Fragment key={i}>
        {i % 2 === 0 ? renderSentence(part) : part}
      </Fragment>)
    }
    return sentences.map((sentence, i) => {
      const cue = `${index}-${i}`
      return (
        <span
          key={cue}
          data-narration-cue={cue}
          className={
            cue === listeningTarget
              ? listeningHighlight
              : cue === activeCue
                ? 'rounded bg-amber-100 box-decoration-clone text-[1.08em]'
                : undefined
          }
        >
          {renderSentence(sentence)}
          {renderClipButton?.(cue)}{' '}
        </span>
      )
    })
  }

  const prefaceCount = storyChapter?.castPrefaceParagraphs ?? 0
  const castPreface = sentenceGroups?.slice(0, prefaceCount) ?? []
  const bodyOffset = castPreface.length ? prefaceCount + 1 : 0
  const storyTextColumn = storyChapter && storyLanguage === 'en' ? 'mx-auto max-w-[760px]' : undefined
  const storyEnTextSize = storyChapter && storyLanguage === 'en'
    ? (largeText ? 'text-[28px] sm:text-[30px]' : 'text-[22px] sm:text-[24px]')
    : (largeText ? 'text-[26px] sm:text-[28px]' : 'text-[20px] sm:text-[22px]')

  const renderStorySentence = (sentence: StorySentence, paragraphIndex: number, displayText?: ReactNode,
    renderSlice?: (text: string, offset: number) => ReactNode) => {
    const word = storyWordLocation?.sentenceId === sentence.id ? storyWordLocation.form : undefined
    const text = typeof displayText === 'string' ? displayText : sentence.text
    const match = word ? storyTermMatch(text, word, storyLanguage) : null
    const occurrences = new Map<string, number>()
    const index = paragraphIndex * 1000 + sentence.index
    const render = renderSlice ?? ((part: string) => renderHardWords(part,
      (slice) => displayText === undefined ? renderParagraph(slice, index, occurrences, sentence.text) : slice,
      sentence.text, index, occurrences))
    const content = match ? (
      <>
        {render(text.slice(0, match.index), 0)}
        <mark data-story-located-word>{render(match[0], match.index)}</mark>
        {render(text.slice(match.index + match[0].length), match.index + match[0].length)}
      </>
    ) : displayText !== undefined && typeof displayText !== 'string' ? displayText : render(text, 0)
    return <Fragment key={sentence.id}>
      <span
        id={sentence.id}
        data-chapter-key={passage.lesson}
        data-story-sentence={paragraphIndex >= bodyOffset ? 'body' : ''}
        data-story-speaking={storySpeakingId === sentence.id ? '' : undefined}
        data-story-preview={listeningTarget === sentence.id ? '' : undefined}
        data-story-located-sentence={word ? '' : undefined}
        data-sentence-index={sentence.index}
        data-sentence-text={sentence.text}
        aria-current={storyReadingSentenceId === sentence.id ? 'step' : undefined}
        className={storyFlashId === sentence.id ? 'scroll-mt-2 reading-flash' : 'scroll-mt-2'}
      >
        {content}
      </span>
      {paragraphIndex >= bodyOffset && renderClipButton?.(sentence.id)}
      {storyLanguage !== 'zh' && ' '}
    </Fragment>
  }

  const renderStoryParagraph = (sentences: StorySentence[], text: string, paragraphIndex: number) => {
    const annotations = showStoryPinyin ? storyChapter?.pinyin?.[paragraphIndex] : undefined
    let offset = 0
    return sentences.map((sentence) => {
      const start = text.indexOf(sentence.text, offset)
      if (start < 0) return renderStorySentence(sentence, paragraphIndex)
      const lineBreak = text.slice(offset, start).includes('\n')
      offset = start + sentence.text.length
      const content = renderStorySentence(sentence, paragraphIndex, undefined,
        annotations ? (part, position) => renderPinyin(part, annotations, start + position) : undefined)
      return lineBreak ? <Fragment key={sentence.id}><br />{content}</Fragment> : content
    })
  }

  const [spokenNumber, spokenTitle] = bodyOffset ? sentenceGroups?.[prefaceCount] ?? [] : []
  const chapterNumber = storyChapter && hasSeparateStoryChapterNumber(storyChapter)
    ? `第 ${storyChapter.number} ${storySectionUnit}`
    : ''
  const illustrationsByParagraph = new Map<number, StoryIllustration[]>()
  for (const illustration of storyChapter?.illustrations ?? []) {
    const group = illustrationsByParagraph.get(illustration.afterParagraph)
    if (group) group.push(illustration)
    else illustrationsByParagraph.set(illustration.afterParagraph, [illustration])
  }
  const renderIllustrations = (index: number) => illustrationsByParagraph.get(index)?.map((illustration) => (
    <StoryIllustrationFigure key={illustration.path} illustration={illustration} />
  ))

  return (
    <div ref={containerRef} className="font-nunito">
      {!sentenceGroups && (showSourceLegend || sourceLegendActions) && (
        <div className="mb-5 flex flex-wrap items-center gap-x-4 gap-y-2">
          {showSourceLegend && (
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-slate-600">
              <span className="font-bold text-slate-500">词库来源</span>
              {sourceStages.map((stage) => (
                <span key={stage} className="inline-flex items-center gap-1.5 font-bold">
                  <span
                    aria-hidden
                    className={`inline-block h-2 w-2 rounded-full ${sourceStyle(stage).dot}`}
                  />
                  {stage}
                </span>
              ))}
            </div>
          )}
          {sourceLegendActions && <div className="ml-auto shrink-0">{sourceLegendActions}</div>}
        </div>
      )}
      {castPreface.length > 0 && (
        <section aria-label="主要人物" className="px-5 py-4 text-base leading-7 text-text-secondary sm:px-7">
          <div className={storyTextColumn}>
            <h2 className="font-bold text-text-primary">主要人物</h2>
            <p>{castPreface[0].map((sentence) => renderStorySentence(sentence, 0))}</p>
            <ul className="mt-1 list-disc pl-5">
              {castPreface.slice(1).map((group, index) => (
                <li key={group[0]?.id ?? index}>{group.map((sentence) => renderStorySentence(sentence, index + 1))}</li>
              ))}
            </ul>
          </div>
        </section>
      )}
      {illustrationsByParagraph.has(-1) && (
        <div className="space-y-4 p-5 sm:p-7">{renderIllustrations(-1)}</div>
      )}
      {storyChapter && (
        <header className="bg-orange-50 p-5 sm:px-7">
          <div className={storyTextColumn}>
            {chapterNumber && (
              <p className="text-xs font-extrabold tracking-wider text-amber-700">
                {spokenNumber ? renderStorySentence(spokenNumber, prefaceCount, chapterNumber) : chapterNumber}
              </p>
            )}
            <h1 className="font-fredoka mt-1 text-2xl font-black text-slate-900">
              {spokenTitle ? renderStorySentence(spokenTitle, prefaceCount, storyChapter.title) : storyChapter.title}
            </h1>
            {storyChapter.summary && (
              <p className="mt-2 text-sm leading-relaxed text-text-secondary">{storyChapter.summary}</p>
            )}
          </div>
        </header>
      )}
      <article data-reading-source={storyChapter?.key ?? (canSaveHardWords ? passage.key : undefined)}
        lang={storyLanguage === 'zh' ? 'zh-CN' : storyLanguage} className={`${storyEnTextSize} leading-[1.9] text-gray-800 sm:leading-[2] ${
        bodyOffset ? 'space-y-4' : 'space-y-7'
      } ${storyChapter ? 'p-5 sm:p-7' : ''}`}>
        {passage.paragraphs.map((p, i) => i < bodyOffset ? null : (
          <Fragment key={i}>
            <div className={storyTextColumn}>
              {passage.paragraphTitles?.[i] && (
                <h2 className={`font-fredoka text-app-blue-dark mb-2 font-black tracking-wide ${
                  largeText ? 'text-lg sm:text-xl' : 'text-base sm:text-lg'
                }`}>
                  <span
                    data-narration-cue={`heading-${i}`}
                    className={listeningTarget === `heading-${i}` ? listeningHighlight : undefined}
                  >
                    {renderHardWords(passage.paragraphTitles[i], (text) => text)}
                  </span>
                  {renderClipButton?.(`heading-${i}`)}
                </h2>
              )}
              <p data-textbook-paragraph={canSaveHardWords ? i : undefined}
                className={storyChapter ? 'break-words whitespace-pre-line' : canSaveHardWords ? 'break-words [&_button:not([aria-label])]:select-text' : 'break-words'}
                onClickCapture={canSaveHardWords ? (event) => {
                  const target = event.target instanceof Element ? event.target.closest('button:not([aria-label])') : null
                  const selection = window.getSelection()
                  if (target && event.detail > 0 && selection?.rangeCount && !selection.isCollapsed
                    && selection.getRangeAt(0).intersectsNode(target)) event.stopPropagation()
                } : undefined}>
                {sentenceGroups?.[i]
                  ? renderStoryParagraph(sentenceGroups[i], p, i)
                  : renderTextbookParagraph(p, i)}
              </p>
              {renderParagraphFooter && <div className="mt-4">{renderParagraphFooter(i)}</div>}
            </div>
            {storyParagraphInsert?.index === i && storyParagraphInsert.content}
            {renderIllustrations(i)}
          </Fragment>
        ))}
      </article>
      {canSaveHardWords && <TextbookSelectionToolbar root={containerRef} passage={passage} />}

      <WordPopup
        entry={selected}
        matchedForm={selectedMatch}
        entries={lessonWords}
        passage={passage}
        sourceContext={canSaveHardWords ? sourceContext : undefined}
        actions={canSaveHardWords && selected && <SaveReadingHardWordButton passage={passage}
          term={sourceContext?.matchedForm ?? selected.word}
          sentence={sourceContext?.sentence ?? findSentenceForWord(passage, selected)?.sentence ?? ''} />}
        mastery={selected ? masteryMap[wordKey(selected)] : undefined}
        cefrLevel={selectedCefrLevel}
        showMastery={!selectedCefrLevel}
        onEntryChange={(entry) => {
          setSelected(entry)
          setSelectedMatch(null)
          setSourceContext(undefined)
        }}
        onClose={() => {
          setSelected(null)
          setSelectedMatch(null)
          setSourceContext(undefined)
        }}
      />

      <GlossaryPopup entry={glossarySelected}
        actions={canSaveHardWords && glossarySelected && sourceContext && <SaveReadingHardWordButton
          passage={passage} term={sourceContext.matchedForm} sentence={sourceContext.sentence} />}
        onClose={() => { setGlossarySelected(null); setSourceContext(undefined) }} />
      {hardSelection && <HardWordDetails term={hardSelection.context.matchedForm}
        knownEntry={hardSelection.entry} context={hardSelection.context}
        actions={canSaveHardWords && !savedCurrentQuote
          && <SaveReadingHardWordButton passage={passage} term={hardSelection.context.matchedForm}
          sentence={hardSelection.context.sentence} />}
        onClose={() => setHardSelection(undefined)} />}
    </div>
  )
}
