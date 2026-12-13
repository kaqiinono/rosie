'use client'

import { useEffect, useState } from 'react'
import { supabase, useAuth } from '@rosie/core'
import { useEnglishWrong } from '../hooks/useEnglishWrong'
import EnglishQuickLinkCard, { type EnglishQuickLinkCardProps } from './EnglishQuickLinkCard'

const BASE = '/english/words'
const ART = '/english-adventure'

const LINKS = [
  {
    href: `${BASE}/cards`,
    illustration: `${ART}/words.webp`,
    label: '单词',
    description: '翻卡片，记单词',
    color: 'peach',
  },
  {
    href: `${BASE}/practice`,
    illustration: `${ART}/practice.webp`,
    label: '练习',
    description: '做选择，练拼写',
    color: 'violet',
  },
  {
    href: `${BASE}/daily`,
    illustration: `${ART}/plan.webp`,
    label: '计划',
    description: '学新词，跟进计划',
    color: 'sky',
  },
  {
    href: `${BASE}/reading`,
    illustration: `${ART}/reading.webp`,
    label: '阅读',
    description: '读课文，听朗读',
    color: 'mint',
  },
  {
    href: '/english/grammar',
    illustration: `${ART}/grammar.webp`,
    label: '语法',
    description: '学句型，做练习',
    color: 'sky',
  },
  {
    href: '/english/writing',
    illustration: '/math-adventure/notes.webp',
    label: '作文',
    description: '写故事，做自己的书',
    color: 'mint',
  },
] as const satisfies readonly EnglishQuickLinkCardProps[]

export default function EnglishQuickLinkGrid() {
  const { user } = useAuth()
  const { wrongKeys } = useEnglishWrong(user)
  // Only a total count is needed for the badge — never pull the full vocab.
  const [wordCount, setWordCount] = useState(0)
  const hardCount = wrongKeys.size

  useEffect(() => {
    if (!user) return
    let cancelled = false
    void supabase
      .from('vocabulary_positions')
      .select('word', { count: 'exact', head: true })
      .then(({ count }) => {
        if (!cancelled) setWordCount(count ?? 0)
      })
    return () => {
      cancelled = true
    }
  }, [user])

  return (
    <nav aria-label="英语学习入口" className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-4">
      {LINKS.map((link) => (
        <EnglishQuickLinkCard key={link.href} {...link} />
      ))}
      <EnglishQuickLinkCard
        href={`${BASE}/hard`}
        illustration={`${ART}/notebook.webp`}
        label="难词本"
        description="查收藏，复习错词"
        color="rose"
        badge={hardCount > 0 ? String(hardCount) : undefined}
        badgeLabel="个待巩固的练习错词"
      />
      <EnglishQuickLinkCard
        href="/english/library"
        illustration={`${ART}/library.webp`}
        label="词库"
        description="查单词和中英文释义"
        color="gold"
        badge={wordCount > 0 ? String(wordCount) : undefined}
        badgeLabel="条词库记录"
      />
    </nav>
  )
}
