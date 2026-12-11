'use client'

import { useEffect, useState, type ReactNode } from 'react'
import type { WordEntry } from '@rosie/core'
import { hardWordKey } from '../../utils/hard-words'
import { lookupStoryCardWord, type StoryCardDefinition } from '../../utils/story-dictionary'
import WordPopup, { type WordSourceContext } from '../reading/WordPopup'

type Props = {
  term: string
  knownEntry?: WordEntry
  context?: WordSourceContext
  actions?: ReactNode
  onClose: () => void
}

export default function HardWordDetails({ term, knownEntry, context, actions, onClose }: Props) {
  const [lookup, setLookup] = useState<{ term: string; definition: StoryCardDefinition | null } | null>(null)
  const key = hardWordKey(knownEntry?.word ?? term)
  const definition = lookup?.term === key ? lookup.definition : undefined
  const hasChineseDefinition = Boolean(knownEntry?.chineseDef?.trim())
  useEffect(() => {
    if (hasChineseDefinition || !key) return
    const request = new AbortController()
    void lookupStoryCardWord('en', key, request.signal).catch(() => null).then((result) => {
      if (!request.signal.aborted) setLookup({ term: key, definition: result })
    })
    return () => request.abort()
  }, [hasChineseDefinition, key])

  const entry: WordEntry = {
    word: term, unit: '', lesson: '',
    ...knownEntry,
    explanation: knownEntry?.explanation?.trim() || definition?.meaningEn ||
      (hasChineseDefinition || definition?.meaningCn
        ? ''
        : definition === undefined && key ? '正在查词…' : '暂未找到释义。'),
    chineseDef: knownEntry?.chineseDef?.trim() || definition?.meaningCn,
    ipa: knownEntry?.ipa || definition?.ipa,
  }
  return <WordPopup entry={entry} sourceContext={context} mastery={undefined} showMastery={false} onClose={onClose}
    actions={actions} />
}
