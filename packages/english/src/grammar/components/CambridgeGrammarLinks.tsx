'use client'

import dynamic from 'next/dynamic'
import { useAuth } from '@rosie/core'
import { AppDialog, LearningIcon, StickerCard } from '@rosie/ui'
import { Badge, Button, Spinner } from '@rosie/ui/themes'
import type { ReadingGrammarReference } from '../../utils/reading-data'
import { useGrammarAllUnits } from '../hooks/useGrammarOverview'
import { GRAMMAR_BOOKS } from '../types'

const GrammarUnitDetails = dynamic(() => import('./GrammarUnitDetails'), {
  loading: () => <Spinner />,
})

const GROUPS = [
  { role: 'foundation', title: '基础复习', color: 'sky' },
  { role: 'primary', title: '对应讲解', color: 'teal' },
  { role: 'extension', title: '进阶拓展', color: 'violet' },
] as const

export default function CambridgeGrammarLinks({ refs }: { refs: ReadingGrammarReference[] }) {
  const { user } = useAuth()
  const { entries, isLoading } = useGrammarAllUnits(user)

  return (
    <section className="space-y-3">
      <h3 className="text-text-primary flex items-center gap-2 font-bold">
        <LearningIcon name="learn" />
        剑桥语法
      </h3>
      {!user || isLoading ? (
        <p role="status" className="text-text-secondary flex items-center gap-2 text-sm">
          <Spinner /> 正在加载剑桥单元…
        </p>
      ) : (
        GROUPS.map(({ role, title, color }) => {
          const units = refs.filter((ref) => ref.role === role)
          if (!units.length) return null
          return (
            <div key={role} className="grid items-start gap-2 sm:grid-cols-[auto_1fr]">
              <h4>
                <Badge variant="soft" radius="full" color={color}>{title}</Badge>
              </h4>
              <div className={`grid gap-2 ${units.length > 1 ? 'md:grid-cols-2' : ''}`}>
                {units.map(({ book, unitNumber, label }) => {
                  const available = entries.some(
                    (entry) => entry.book === book && entry.unitNumber === unitNumber,
                  )
                  const content = (
                    <span className="min-w-0">
                      <span className="text-text-secondary block text-xs">
                        {GRAMMAR_BOOKS[book].labelZh} · Unit {unitNumber}
                      </span>
                      <span className="text-text-primary text-sm font-bold">{label}</span>
                    </span>
                  )
                  const key = `${book}-${unitNumber}`
                  if (!available) return (
                    <StickerCard key={key} tone="paper" elevation="flat" size="sm" radius="md"
                      className="flex items-center justify-between gap-2">
                      {content}
                      <Badge variant="soft" radius="full" color="gray">待开放</Badge>
                    </StickerCard>
                  )
                  return (
                    <AppDialog key={key} presentation="bottom-drawer" size="preview"
                      title={`${GRAMMAR_BOOKS[book].labelZh} · Unit ${unitNumber}`}
                      trigger={
                        <Button type="button" variant="surface" color={color} radius="large"
                          className="!h-auto !justify-start !whitespace-normal !p-3 text-left">
                          {content}
                        </Button>
                      }>
                      <GrammarUnitDetails book={book} unitNumber={unitNumber} />
                    </AppDialog>
                  )
                })}
              </div>
            </div>
          )
        })
      )}
    </section>
  )
}
