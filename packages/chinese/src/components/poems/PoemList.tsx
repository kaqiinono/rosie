'use client'

import Link from 'next/link'
import type { ReactNode } from 'react'
import { POEMS } from '../../utils/g1b'
import { poemAttribution } from '../../utils/chinese-lesson-display'
import type { PoemEntry } from '../../utils/g1b/types'
import { ArrowIcon, StickerCard } from '@rosie/ui'
import { Badge, Button } from '@rosie/ui/themes'
import PoemScenery from './PoemScenery'

export type ChineseStudyTarget = {
  bookSlug: string
  kind: 'poem' | 'accumulation'
  id: string
  title: string
}

export type StudyHelpProps = { onExplain?: (target: ChineseStudyTarget) => void }

export function StudyHelpHint({ subject }: { subject: string }) {
  return (
    <p className="flex items-center gap-1.5 text-sm font-medium text-text-secondary">
      <span aria-hidden>💡</span> 点一点{subject}，让不不讲给你听
    </p>
  )
}

export function StudyText({ target, onExplain, children }: StudyHelpProps & {
  target: ChineseStudyTarget
  children: ReactNode
}) {
  if (!onExplain) return children
  const poem = target.kind === 'poem'
  return (
    <Button
      type="button"
      variant="ghost"
      color={poem ? 'violet' : 'teal'}
      radius="medium"
      className="m-0 h-auto min-h-11 w-full min-w-0 px-0 py-2"
      aria-haspopup="dialog"
      onClick={() => onExplain(target)}
    >
      <span className="sr-only">{poem ? `讲解《${target.title}》` : '讲解词句'}</span>
      {children}
    </Button>
  )
}

interface PoemListProps extends StudyHelpProps {
  basePath?: string
  bookSlug?: string
  poems?: PoemEntry[]
  detail?: boolean
}

export default function PoemList({
  basePath = '/chinese/poems', bookSlug = 'g1b', poems = POEMS, detail = false, onExplain,
}: PoemListProps) {
  const mixedRequirements = poems.some(poem => !poem.requiresRecite)
  const Heading = detail ? 'h1' : 'h3'
  return (
    <ul className={detail ? 'mx-auto max-w-lg' : 'grid gap-4 min-[560px]:grid-cols-2 min-[900px]:grid-cols-3 lg:gap-5 xl:grid-cols-4'}>
      {poems.map((poem) => {
        const href = `${basePath}/${poem.id}`
        const text = (
          <span className="block w-full min-w-0 text-center text-lg leading-8 font-medium tracking-[0.08em] whitespace-pre-line text-text-primary">
            {poem.lines.join('\n')}
          </span>
        )
        const content = (
          <>
            <PoemScenery poemId={poem.id} />
            <div className={`px-3 pt-4 text-center sm:px-4 ${onExplain ? '' : 'pb-4'}`}>
              <Heading className="text-xl leading-snug font-black text-balance text-violet-950 group-hover:underline">
                {poem.title}
              </Heading>
              <p className="mt-1 flex flex-wrap items-center justify-center gap-2 text-sm font-bold text-text-secondary">
                {poemAttribution(poem)}
                {mixedRequirements && poem.requiresRecite && <Badge radius="full" color="violet">必背</Badge>}
              </p>
              {!onExplain && <p className="mt-3">{text}</p>}
            </div>
          </>
        )
        return (
          <StickerCard as="li" key={poem.id} size="none" className="flex min-w-0 flex-col overflow-hidden">
            {detail ? content : (
              <Link href={onExplain ? `${href}?view=study` : href} aria-label={`查看《${poem.title}》`}
                className="group no-underline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-violet-700">
                {content}
              </Link>
            )}
            {onExplain && (
              <div className="flex flex-col items-center px-3 pt-1 pb-2 sm:px-4">
                {detail && <StudyHelpHint subject="诗句" />}
                <StudyText onExplain={onExplain} target={{ bookSlug, kind: 'poem', id: poem.id, title: poem.title }}>
                  {text}
                </StudyText>
              </div>
            )}
            <footer className="mx-3 mt-auto flex flex-wrap items-center justify-center gap-2 border-t border-kid-line py-3 sm:mx-4">
              {!detail && (
                <span className="w-full text-center text-sm font-bold text-text-secondary">
                  第{poem.unit}单元 · {poem.source === 'garden' ? '语文园地' : '课文'}
                </span>
              )}
              <Button asChild color="violet" size="2" className="min-h-11">
                <Link href={href} aria-label={`逐行默写《${poem.title}》`}>逐行默写 <ArrowIcon size={16} /></Link>
              </Button>
            </footer>
          </StickerCard>
        )
      })}
    </ul>
  )
}
