'use client'

import { FavoriteButton } from '../../favorites/FavoriteButton'
import { useActiveChineseBook } from '../../hooks/useActiveChineseBook'
import { soundFavorite } from '../../favorites/questions'

import { useMemo, useState } from 'react'
import clsx from 'clsx'
import { Button } from '@rosie/ui/themes'
import { buildPinyinOptions, hashSeed } from '../../utils/chinese-helpers'
import CharSpeakButton from '../chars/CharSpeakButton'

export interface RecognizeRecallChar {
  char: string
  charKey: string
  pinyin: string
  phrases: string[]
  alternatives: string[]
}

interface CharRecognizeRecallProps {
  chars: RecognizeRecallChar[]
  /** All lesson pinyins — used as the distractor pool. */
  pinyinPool: string[]
  /** Session outcomes keyed by charKey (true = correct). */
  answered: Record<string, boolean>
  onAnswer: (charKey: string, correct: boolean) => void
}

function RecognizeCard({
  item,
  pinyinPool,
  result,
  onAnswer,
}: {
  item: RecognizeRecallChar
  pinyinPool: string[]
  result: boolean | undefined
  onAnswer: (charKey: string, correct: boolean) => void
}) {
  const book = useActiveChineseBook()
  const [picked, setPicked] = useState<string | null>(null)

  const options = useMemo(() => {
    const seed = hashSeed(item.charKey, 7)
    return buildPinyinOptions(item, pinyinPool, seed)
  }, [item, pinyinPool])

  const locked = result !== undefined

  const handlePick = (opt: string) => {
    if (locked) return
    setPicked(opt)
    onAnswer(item.charKey, opt === item.pinyin)
  }

  return (
    <div
      className={clsx(
        'flex flex-col gap-2 rounded-2xl border-2 bg-white p-3 transition',
        result === true
          ? 'border-emerald-300 bg-emerald-50'
          : result === false
            ? 'border-rose-300 bg-rose-50'
            : 'border-sky-200',
      )}
    >
      <div className="flex items-center justify-center gap-1">
        <FavoriteButton compact question={soundFavorite(book,item,pinyinPool,options)} />
        <span className="cn-grid-cell-sm">{item.char}</span>
        {locked && item.phrases[0] && <CharSpeakButton text={item.phrases[0]} size="sm" />}
      </div>
      <p className="text-center text-sm font-bold">{item.phrases[0] ?? '识字表的单字读音'}</p>

      {locked && (
        <p
          className={clsx(
            'text-center text-[13px] font-black',
            result ? 'text-emerald-700' : 'text-rose-600',
          )}
        >
          {item.pinyin}
        </p>
      )}

      <div className="grid grid-cols-2 gap-1.5">
        {options.map((opt) => {
          const isCorrect = opt === item.pinyin
          const isChosen = picked === opt
          return (
            <Button
              key={opt}
              type="button"
              aria-disabled={locked}
              onClick={() => {
                if (!locked) handlePick(opt)
              }}
              variant={!locked ? 'outline' : isCorrect || isChosen ? 'solid' : 'soft'}
              color={!locked ? 'sky' : isCorrect ? 'jade' : isChosen ? 'red' : 'gray'}
              size="1"
              radius="full"
              className="w-full"
            >
              {opt}
            </Button>
          )
        })}
      </div>
    </div>
  )
}

export default function CharRecognizeRecall({
  chars,
  pinyinPool,
  answered,
  onAnswer,
}: CharRecognizeRecallProps) {
  if (chars.length === 0) return null

  const done = chars.filter((c) => answered[c.charKey] !== undefined).length
  const correct = chars.filter((c) => answered[c.charKey] === true).length

  return (
    <section>
      <div className="mb-2 flex items-center justify-between gap-2">
        <h3 className="flex items-center gap-1.5 text-[13px] font-extrabold text-sky-700">
          <span className="inline-block h-3 w-3 rounded border border-sky-300 bg-sky-100" />
          认读回想 · 会认字（{chars.length}）
        </h3>
        <span className="text-[11px] font-bold text-sky-600">
          已答 {done}/{chars.length}
          {done === chars.length && ` · 对 ${correct} 🎉`}
        </span>
      </div>
      <p className="mb-2.5 text-[11px] text-text-muted">看字选读音，回想刚才读到的字</p>
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
        {chars.map((item) => (
          <RecognizeCard
            key={item.charKey}
            item={item}
            pinyinPool={pinyinPool}
            result={answered[item.charKey]}
            onAnswer={onAnswer}
          />
        ))}
      </div>
    </section>
  )
}
