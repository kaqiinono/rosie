'use client'

import type { RefObject } from 'react'
import { useAuth } from '@rosie/core'
import { saveReadingHardWord } from '../../hooks/useHardWords'
import { saveExcerpt } from '../../writing/materials/notes'
import type { ReadingPassage } from '../../utils/reading-data'
import ReadingSelectionToolbar, { selectedProse } from './ReadingSelectionToolbar'

function paragraphOf(node: Node) {
  const element = node instanceof Element ? node : node.parentElement
  return element?.closest<HTMLElement>('p[data-textbook-paragraph]')
}

const sentenceSegmenter = typeof Intl.Segmenter === 'function'
  ? new Intl.Segmenter('en', { granularity: 'sentence' })
  : undefined

function textbookSentence(range: Range, sourceKey: string, selected: string) {
  const paragraph = paragraphOf(range.startContainer)
  if (!paragraph || paragraph !== paragraphOf(range.endContainer)) return

  // Audio cues may divide one sentence into several spans or contain two sentences.
  // Locate the selection in the paragraph's prose independently of those cues.
  const contents = document.createRange()
  contents.selectNodeContents(paragraph)
  const text = selectedProse(contents)
  contents.setEnd(range.startContainer, range.startOffset)
  const before = selectedProse(contents).length
  const start = before + selected.length - selected.trimStart().length
  const end = before + selected.trimEnd().length
  const index = Number(paragraph.dataset.textbookParagraph)
  if (sentenceSegmenter) {
    const segment = sentenceSegmenter.segment(text).containing(start)
    if (segment && end <= segment.index + segment.segment.length) {
      return { sourceKey, index, text: segment.segment.trim() }
    }
    return
  }
  // Older browsers use the textbook reader's punctuation boundaries.
  let offset = 0
  for (const sentence of text.split(/(?<=[.!?])(?=\s)|(?<=\n)/u)) {
    if (start >= offset && end <= offset + sentence.length) return { sourceKey, index, text: sentence.trim() }
    offset += sentence.length
  }
}

export default function TextbookSelectionToolbar({ root, passage }: {
  root: RefObject<HTMLDivElement | null>
  passage: ReadingPassage
}) {
  const { user } = useAuth()
  return user && <ReadingSelectionToolbar key={JSON.stringify([user.id, passage.key])} root={root} language="en"
    sentenceForRange={textbookSentence} saveLabel="加入难词本" maxTermLength={120}
    onExcerpt={async (sentence, term) => sentence.sourceKey === passage.key &&
      saveExcerpt(user.id, passage.key + ' · ' + passage.title, sentence.text, term)}
    onSave={async (sentence, term) => {
      if (sentence.sourceKey !== passage.key) return false
      await saveReadingHardWord(user.id, passage, term, sentence.text)
      return true
    }} />
}
