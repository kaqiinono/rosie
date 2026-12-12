'use client'

import { migrateProjectMediaUrl } from '@rosie/core/project-media-url'
import { StickerCard } from '@rosie/ui'
import { Badge } from '@rosie/ui/themes'
import type { ReactNode } from 'react'
import type { AgentAction, AgentBlock } from '../../types'
import RosieAssistantAvatar from '../RosieAssistantAvatar'
import AnalysisImage from '@rosie/ui/AnalysisImage'
import ProblemSolutionView from '@rosie/ui/ProblemSolutionView'
import AgentActionBar from './AgentActionBar'

/** Lightweight HTML sanitizer for admin-authored note content (no <script>, no event handlers). */
function sanitizeNoteHtml(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/\son\w+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/javascript\s*:/gi, '')
    .replace(/(\ssrc\s*=\s*)(["'])([^"']+)\2/gi, (_, attr: string, quote: string, src: string) =>
      attr + quote + migrateProjectMediaUrl(src, 'math') + quote)
}

function LessonNotesCards({ notes }: { notes: Array<{ title: string | null; bodyHtml: string }> }) {
  return (
    <div className="space-y-2">
      <div className="flex items-center gap-1.5 text-sm font-bold text-violet-900">
        📝 本讲笔记
        <Badge radius="full" color="violet">
          {notes.length} 条
        </Badge>
      </div>
      {notes.map((note, i) => (
        <StickerCard key={i} tone="violet" variant="soft" radius="md" size="sm">
          {note.title ? (
            <div className="mb-1 text-sm font-bold text-violet-800">{note.title}</div>
          ) : null}
          <div
            className="text-sm leading-relaxed text-slate-700 [&_img]:max-w-full [&_img]:rounded-lg [&_ol]:my-0.5 [&_ol]:list-decimal [&_ol]:pl-4 [&_p]:my-0.5 [&_p:last-child]:mb-0 [&_strong]:font-bold [&_strong]:text-slate-900 [&_ul]:my-0.5 [&_ul]:list-disc [&_ul]:pl-4"
            dangerouslySetInnerHTML={{ __html: sanitizeNoteHtml(note.bodyHtml) }}
          />
        </StickerCard>
      ))}
    </div>
  )
}

function WordCard({ block }: { block: Extract<AgentBlock, { type: 'word_card' }> }) {
  return (
    <div className="rounded-2xl border border-emerald-100 bg-emerald-50/80 p-4">
      <div className="text-2xl font-bold text-emerald-900">{block.word}</div>
      {block.ipa ? <div className="mt-1 text-sm text-emerald-700">{block.ipa}</div> : null}
      <div className="mt-2 text-base text-emerald-900">{block.chineseDef}</div>
      {block.example ? (
        <div className="mt-2 text-sm text-emerald-800 italic">{block.example}</div>
      ) : null}
    </div>
  )
}

function CharCard({ block }: { block: Extract<AgentBlock, { type: 'char_card' }> }) {
  return (
    <div className="rounded-2xl border border-amber-100 bg-amber-50/80 p-4">
      <div className="text-4xl font-bold text-amber-900">{block.char}</div>
      <div className="mt-1 text-sm text-amber-800">{block.pinyin}</div>
      {block.phrases.length > 0 ? (
        <div className="mt-2 text-sm text-amber-900">
          组词：{block.phrases.slice(0, 5).join('、')}
        </div>
      ) : null}
    </div>
  )
}

function PassageBlock({ block }: { block: Extract<AgentBlock, { type: 'passage_excerpt' }> }) {
  return (
    <div className="rounded-2xl border border-violet-100 bg-violet-50/70 p-4">
      <div className="text-base font-bold text-violet-900">《{block.title}》</div>
      <div className="mt-2 space-y-2 text-sm leading-relaxed text-violet-950">
        {block.paragraphs.map((p, i) => (
          <p key={i}>{p}</p>
        ))}
      </div>
    </div>
  )
}

const BOOK_LABELS: Record<string, string> = {
  g1b: '一年级下册',
  g2a: '二年级上册',
  g2b: '二年级下册',
}

function LiteratureBlock({ block }: { block: Extract<AgentBlock, { type: 'chinese_literature' }> }) {
  const poem = block.kind === 'poem'
  const book = BOOK_LABELS[block.bookSlug]
  return (
    <StickerCard as="section" tone="peach" variant="soft" radius="md" size="sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Badge color={poem ? 'violet' : 'teal'} radius="full">
          {poem ? '古诗原文' : '日积月累原文'}
        </Badge>
        <span className="text-text-secondary text-xs font-bold">
          {book && `${book} · `}第 {block.unit} 单元
        </span>
      </div>
      <div className="text-text-primary mx-auto max-w-prose py-2 text-center [overflow-wrap:anywhere]">
        {block.title !== block.lines[0] && (
          <h3 className="text-lg font-bold">{block.title}</h3>
        )}
        {block.attribution && <p className="text-text-secondary mt-1 text-sm">{block.attribution}</p>}
        <div className="mt-3 space-y-1 text-lg leading-8">
          {block.lines.map((line, index) => (
            <p key={index} className="whitespace-pre-wrap">
              {block.title === '歇后语' && index === 1 ? '——' : null}
              {block.focusLine === index + 1 ? (
                <mark className="rounded-md bg-orange-200 px-1 py-0.5 font-bold text-orange-950">
                  <span className="sr-only">第 {index + 1} 句</span>
                  {line}
                </mark>
              ) : line}
            </p>
          ))}
        </div>
      </div>
    </StickerCard>
  )
}

function MathSolutionBlock({ block }: { block: Extract<AgentBlock, { type: 'math_solution' }> }) {
  const isSimilar = block.title.startsWith('相似例题')

  if (isSimilar && block.steps.length > 1) {
    // Similar problem: first step is the problem text, rest are solution steps
    const [problemText, ...solutionSteps] = block.steps
    return (
      <div className="space-y-2">
        <div className="text-sm font-bold text-indigo-950">{block.title}</div>
        <div className="border-kid-line rounded-lg border-2 bg-slate-50 p-3">
          <div className="mb-1 text-xs font-bold text-slate-600">📝 题目</div>
          <div className="text-sm leading-relaxed text-slate-800">{problemText}</div>
        </div>
        <ProblemSolutionView
          analysis={solutionSteps}
          heading="解题过程"
          headingIcon="💡"
          variant="yellow"
          image={
            block.analysisImageUrl ? (
              <AnalysisImage src={migrateProjectMediaUrl(block.analysisImageUrl, 'math')} alt={`${block.title}题解图`} />
            ) : undefined
          }
        />
        {block.finalAnswer ? (
          <div className="mt-2 text-sm font-semibold text-indigo-800">
            答案：{block.finalAnswer}
          </div>
        ) : null}
      </div>
    )
  }

  return (
    <div className="space-y-2">
      <div className="text-sm font-bold text-indigo-950">{block.title}</div>
      <ProblemSolutionView
        analysis={block.steps}
        variant="yellow"
        image={
          block.analysisImageUrl ? (
            <AnalysisImage src={migrateProjectMediaUrl(block.analysisImageUrl, 'math')} alt={`${block.title}题解图`} />
          ) : undefined
        }
      />
      {block.finalAnswer ? (
        <div className="mt-2 text-sm font-semibold text-indigo-800">答案：{block.finalAnswer}</div>
      ) : null}
    </div>
  )
}

function TypingIndicator() {
  return (
    <div role="status" className="flex items-center gap-2 py-1">
      <span className="text-sm font-bold text-slate-600">不不正在想</span>
      <span aria-hidden className="flex items-end gap-1">
        {[0, 1, 2].map((i) => (
          <span
            key={i}
            className="ai-typing-dot size-1.5 rounded-full bg-rose-500"
            style={{ animationDelay: `${i * 0.16}s` }}
          />
        ))}
      </span>
    </div>
  )
}

function StreamingCursor() {
  return (
    <span
      aria-hidden
      className="ai-streaming-cursor ml-0.5 inline-block h-4 w-[2px] translate-y-[2px] rounded-full bg-rose-500"
    />
  )
}

type AiMessageRendererProps = {
  text: string
  blocks: AgentBlock[]
  actions: AgentAction[]
  role: 'user' | 'assistant'
  streaming?: boolean
  renderMathProblem?: (problemId: string, renderRemainingActions?: () => ReactNode) => ReactNode
  renderWordCard?: (block: Extract<AgentBlock, { type: 'word_card' }>) => ReactNode
  renderCharCard?: (block: Extract<AgentBlock, { type: 'char_card' }>) => ReactNode
  renderPoemRecite?: (block: Extract<AgentBlock, { type: 'poem_recite' }>) => ReactNode
  renderPassage?: (block: Extract<AgentBlock, { type: 'passage_excerpt' }>) => ReactNode
  renderLearningStatus?: (block: Extract<AgentBlock, { type: 'learning_status' }>) => ReactNode
  renderTodayTasks?: (block: Extract<AgentBlock, { type: 'today_tasks' }>) => ReactNode
}

export default function AiMessageRenderer({
  text,
  blocks,
  actions,
  role,
  streaming,
  renderMathProblem,
  renderWordCard,
  renderCharCard,
  renderPoemRecite,
  renderPassage,
  renderLearningStatus,
  renderTodayTasks,
}: AiMessageRendererProps) {
  if (role === 'user') {
    return (
      <div className="flex justify-end">
        <p className="max-w-[88%] rounded-[22px_22px_6px_22px] bg-rose-700 px-4 py-3 text-base leading-7 whitespace-pre-wrap text-white [overflow-wrap:anywhere] sm:max-w-[76%]">
          {text}
        </p>
      </div>
    )
  }

  // 窄屏上的学科练习占满一行，不让头像挤压题目和作答区。
  const wide = blocks.some((block) => block.type !== 'text')
  const characters = blocks.filter((block) => block.type === 'char_card')
  const literature = blocks.some((block) => block.type === 'chinese_literature')
  const explanation = literature
    ? blocks.filter((block) => block.type === 'text').map((block) => block.content).join('\n') || text
    : ''
  const practice = renderMathProblem && blocks.find((block) => block.type === 'math_problem')
  const availableActions = practice
    ? actions.filter((action) => action.type !== 'open_problem' || action.problemId !== practice.problemId)
    : actions
  return (
    <div className="flex w-full items-start gap-2 sm:gap-3">
      <RosieAssistantAvatar className={`h-10 w-12 sm:h-12 sm:w-16 ${wide ? 'hidden sm:block' : ''}`} />
      <StickerCard
        size="sm"
        elevation="sm"
        radius="md"
        className={`min-w-0 space-y-3 ${wide ? 'flex-1' : 'sm:max-w-[78%]'}`}
        aria-busy={streaming}
      >
        {explanation && (
          <section className="space-y-1.5 px-1">
            <h3 className="text-sm font-bold text-orange-800">不不讲解</h3>
            <p className="text-text-primary text-base leading-7 whitespace-pre-wrap [overflow-wrap:anywhere]">
              {explanation}
              {streaming ? <StreamingCursor /> : null}
            </p>
          </section>
        )}
        {streaming && !text && blocks.length === 0 ? (
          <TypingIndicator />
        ) : blocks.length > 0 ? (
          blocks.map((block, index) => {
            if (block.type === 'word_card')
              return (
                <div key={index}>{renderWordCard?.(block) ?? <WordCard block={block} />}</div>
              )
            if (block.type === 'char_card') {
              if (block !== characters[0]) return null
              return (
                <div key={index} className="@container">
                  <div className={characters.length === 2 ? 'grid gap-3 @2xl:grid-cols-2' : 'space-y-3'}>
                    {characters.map((card) => (
                      <div key={card.sourceRef} className="min-w-0">
                        {renderCharCard?.(card) ?? <CharCard block={card} />}
                      </div>
                    ))}
                  </div>
                </div>
              )
            }
            if (block.type === 'passage_excerpt')
              return (
                <div key={index}>
                  {renderPassage?.(block) ?? <PassageBlock block={block} />}
                </div>
              )
            if (block.type === 'chinese_literature')
              return <LiteratureBlock key={index} block={block} />
            if (block.type === 'math_solution')
              return <MathSolutionBlock key={index} block={block} />
            if (block.type === 'math_problem') {
              return (
                <div key={index} className="min-w-0 overflow-hidden rounded-2xl">
                  {renderMathProblem ? (
                    renderMathProblem(block.problemId)
                  ) : (
                    <div className="rounded-2xl bg-indigo-50 p-4 text-sm font-semibold text-indigo-800 ring-1 ring-indigo-100">
                      《{block.title}》可在学习页面的浮层中直接作答。
                    </div>
                  )}
                </div>
              )
            }
            if (block.type === 'poem_recite') {
              return (
                <div key={index} className="min-w-0 overflow-hidden rounded-2xl">
                  {renderPoemRecite?.(block) ?? (
                    <div className="rounded-2xl bg-violet-50 p-4 text-sm font-semibold text-violet-800 ring-1 ring-violet-100">
                      《{block.title}》背诵练习可在学习页面的浮层中完成。
                    </div>
                  )}
                </div>
              )
            }
            if (block.type === 'learning_status') {
              return (
                <div key={index}>
                  {renderLearningStatus?.(block) ?? (
                    <div className="rounded-2xl bg-sky-50 p-4 text-sm font-semibold text-sky-800 ring-1 ring-sky-100">
                      学习状态可在学习页面的浮层中查看。
                    </div>
                  )}
                </div>
              )
            }
            if (block.type === 'today_tasks') {
              return (
                <div key={index}>
                  {renderTodayTasks?.(block) ?? (
                    <div className="rounded-2xl bg-amber-50 p-4 text-sm font-semibold text-amber-800 ring-1 ring-amber-100">
                      今日任务可在学习页面的浮层中查看。
                    </div>
                  )}
                </div>
              )
            }
            if (block.type === 'lesson_notes') {
              return <LessonNotesCards key={index} notes={block.notes} />
            }
            if (block.type === 'text' && !literature) {
              return (
                <p key={index} className="text-base leading-7 whitespace-pre-wrap text-slate-900 [overflow-wrap:anywhere]">
                  {block.content}
                </p>
              )
            }
            return null
          })
        ) : (
          <p className="text-base leading-7 whitespace-pre-wrap text-slate-900 [overflow-wrap:anywhere]">
            {text}
            {streaming ? <StreamingCursor /> : null}
          </p>
        )}
        <AgentActionBar actions={availableActions} renderMathProblem={renderMathProblem} />
      </StickerCard>
    </div>
  )
}
