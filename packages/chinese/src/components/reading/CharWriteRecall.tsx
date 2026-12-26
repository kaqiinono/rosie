'use client'

import { FavoriteButton } from '../../favorites/FavoriteButton'
import { useActiveChineseBook } from '../../hooks/useActiveChineseBook'
import { writingFavorite } from '../../favorites/questions'

import { useState } from 'react'
import clsx from 'clsx'
import CharWriter from '../chars/CharWriter'
import CharSpeakButton from '../chars/CharSpeakButton'
import { Button } from '@rosie/ui/themes'

export interface WriteRecallChar {
  char: string
  charKey: string
  pinyin: string
  phrase?: string
}

export type WriteRecallResult = boolean | 'practice'

interface CharWriteRecallProps {
  chars: WriteRecallChar[]
  answered: Record<string, WriteRecallResult>
  onAnswer: (charKey: string, result: WriteRecallResult, answeredAt?: string) => void
}

function WriteCard({
  item,
  result,
  onAnswer,
}: {
  item: WriteRecallChar
  result: WriteRecallResult | undefined
  onAnswer: CharWriteRecallProps['onAnswer']
}) {
  const book = useActiveChineseBook()
  const [active, setActive] = useState(false)
  const [attempt, setAttempt] = useState(0)

  return (
    <div
      className={clsx(
        'rounded-2xl border-2 bg-white p-3 transition',
        result === true
          ? 'border-emerald-300 bg-emerald-50'
          : result === false
            ? 'border-amber-300 bg-amber-50'
            : 'border-rose-200',
      )}
    >
      <div className="flex items-center gap-2">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border-2 border-rose-200 bg-rose-50 text-2xl font-black text-rose-900">
          {item.char}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1">
            <p className="text-sm font-black text-rose-800">{item.pinyin}</p>
            {item.phrase && <CharSpeakButton text={item.phrase} size="sm" />}
          </div>
          <p className="text-sm font-bold">{item.phrase ?? '写字表的单字读音'}</p>
          <p className="text-[11px] text-text-muted">
            {result === 'practice' ? '辅助练习完成，不计分'
              : result === true ? '书写正确 ✓'
              : result === false ? '有笔误，可再写一次'
              : '按笔顺默写这个字'}
          </p>
        </div>
        <FavoriteButton compact question={writingFavorite(book,item.char)} />
        {!active && (
          <Button
            type="button"
            onClick={() => {
              setActive(true)
              setAttempt((n) => n + 1)
            }}
            variant={result === undefined ? 'solid' : 'soft'}
            color="ruby"
            size="1"
            radius="full"
            className="shrink-0"
          >
            {result === undefined ? '✍️ 写一写' : '重写'}
          </Button>
        )}
      </div>

      {active && (
        <div className="mt-3 flex flex-col items-center gap-2">
          <CharWriter
            key={`${item.charKey}-${attempt}`}
            char={item.char}
            mode="quiz"
            showOutline={false}
            showModes
            size={190}
            onQuizComplete={({ totalMistakes, assisted, answeredAt }) => {
              onAnswer(item.charKey, assisted ? 'practice' : totalMistakes === 0, answeredAt)
              setActive(false)
            }}
          />
          <Button
            type="button"
            onClick={() => setActive(false)}
            variant="ghost"
            color="gray"
            size="1"
          >
            收起
          </Button>
        </div>
      )}
    </div>
  )
}

export default function CharWriteRecall({ chars, answered, onAnswer }: CharWriteRecallProps) {
  if (chars.length === 0) return null

  const done = chars.filter((c) => answered[c.charKey] !== undefined).length
  const independent = chars.filter((c) => typeof answered[c.charKey] === 'boolean').length
  const correct = chars.filter((c) => answered[c.charKey] === true).length

  return (
    <section>
      <div className="mb-2 flex items-center justify-between gap-2">
        <h3 className="flex items-center gap-1.5 text-[13px] font-extrabold text-rose-700">
          <span className="inline-block h-3 w-3 rounded border border-rose-400 bg-rose-100" />
          书写回想 · 会写字（{chars.length}）
        </h3>
        <span className="text-[11px] font-bold text-rose-600">
          已写 {done}/{chars.length}
          {done === chars.length && independent > 0 && ` · 独立写对 ${correct}/${independent}`}
        </span>
      </div>
      <p className="mb-2.5 text-[11px] text-text-muted">按笔顺默写会写字，检验能不能写出来</p>
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        {chars.map((item) => (
          <WriteCard
            key={item.charKey}
            item={item}
            result={answered[item.charKey]}
            onAnswer={onAnswer}
          />
        ))}
      </div>
    </section>
  )
}
