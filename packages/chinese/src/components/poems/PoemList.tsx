'use client'

import Link from 'next/link'
import { POEMS } from '../../utils/g1b'
import type { PoemEntry } from '../../utils/g1b/types'
import { StickerCard } from '@rosie/ui'
import { Badge } from '@rosie/ui/themes'

interface PoemListProps {
  basePath?: string
  poems?: PoemEntry[]
}

export default function PoemList({ basePath = '/chinese/poems', poems = POEMS }: PoemListProps) {
  return (
    <ul className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,18rem),1fr))] gap-3 sm:gap-4">
      {poems.map((poem) => (
        <li key={poem.id}>
          <StickerCard asChild interactive tone="violet" radius="md" elevation="sm">
            <Link
              href={`${basePath}/${poem.id}`}
              className="block h-full min-h-32 no-underline focus-visible:ring-2 focus-visible:ring-violet-400 focus-visible:ring-offset-2"
            >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-base font-extrabold text-violet-900">{poem.title}</h3>
                <p className="mt-0.5 text-xs text-violet-600">
                  {poem.dynasty} · {poem.author}
                </p>
              </div>
              {poem.requiresRecite && (
                <Badge variant="solid" radius="full" color="violet" className="shrink-0 text-[10px] font-bold">
                  必背
                </Badge>
              )}
            </div>
            <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-text-secondary">
              {poem.lines.join('')}
            </p>
            </Link>
          </StickerCard>
        </li>
      ))}
    </ul>
  )
}
