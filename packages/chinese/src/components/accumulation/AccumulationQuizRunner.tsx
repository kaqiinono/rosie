'use client'

import RecitationPractice from '../../special/RecitationPractice'
import { ACCUMULATION_KIND_LABEL, type AccumulationQuizItem } from '../../utils/chinese-accumulation-helpers'
import type { ChineseBookSlug } from '../../utils/chinese-books'

interface AccumulationQuizRunnerProps {
  book: ChineseBookSlug
  items: readonly AccumulationQuizItem[]
  index: number
  onIndexChange: (index: number) => void
  onAnswer: (item: AccumulationQuizItem, correct: boolean | null) => void
  onComplete: () => void
}

export default function AccumulationQuizRunner({
  book, items, index, onIndexChange, onAnswer, onComplete,
}: AccumulationQuizRunnerProps) {
  const current = items[index]
  if (!current) return <p role="status" className="text-center text-text-secondary">这组内容暂时无法练习。</p>

  const last = index + 1 === items.length
  return (
    <div className="space-y-3">
      <p className="text-center text-sm font-bold text-teal-800">
        {current.lessonKey ? '课后积累' : '日积月累'} · {ACCUMULATION_KIND_LABEL[current.kind]} · 第 {index + 1} / {items.length} 条
      </p>
      <RecitationPractice
        book={book}
        unit={current.unit}
        target={{ accumulationId: current.id }}
        nextLabel={last ? '完成' : '下一条'}
        onComplete={(score) => {
          onAnswer(current, score === null ? null : score === 100)
          if (last) onComplete()
          else onIndexChange(index + 1)
        }}
      />
    </div>
  )
}
