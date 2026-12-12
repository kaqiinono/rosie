'use client'

import type { ReactNode } from 'react'
import type { WordEntry, WordMasteryInfo } from '@rosie/core'
import { useHardWordDefinition } from '../../hooks/useHardWordDefinition'
import WordPopup, { type WordSourceContext } from '../reading/WordPopup'

type Props = {
  term: string
  knownEntry?: WordEntry
  mastery?: WordMasteryInfo
  showMastery?: boolean
  context?: WordSourceContext
  actions?: ReactNode
  onClose: () => void
}

export default function HardWordDetails({ term, knownEntry, mastery, showMastery = false, context, actions, onClose }: Props) {
  const { definition, loading, error } = useHardWordDefinition(term, true, knownEntry)
  const entry: WordEntry = {
    word: term, unit: '', lesson: '',
    ...knownEntry,
    explanation: definition?.meaningEn || (definition?.meaningCn ? '' : loading ? '正在查词…' : error || '暂未找到释义。'),
    chineseDef: definition?.meaningCn,
    ipa: definition?.ipa,
  }
  return <WordPopup entry={entry} sourceContext={context} mastery={mastery} showMastery={showMastery} onClose={onClose}
    actions={actions} />
}
