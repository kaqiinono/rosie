'use client'

import { useCallback, useMemo, useState } from 'react'
import Link from 'next/link'
import { LoadingOverlay, PracticeCompanion, StickerCard } from '@rosie/ui'
import { useChineseContext } from '../../context/ChineseContext'
import { findLessonRow, getLessonGroup, localLessonKey } from '../../utils/chinese-helpers'
import { getBookPinyinWriteWords, isTextHeld } from '../../utils/chinese-book-content'
import { readingContext } from '../../utils/chinese-character-reading'
import { getLessonPassage } from '../../utils/chinese-lesson-passage-helpers'
import { chineseRoute } from '../../utils/chinese-routes'
import { getLessonDisplayInfo } from '../../utils/chinese-lesson-display'
import CharRecognizeRecall, { type RecognizeRecallChar } from './CharRecognizeRecall'
import CharWriteRecall, { type WriteRecallChar, type WriteRecallResult } from './CharWriteRecall'
import LessonPassageReader from './LessonPassageReader'
import PassageRecorder from './PassageRecorder'
import { Button } from '@rosie/ui/themes'

interface Props {
  lessonKey: string
}

export default function ChineseReadingPassagePage({ lessonKey }: Props) {
  const {
    lessons,
    lessonGroups,
    getCharProfile,
    recordBatch,
    isCharDataLoading,
    isCharDataReady,
    bookSlug,
    charKeyForBook,
    reviewHolds,
  } = useChineseContext()

  const [recallOpen, setRecallOpen] = useState(false)
  const [recognizeAnswers, setRecognizeAnswers] = useState<Record<string, boolean>>({})
  const [writeAnswers, setWriteAnswers] = useState<Record<string, WriteRecallResult>>({})

  const passage = getLessonPassage(lessonKey, bookSlug)
  const group = useMemo(
    () => getLessonGroup(lessonGroups, lessonKey, bookSlug),
    [lessonGroups, lessonKey, bookSlug],
  )
  const lessonRow = useMemo(
    () => findLessonRow(lessons, lessonKey, bookSlug),
    [lessons, lessonKey, bookSlug],
  )
  const display = useMemo(() => {
    if (!lessonRow) return null
    const unitLessons = lessons.filter((l) => l.unit === lessonRow.unit)
    return getLessonDisplayInfo(lessonRow, unitLessons)
  }, [lessonRow, lessons])

  const lessonWords = useMemo(() =>
    getBookPinyinWriteWords(bookSlug, reviewHolds, 'reading').filter(w => w.lessonKey === localLessonKey(lessonKey)),
    [bookSlug, lessonKey, reviewHolds],
  )
  const allowed = useCallback(
    (word: string) => !isTextHeld(reviewHolds, lessonKey, word),
    [reviewHolds, lessonKey],
  )

  const recognizeChars: RecognizeRecallChar[] = useMemo(() => {
    if (!group) return []
    return group.recognize.flatMap((char, i) => {
      const charKey = charKeyForBook(char)
      const pinyin = group.recognizePinyin[i]
      const context = readingContext(char, pinyin, getCharProfile(charKey), lessonWords, allowed)
      return pinyin ? [{ char, charKey, pinyin, ...context }] : []
    })
  }, [group, getCharProfile, charKeyForBook, lessonWords, allowed])

  const writeChars: WriteRecallChar[] = useMemo(() => {
    if (!group) return []
    return group.write.map((ch, i) => {
      const profile = getCharProfile(charKeyForBook(ch))
      const pinyin = group.writePinyin[i] || ''
      return {
        char: ch,
        charKey: charKeyForBook(ch),
        pinyin,
        phrase: readingContext(ch, pinyin, profile, lessonWords, allowed).phrases[0],
      }
    })
  }, [group, getCharProfile, charKeyForBook, lessonWords, allowed])

  const pinyinPool = useMemo(
    () =>
      [...new Set([...(group?.recognizePinyin ?? []), ...(group?.writePinyin ?? [])])].filter(
        Boolean,
      ),
    [group],
  )

  const handleRecognizeAnswer = useCallback(
    (charKeyValue: string, correct: boolean) => {
      setRecognizeAnswers((prev) => ({ ...prev, [charKeyValue]: correct }))
      recordBatch([{ charKey: charKeyValue, track: 'recognize', correct, answeredAt: new Date().toISOString() }])
    },
    [recordBatch],
  )

  const handleWriteAnswer = useCallback(
    (charKeyValue: string, result: WriteRecallResult, answeredAt?: string) => {
      setWriteAnswers((prev) => ({ ...prev, [charKeyValue]: result }))
      if (result !== 'practice') recordBatch([{ charKey: charKeyValue, track: 'write', correct: result, answeredAt }])
    },
    [recordBatch],
  )

  if (isCharDataLoading && !isCharDataReady) {
    return <LoadingOverlay visible />
  }

  if (!passage?.paragraphs.length) {
    return (
      <main className="mx-auto max-w-2xl px-4 py-12 text-center">
        <div className="mb-3 text-4xl">📭</div>
        <h2 className="mb-2 text-xl font-extrabold text-text-primary">课文暂未录入</h2>
        <p className="mb-6 text-sm text-text-secondary">
          课文 <code>{lessonKey}</code> 的正文还在整理中。
        </p>
        <Button asChild variant="solid" color="orange" size="2">
          <Link href={chineseRoute(bookSlug, 'reading')}>← 返回阅读列表</Link>
        </Button>
      </main>
    )
  }

  const recallCount = recognizeChars.length + writeChars.length

  return (
    <main className="mx-auto max-w-2xl px-4 pt-5 pb-24">
      <LessonPassageReader
        lessonKey={lessonKey}
        bookSlug={bookSlug}
        lessonTitle={lessonRow?.lessonTitle ?? lessonKey}
        unit={lessonRow?.unit ?? null}
        bookLessonNo={display?.bookLessonNo ?? null}
        paragraphs={passage.paragraphs}
        recognize={group?.recognize ?? []}
        recognizePinyin={group?.recognizePinyin ?? []}
        write={group?.write ?? []}
        writePinyin={group?.writePinyin ?? []}
        recallPhrases={lessonRow?.recallPhrases ?? []}
        headerStart={
          <Button asChild variant="outline" color="orange" size="1" className="shrink-0">
            <Link href={chineseRoute(bookSlug, 'reading')}>← 返回</Link>
          </Button>
        }
        footer={
          <div className="mt-6 flex flex-col gap-4">
            <PassageRecorder
              bookSlug={bookSlug}
              lessonKey={lessonKey}
              lessonTitle={lessonRow?.lessonTitle ?? lessonKey}
            />
            {recallCount > 0 ? (
              !recallOpen ? (
                <StickerCard
                  asChild
                  interactive
                  size="lg"
                  radius="md"
                  tone="mint"
                  className="w-full text-emerald-950"
                >
                  {/* native-ok: 回想测试触发器是整块卡片按钮（StickerCard asChild 已提供外观），Radix Button 会居中挤压内容 */}
                  <button type="button" onClick={() => setRecallOpen(true)} className="w-full">
                    <span className="flex w-full items-center justify-center gap-2">
                      <span className="text-[20px]">🧠</span>
                      <span className="text-center">
                        <span className="block text-[15px] leading-tight font-extrabold">
                          开始回想测试
                        </span>
                        <span className="mt-0.5 block text-[11px] font-medium">
                          会认字 {recognizeChars.length} · 会写字 {writeChars.length} · 读完来回想一下
                        </span>
                      </span>
                      <span className="text-[18px] font-extrabold">→</span>
                    </span>
                  </button>
                </StickerCard>
              ) : (
                <StickerCard radius="md" className="space-y-6">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-sm font-extrabold tracking-wide text-emerald-700">
                      🧠 回想测试
                    </h2>
                    <Button
                      type="button"
                      onClick={() => setRecallOpen(false)}
                      variant="ghost"
                      color="gray"
                      size="1"
                    >
                      收起
                    </Button>
                  </div>
                  <PracticeCompanion subject="chinese" track="characters" compact />
                  <CharRecognizeRecall
                    chars={recognizeChars}
                    pinyinPool={pinyinPool}
                    answered={recognizeAnswers}
                    onAnswer={handleRecognizeAnswer}
                  />
                  <CharWriteRecall
                    chars={writeChars}
                    answered={writeAnswers}
                    onAnswer={handleWriteAnswer}
                  />
                </StickerCard>
              )
            ) : null}
          </div>
        }
      />
    </main>
  )
}
