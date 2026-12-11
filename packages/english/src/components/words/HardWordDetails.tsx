'use client'

import { useEffect, useState, type ReactNode } from 'react'
import Link from 'next/link'
import type { WordEntry } from '@rosie/core'
import { Badge } from '@rosie/ui/themes'
import { hardWordKey, type HardWordSource } from '../../utils/hard-words'
import { lookupStoryCardWord, type StoryCardDefinition } from '../../utils/story-dictionary'
import WordPopup, { type WordSourceContext } from '../reading/WordPopup'

const sourceNames = { film: '电影', story: '故事', reading: '课文' }

function normalizeQuote(sentence: string) {
  return sentence.replace(/\s+/gu, ' ').trim()
}

function filmTime(positionMs: number) {
  const seconds = Math.floor(positionMs / 1000)
  const hours = Math.floor(seconds / 3600)
  const minutes = Math.floor(seconds / 60) % 60
  const remainder = String(seconds % 60).padStart(2, '0')
  return hours ? hours + ':' + String(minutes).padStart(2, '0') + ':' + remainder : minutes + ':' + remainder
}

export function HardWordSources({ sources }: { sources: HardWordSource[] }) {
  return <ul className="space-y-2">
    {sources.map((source) => <li key={source.id}>
      <div className="flex flex-wrap items-center gap-2">
        <Badge variant="soft" radius="full" color="amber">{sourceNames[source.kind]}</Badge>
        <Link className="text-sm font-bold underline underline-offset-2" href={source.href}>
          {source.title}{source.positionMs !== undefined ? ' · ' + filmTime(source.positionMs) : ''}
        </Link>
      </div>
      <p className="mt-1 whitespace-pre-line text-sm text-text-secondary" lang={source.kind === 'film' ? undefined : 'en'}>
        {source.sentence}
      </p>
    </li>)}
  </ul>
}

type Props = {
  term: string
  sources?: HardWordSource[]
  knownEntry?: WordEntry
  context?: WordSourceContext
  actions?: ReactNode
  onClose: () => void
}

export default function HardWordDetails({ term, sources = [], knownEntry, context, actions, onClose }: Props) {
  const currentQuote = context && normalizeQuote(context.sentence)
  const otherSources = currentQuote
    ? sources.filter((source) => normalizeQuote(source.sentence) !== currentQuote)
    : sources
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
    actions={<div className="space-y-3">
      {otherSources.length > 0 && <section aria-label="收藏来源"><HardWordSources sources={otherSources} /></section>}
      {actions}
    </div>} />
}
