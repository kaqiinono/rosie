'use client'

import SentenceBoard from '@rosie/chinese/sentence-board'
import { InlineHandwritingPad } from '@rosie/ui'
import { validWorkbookAnswer, workbookAnswerLimit } from '@/lib/workbook-answer'
import type { Entry, SentencePaper } from './practice'

type Props = {
  label: string
  entry?: Entry
  originalAspect?: number
  disabled: boolean
  drawing: boolean
  onDrawing: (drawing: boolean) => void
  onChange: (paper: SentencePaper) => void
}

export default function WorkbookSentenceBoard({ entry, originalAspect, ...props }: Props) {
  return <div className="space-y-2">
    {originalAspect && !!entry?.strokes.length && <details>
      <summary className="cursor-pointer text-sm text-text-secondary">查看原来的整行笔迹</summary>
      <InlineHandwritingPad label="原来的整行笔迹" readOnly fullWidth
        canvasSize={{ width: 1000 * originalAspect, height: 1000 }}
        strokes={entry.strokes} onDrawingChange={() => {}} onChange={() => {}} />
    </details>}
    <SentenceBoard {...props} entry={entry} limit={workbookAnswerLimit} />
    {originalAspect && entry?.text.trim() && !entry.text.includes('□') && !validWorkbookAnswer(entry.text) &&
      <p className="text-center text-sm text-orange-800">AI 批改支持中文、标点和换行。</p>}
  </div>
}
