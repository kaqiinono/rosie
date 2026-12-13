'use client'

import Link from 'next/link'
import { ArrowIcon, StickerCard } from '@rosie/ui'
import { Badge } from '@rosie/ui/themes'
import { HOUHAI_GRAMMAR_PATH, type HouhaiGrammarLesson } from '../houhai-grammar'
import { SnippetHighlight } from './GrammarSearchResults'

export function HouhaiGrammarCards({
  lessons,
  suffix = '',
}: {
  lessons: HouhaiGrammarLesson[]
  suffix?: string
}) {
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {lessons.map(({ passage, code, sections, snippet }) => (
        <StickerCard key={passage.key} asChild interactive elevation="sm" radius="md">
          <Link
            href={`${HOUHAI_GRAMMAR_PATH}/${passage.key}${suffix}`}
            prefetch={false}
            className="flex min-w-0 flex-col gap-2 no-underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700"
          >
            <div className="flex items-center justify-between gap-2">
              <Badge color="jade" radius="full" size="2">{code}</Badge>
              <span aria-hidden className="text-emerald-800"><ArrowIcon size={18} /></span>
            </div>
            {sections.map(({ id, title, titleZh }) => (
              <div key={id}>
                {titleZh && <h3 className="text-text-primary font-black">{titleZh}</h3>}
                <p lang="en" className="text-text-secondary text-sm font-semibold">{title}</p>
              </div>
            ))}
            {snippet ? (
              <SnippetHighlight {...snippet} />
            ) : (
              <p lang="en" className="mt-auto pt-1 text-sm leading-relaxed text-emerald-900">
                {sections[0].summary.contrasts[0]?.example}
              </p>
            )}
          </Link>
        </StickerCard>
      ))}
    </div>
  )
}
