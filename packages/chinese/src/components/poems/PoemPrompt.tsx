import type { ReactNode } from 'react'
import { Pencil, StickerCard } from '@rosie/ui'
import { poemAttribution } from '../../utils/chinese-lesson-display'
import type { PoemEntry } from '../../utils/g1b/types'
import PoemScenery from './PoemScenery'

export default function PoemPrompt({ poem, currentLine, progress }: {
  poem: PoemEntry
  currentLine: number
  progress: ReactNode
}) {
  return (
    <StickerCard size="none" elevation="sm" className="@container w-full max-w-3xl overflow-hidden">
      <div className="grid text-center @lg:grid-cols-[38%_1fr]">
        <header className="flex items-center gap-2 px-3 pt-2 @lg:flex-col @lg:px-0 @lg:pt-0 @lg:pb-2">
          <div className="w-1/3 shrink-0 overflow-hidden rounded-lg @lg:w-full @lg:rounded-none">
            <PoemScenery poemId={poem.id} />
          </div>
          <div className="flex min-w-0 flex-1 flex-col justify-center @lg:px-2">
            <h2 className="text-lg leading-tight font-black tracking-wide text-balance text-violet-950 @lg:text-[22px]">{poem.title}</h2>
            <p className="mt-0.5 flex items-center justify-center gap-2 text-sm font-bold text-text-secondary">
              <span aria-hidden className="h-0.5 w-5 rounded-full bg-violet-200" />
              {poemAttribution(poem)}
              <span aria-hidden className="h-0.5 w-5 rounded-full bg-violet-200" />
            </p>
          </div>
        </header>
        <div className="grid min-w-0 content-center justify-items-center px-1 py-2 text-[clamp(1rem,8cqi,1.375rem)] leading-[1.5] font-medium tracking-[0.06em] text-text-primary @lg:border-l-2 @lg:border-dashed @lg:border-kid-line @lg:text-2xl @lg:leading-snug">
          {poem.lines.map((line, index) => index === currentLine ? (
            <p key={index} aria-current="step" className="relative rounded-xl bg-orange-100 px-2 font-bold text-orange-800">
              <span className="sr-only">请补写这一行</span>
              <Pencil size={18} aria-hidden className="absolute top-1/2 right-full mr-2 hidden -translate-y-1/2 text-orange-700 @xl:block" />
              <span aria-hidden="true" className="flex items-center">
                {Array.from(line, (char, i) => /[\u3400-\u9fff]/.test(char)
                  ? <span key={i} className="mx-[0.11em] size-[0.84em] rounded-[0.18em] border-2 border-orange-600 bg-white" />
                  : char)}
              </span>
            </p>
          ) : <p key={index}>{line}</p>)}
        </div>
      </div>
      <footer className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 border-t-2 border-kid-line bg-violet-50 px-3 py-2 text-sm font-bold text-violet-950 @lg:px-5 @lg:py-2.5">
        <div className="flex min-w-44 flex-1 items-center gap-3">
          <span className="shrink-0 tabular-nums" role="status">第 {currentLine + 1} / {poem.lines.length} 行</span>
          <div aria-hidden className="flex flex-1 gap-1.5">
            {poem.lines.map((_, index) => (
              <span key={index} className={`h-2 flex-1 rounded-full ${
                index < currentLine ? 'bg-violet-500' : index === currentLine ? 'bg-orange-400' : 'bg-violet-200'
              }`} />
            ))}
          </div>
        </div>
        {progress}
      </footer>
    </StickerCard>
  )
}
