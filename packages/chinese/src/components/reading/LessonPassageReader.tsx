'use client'

import { useCallback, useMemo, useState, type ReactNode } from 'react'
import clsx from 'clsx'
import { useChineseContext } from '../../context/ChineseContext'
import type { ChineseBookSlug } from '../../utils/chinese-books'
import { getBookPinyinWriteWords, isTextHeld, passageReviewHolds } from '../../utils/chinese-book-content'
import { passageReadingAt } from '../../utils/chinese-character-reading'
import { chiLeReading } from '../../utils/g2a/poems'
import { lessonKey as fullLessonKey, localLessonKey } from '../../utils/chinese-helpers'
import {
  annotatePassageParagraph,
  type CharMarkKind,
} from '../../utils/chinese-lesson-passage-helpers'
import { speakChinese } from '../../utils/speak-chinese'
import CharFlashCard from '../chars/CharFlashCard'
import { Badge, Button, IconButton } from '@rosie/ui/themes'
import { StickerCard } from '@rosie/ui'

const MARK_CLASS: Record<CharMarkKind, string> = {
  plain: '',
  recognize: 'cn-char-recognize',
  write: 'cn-char-write',
  both: 'cn-char-both',
}

export type LessonPassageReaderProps = {
  lessonKey: string
  bookSlug: ChineseBookSlug
  lessonTitle: string
  unit: number | null
  bookLessonNo: number | null
  paragraphs: string[]
  recognize: string[]
  recognizePinyin?: string[]
  write: string[]
  writePinyin?: string[]
  recallPhrases: string[]
  /** Optional left control in header (e.g. back link). If omitted, only speak button shows. */
  headerStart?: ReactNode
  footer?: ReactNode
}

export default function LessonPassageReader({
  lessonKey,
  bookSlug,
  lessonTitle,
  unit,
  bookLessonNo,
  paragraphs,
  recognize,
  recognizePinyin = [],
  write,
  writePinyin = [],
  recallPhrases,
  headerStart,
  footer,
}: LessonPassageReaderProps) {
  const { getCharProfile, charKeyForBook, reviewHolds } = useChineseContext()
  const [selectedCharIndex, setSelectedCharIndex] = useState(-1)
  const [cardFlipped, setCardFlipped] = useState(true)
  const recognizeSet = useMemo(() => new Set(recognize), [recognize])
  const writeSet = useMemo(() => new Set(write), [write])
  const passageHolds = useMemo(() => passageReviewHolds(bookSlug, lessonKey, reviewHolds), [bookSlug, lessonKey, reviewHolds])
  const allowed = useCallback(
    (phrase: string) => !isTextHeld(passageHolds, lessonKey, phrase),
    [passageHolds, lessonKey],
  )
  const { passageChars, cardAt } = useMemo(() => {
    const words = getBookPinyinWriteWords(bookSlug, reviewHolds, 'reading').filter(w => w.lessonKey === localLessonKey(lessonKey))
    const passageChars: ReturnType<typeof passageReadingAt>[] = []
    const seen = new Map<string, number>()
    const cardAt = paragraphs.map(text => {
      const positions = new Map<number, number>()
      for (let index = 0; index < text.length; index++) {
        const char = text[index]
        if (!recognizeSet.has(char) && !writeSet.has(char)) continue
        const profile = getCharProfile(charKeyForBook(char))
        const card = passageReadingAt(text, index, words, [
          recognizePinyin[recognize.indexOf(char)], writePinyin[write.indexOf(char)],
        ], profile ? [profile.pinyin, ...profile.pinyinAlt] : [], allowed)
        // 同字异音或同字不同词都要保留各自的读音和朗读语境。
        const key = `${char}::${card.pinyin}::${card.phrase}`
        if (!seen.has(key)) {
          seen.set(key, passageChars.length)
          passageChars.push(card)
        }
        positions.set(index, seen.get(key)!)
      }
      return positions
    })
    return { passageChars, cardAt }
  }, [
    paragraphs, recognizeSet, writeSet, recognize, write, recognizePinyin, writePinyin,
    bookSlug, lessonKey, getCharProfile, charKeyForBook, reviewHolds, allowed,
  ])
  const selected = passageChars[selectedCharIndex]
  const selectedChar = selected?.char
  const selectedProfile = selectedChar ? getCharProfile(charKeyForBook(selectedChar)) : undefined

  const speakAll = useCallback(() => {
    speakChinese(paragraphs.join('，'))
  }, [paragraphs])

  const selectCardAt = useCallback(
    (index: number) => {
      const card = passageChars[index]
      if (!card) return
      setSelectedCharIndex(index)
      setCardFlipped(true)
      if (card.phrase.length > 1) speakChinese(card.phrase)
    },
    [passageChars],
  )

  return (
    <>
      {/* Header card */}
      <StickerCard tone="peach" radius="md" className="mb-5">
        <div className="mb-3 flex items-center justify-between gap-3">
          <div className="min-w-0">{headerStart}</div>
          <Button
            type="button"
            onClick={speakAll}
            disabled={!paragraphs.every(allowed)}
            variant="outline"
            color="orange"
            size="1"
            className="shrink-0"
          >
            🔊 朗读全文
          </Button>
        </div>

        {unit != null && (
          <Badge variant="soft" radius="full" color="orange" className="mb-2 gap-1.5 text-[11px] font-bold">
            📖 第{unit}单元
            {bookLessonNo ? ` · 全册${bookLessonNo}` : ''}
          </Badge>
        )}
        <h1 className="text-2xl font-extrabold text-text-primary">{lessonTitle}</h1>

        {/* Legend */}
        <div className="mt-3 flex flex-wrap gap-x-3 gap-y-1.5 text-[11px] font-bold text-text-secondary">
          <span className="flex items-center gap-1">
            <span className="inline-block h-3 w-3 rounded border border-sky-300 bg-sky-100" />
            会认（{recognize.length}）
          </span>
          <span className="flex items-center gap-1">
            <span className="inline-block h-3 w-3 rounded border border-rose-400 bg-rose-100" />
            会写（{write.length}）
          </span>
          <span className="flex items-center gap-1">
            <span className="inline-block h-3 w-3 rounded border border-violet-400 bg-rose-100" />
            认+写
          </span>
        </div>
      </StickerCard>

      {/* Passage body — highlighted chars open their full character card. */}
      <StickerCard as="article" size="lg" radius="md">
        <div className="space-y-5">
          {paragraphs.map((para, i) => {
            const segments = annotatePassageParagraph(para, recognizeSet, writeSet)
            return (
              <p
                key={`${lessonKey}-p-${i}`}
                className="text-xl leading-[2.15] tracking-wide whitespace-pre-line text-text-primary sm:text-2xl sm:leading-[2.05]"
              >
                {segments.map((seg, j) =>
                  seg.kind === 'plain' ? (
                    <span key={`${i}-${j}`}>{seg.text}</span>
                  ) : (
                    [...seg.text].map((char, charIndex) => (
                      <button // native-ok: 课文段落里的生字是行内嵌入文本的标注按钮，需要随文字流动并带标注底色
                        key={`${i}-${j}-${charIndex}`}
                        type="button"
                        onClick={() => selectCardAt(cardAt[i].get(seg.start + charIndex) ?? -1)}
                        className={clsx(
                          MARK_CLASS[seg.kind],
                          'mx-0.5 inline-flex min-h-[1.65em] min-w-[1.65em] cursor-pointer items-center justify-center rounded-lg px-1 align-middle font-extrabold transition hover:brightness-95 focus-visible:ring-2 focus-visible:ring-amber-400 focus-visible:ring-offset-2',
                        )}
                        title={`查看「${char}」的生字卡片`}
                        aria-label={`查看生字「${char}」详情`}
                      >
                        {char}
                      </button>
                    ))
                  ),
                )}
                {bookSlug === 'g2a' && para === chiLeReading.phrase + '。' && (
                  <span className="mt-1 block text-sm tracking-normal text-text-secondary">
                    “{chiLeReading.char}”读 {chiLeReading.pinyin}，同“{chiLeReading.modern}”，表示显现。
                  </span>
                )}
              </p>
            )
          })}
        </div>

        {recallPhrases.length > 0 && (
          <StickerCard as="section" variant="soft" tone="peach" size="sm" radius="md" className="mt-4">
            <p className="text-[10px] font-bold text-orange-800">读一读，记一记</p>
            <p className="mt-1 text-lg leading-relaxed font-semibold text-orange-900">
              {recallPhrases.join(' · ')}
            </p>
          </StickerCard>
        )}
      </StickerCard>

      {footer}

      {selectedChar && (
        <div
          className="fixed inset-0 z-[80] flex items-center justify-center bg-amber-950/30 p-4"
          role="dialog"
          aria-modal="true"
          aria-label={`生字「${selectedChar}」详情`}
          onClick={() => setSelectedCharIndex(-1)}
        >
          <div className="w-full max-w-sm" onClick={(event) => event.stopPropagation()}>
            <div className="mb-2 flex justify-end">
              <IconButton
                type="button"
                onClick={() => setSelectedCharIndex(-1)}
                aria-label="关闭生字卡片"
                variant="outline"
                color="gray"
                size="3"
              >
                ×
              </IconButton>
            </div>
            <CharFlashCard
              data={{
                char: selectedChar,
                pinyin: selected.pinyin,
                lessonKey: fullLessonKey(localLessonKey(lessonKey), bookSlug),
                reviewHolds: passageHolds,
                passagePhrase: selected.phrase,
                unit: unit ?? 0,
                bookLessonNo,
                lessonTitle,
                radical: selectedProfile?.radical,
                radicalName: selectedProfile?.radicalName,
                structure: selectedProfile?.structure,
                phrases: selectedProfile?.phrases,
                strokeCount: selectedProfile?.strokeCount,
              }}
              flipped={cardFlipped}
              onFlip={() => setCardFlipped((value) => !value)}
            />
            <div className="mt-3 grid grid-cols-[1fr_auto_1fr] items-center gap-3">
              <Button
                type="button"
                onClick={() => selectCardAt(selectedCharIndex - 1)}
                disabled={selectedCharIndex <= 0}
                aria-label="上一页生字卡片"
                variant="outline"
                color="gray"
                size="3"
              >
                ← 上一页
              </Button>
              <span className="text-sm font-bold text-white" aria-live="polite">
                {selectedCharIndex + 1} / {passageChars.length}
              </span>
              <Button
                type="button"
                onClick={() => selectCardAt(selectedCharIndex + 1)}
                disabled={selectedCharIndex < 0 || selectedCharIndex >= passageChars.length - 1}
                aria-label="下一页生字卡片"
                variant="outline"
                color="gray"
                size="3"
              >
                下一页 →
              </Button>
            </div>
            <p className="mt-2 text-center text-xs font-bold text-white/85">点击卡片可查看正反面</p>
          </div>
        </div>
      )}
    </>
  )
}
