'use client'

import { PracticeCompanion } from '@rosie/ui'
import { useMemo, useState } from 'react'
import { Button } from '@rosie/ui/themes'
import PracticeBoard from '../../special/PracticeBoard'
import RecitationPractice from '../../special/RecitationPractice'
import { recitationQuestions } from '../../special/recitation'
import type { GradedCell } from '../../special/types'
import type { ChineseBookSlug } from '../../utils/chinese-books'
import type { PoemEntry } from '../../utils/g1b/types'

type PoemReciteProps = {
  book: ChineseBookSlug
  poem: PoemEntry
  onComplete?: (score: number | null) => void
  preview?: boolean
  embedded?: boolean
}

export default function PoemRecite({ book, poem, onComplete, preview, embedded }: PoemReciteProps) {
  if (preview) return <PoemPreview key={poem.id} book={book} poem={poem} />
  return <>
    {!embedded && <PracticeCompanion subject="chinese" track="special" compact />}
    <RecitationPractice book={book} unit={poem.unit} target={{ poemId: poem.id }}
      poem={poem} onComplete={onComplete} />
  </>
}

// 作业样例只演示手写和对照，不预留正式题目，也不写入学习记录。
function PoemPreview({ book, poem }: Pick<PoemReciteProps, 'book' | 'poem'>) {
  const questions = useMemo(() =>
    recitationQuestions(book, new Set([poem.unit]), 'poem', new Map(), undefined, { poemId: poem.id })
      .map(question => ({ ...question, unlearned: undefined })),
  [book, poem])
  const [index, setIndex] = useState(0)
  const [cells, setCells] = useState<GradedCell[]>()
  const question = questions[index]
  if (!question) return <p role="status">暂无可预览的诗句。</p>
  return <PracticeBoard question={question} poem={poem} graded={cells ? { cells } : undefined}
    onSubmit={async prepareCells => {
      const ink = await prepareCells()
      setCells(ink.map(cell => ({ ...cell, outcome: 'practice' })))
    }}
    reviewFooter={<Button color="orange" disabled={!cells} onClick={() => {
      setCells(undefined)
      setIndex((index + 1) % questions.length)
    }}>{index + 1 < questions.length ? '下一行' : '再练一次'}</Button>} />
}
