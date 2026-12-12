'use client'

import { useMemo, type ReactNode } from 'react'
import CharSpeakButton from './CharSpeakButton'
import { primaryReadingExamples, readingPhrases } from '../../utils/chinese-character-reading'
import { getLessonReadingWords, isTextHeld } from '../../utils/chinese-book-content'

export interface CharFlashCardData {
  char: string
  pinyin: string
  unit: number
  /** 单元内课序（含语文园地） */
  unitLessonNo?: number | null
  /** 全册正课编号 */
  bookLessonNo?: number | null
  lessonTitle: string
  lessonKey?: string
  reviewHolds?: readonly string[]
  radical?: string
  radicalName?: string
  structure?: string
  phrases?: string[]
  /** 服务端已经按本课核音并排除暂停词，不再补例词。 */
  providedPhrasesOnly?: boolean
  /** 课文点字选中的原词或分句。 */
  passagePhrase?: string
  strokeCount?: number
  isReview?: boolean
}

interface CharFlashCardProps {
  data: CharFlashCardData
  flipped: boolean
  onFlip: () => void
  index?: number
}

const CARD_MIN_H = 260

export default function CharFlashCard({ data, flipped, onFlip, index = 0 }: CharFlashCardProps) {
  const {
    char,
    pinyin,
    unit,
    unitLessonNo,
    bookLessonNo,
    radical,
    radicalName,
    structure,
    phrases = [],
    strokeCount,
    isReview,
    lessonKey,
    reviewHolds,
  } = data

  const passagePhrase = lessonKey && data.passagePhrase && isTextHeld(reviewHolds, lessonKey, data.passagePhrase)
    ? undefined
    : data.passagePhrase
  const displayPhrases = useMemo(() => {
    if (data.providedPhrasesOnly) return phrases.slice(0, 3)
    const words = lessonKey ? getLessonReadingWords(lessonKey, reviewHolds) : []
    const matches = primaryReadingExamples(readingPhrases(
      char, pinyin, phrases, words, word => !lessonKey || !isTextHeld(reviewHolds, lessonKey, word),
    ), words)
    if (passagePhrase && passagePhrase.length > 1 && passagePhrase.length <= 8) {
      matches.unshift(passagePhrase)
    }
    return [...new Set(matches)].slice(0, 3)
  }, [char, pinyin, phrases, passagePhrase, lessonKey, reviewHolds, data.providedPhrasesOnly])
  const delay = Math.min(index * 0.03, 0.25)
  const speakText = passagePhrase || displayPhrases[0]

  const infoLabel = useMemo(() => {
    const parts = unit > 0 ? [`第${unit}单元`] : ['生字']
    if (unitLessonNo != null && unitLessonNo > 0) parts.push(`课${unitLessonNo}`)
    if (bookLessonNo != null && bookLessonNo > 0) parts.push(`全册${bookLessonNo}`)
    return parts.join(' · ')
  }, [unit, unitLessonNo, bookLessonNo])

  const infoBadges: ReactNode = (
    <>
      <span className="min-w-0 rounded-full bg-orange-100 px-2.5 py-1 text-xs leading-tight font-extrabold tracking-wide text-orange-800">
        {infoLabel}
      </span>
      {isReview && (
        <span className="shrink-0 rounded-full bg-violet-100 px-2.5 py-1 text-xs font-bold whitespace-nowrap text-violet-700">
          复习
        </span>
      )}
    </>
  )

  const charGlyph = (large = false) => (
    <div className={`relative flex items-center justify-center ${large ? 'h-full w-full' : ''}`}>
      <span className={large ? 'cn-grid-cell-flash' : 'cn-grid-cell-sm'}>{char}</span>
      {speakText && speakText.length > 1 && (
        <CharSpeakButton
          text={speakText}
          size="sm"
          className={large ? 'absolute right-0 bottom-0' : undefined}
        />
      )}
    </div>
  )

  const charStage = () => <div className="cn-flash-char-stage">{charGlyph(true)}</div>

  const hasMeta = Boolean(structure || (strokeCount && strokeCount > 0) || radicalName)
  const metaLine = hasMeta ? (
    <p className="flex flex-wrap items-center justify-center gap-x-1.5 text-sm font-bold text-sky-800">
      {structure && <span>{structure}结构</span>}
      {structure && (strokeCount || radicalName) && <span className="text-sky-300">·</span>}
      {Boolean(strokeCount && strokeCount > 0) && <span>{strokeCount}画</span>}
      {Boolean(strokeCount && strokeCount > 0) && radicalName && (
        <span className="text-sky-300">·</span>
      )}
      {radicalName && <span>部首{radical ?? radicalName}</span>}
    </p>
  ) : null

  const phraseBlock =
    displayPhrases.length > 0 ? (
      <div className="flex flex-wrap justify-center gap-2">
        {displayPhrases.map((p) => (
          <span
            key={p}
            className="rounded-lg border-2 border-sky-200 bg-white px-2.5 py-1.5 text-base leading-tight font-extrabold text-sky-900"
          >
            {p}
          </span>
        ))}
      </div>
    ) : null

  const frontPhrases =
    displayPhrases.length > 0 ? (
      <p className="max-w-full truncate text-center text-sm font-extrabold text-orange-800">
        {displayPhrases.join(' · ')}
      </p>
    ) : null

  const frontFace = (
    <div
      className="cn-flash-face shadow-sticker-sm border-kid-line absolute inset-0 flex flex-col overflow-hidden rounded-2xl border-2 bg-orange-50 p-2.5"
      style={{
        backfaceVisibility: 'hidden',
        WebkitBackfaceVisibility: 'hidden',
        transform: 'rotateY(0deg) translateZ(0.01px)',
        WebkitTransform: 'rotateY(0deg) translateZ(0.01px)',
      }}
    >
      <div className="relative z-[1] flex shrink-0 flex-wrap gap-1">{infoBadges}</div>

      {charStage()}

      <div className="relative z-[1] shrink-0">{frontPhrases}</div>

      <span className="text-text-muted absolute right-2 bottom-1 text-[9px] font-bold select-none">
        翻转
      </span>
    </div>
  )

  const backFace = (
    <div
      className="cn-flash-face shadow-sticker-sm border-kid-line absolute inset-0 flex flex-col overflow-hidden rounded-2xl border-2 bg-sky-50 p-2.5"
      style={{
        backfaceVisibility: 'hidden',
        WebkitBackfaceVisibility: 'hidden',
        transform: 'rotateY(180deg) translateZ(0.01px)',
        WebkitTransform: 'rotateY(180deg) translateZ(0.01px)',
      }}
    >
      <div className="flex shrink-0 flex-col items-center gap-0.5 px-1 pt-0.5 text-center">
        <p className="text-xl leading-none font-black text-sky-900">{pinyin || '读音待核'}</p>
        {metaLine}
      </div>

      {charStage()}
      <div className="relative z-[1] shrink-0">{phraseBlock}</div>
      <span className="text-text-muted absolute right-2 bottom-1 text-[9px] font-bold select-none">
        ↩
      </span>
    </div>
  )

  return (
    <div
      className="rounded-2xl"
      style={{
        minHeight: CARD_MIN_H,
        perspective: '1000px',
        animation: `cn-card-rise 0.35s ease ${delay}s backwards`,
      }}
    >
      {/* native-ok: 整张 3D 翻转字卡是容器按钮（多块内容 + preserve-3d 翻转），Radix Button 会居中挤压内容 */}
      <button
        type="button"
        onClick={onFlip}
        className="relative w-full cursor-pointer border-0 bg-transparent p-0 transition-transform duration-500 ease-[cubic-bezier(.4,0,.2,1)]"
        style={{
          minHeight: CARD_MIN_H,
          transformStyle: 'preserve-3d',
          WebkitTransformStyle: 'preserve-3d',
          transform: flipped ? 'rotateY(180deg)' : 'rotateY(0deg)',
          WebkitTransform: flipped ? 'rotateY(180deg)' : 'rotateY(0deg)',
        }}
        aria-label={flipped ? `背面：${char} ${pinyin}` : `生字：${char}`}
      >
        {frontFace}
        {backFace}
      </button>
    </div>
  )
}
