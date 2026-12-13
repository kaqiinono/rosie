import { useState } from 'react'
import Image from 'next/image'
import { BookOpen, LearningIcon, StickerCard } from '@rosie/ui'
import { Badge, Button, Checkbox, TextArea } from '@rosie/ui/themes'
import { editingChecks, withSupport } from './tasks'
import { genres, supports, workLabel, type Genre, type Support, type WritingContent, type WritingTask } from './types'

interface ToolProps {
  content: WritingContent
  update: (patch: Partial<WritingContent>) => void
}

const starters: Record<Genre, string> = {
  description: 'I can see ___. It looks like ___.',
  narrative: 'One day, I ___. Then ___.',
  explanation: 'First, ___. Next, ___.',
  persuasion: 'I think ___ because ___.',
  response: 'I liked the part when ___ because ___.',
  creative: 'One night, ___ heard ___.',
  research: 'I wanted to know ___. I found out ___.',
}

export function TaskCard({ task }: { task: WritingTask }) {
  return (
    <StickerCard as="section" tone="mint" className="flex items-center justify-between gap-3">
      <div className="min-w-0 space-y-2">
        <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-emerald-900">
          <Badge color="green" radius="full">
            {task.assessment ?? workLabel(task.id, task.mode)}{task.genre && ' · ' + genres[task.genre]}
          </Badge>
          {task.grade && !task.pages && <span>G{task.grade}</span>}
          {task.grade && task.pages && (
            <span>Write Source · G{task.grade} · {task.mode === 'daily' ? task.pages : '第 ' + task.pages + ' 页'}</span>
          )}
          {task.readingKey && <span>{task.readingKey.toUpperCase().replace('-', ' ')}</span>}
        </div>
        <h2 className="text-xl leading-tight font-black wrap-anywhere text-emerald-950 sm:text-2xl">{task.title}</h2>
        {task.prompt && <p lang="en" className="text-base leading-relaxed font-semibold whitespace-pre-line">{task.prompt}</p>}
        <p className="text-sm leading-6 text-emerald-900">{task.goal}</p>
        {task.inspiration && (
          <details open className="text-sm leading-6 wrap-anywhere">
            <summary className="cursor-pointer font-bold">我的素材 · 读完点这里合上</summary>
            <p className="text-base whitespace-pre-wrap">{task.inspiration.text}</p>
            {task.inspiration.source && <p>出处 · {task.inspiration.source}</p>}
            {task.inspiration.note && <p>记一记 · {task.inspiration.note}</p>}
          </details>
        )}
      </div>
      {task.mode === 'picture' && (
        <Image src="/home-stickers/story-house.webp" width={162} height={162} alt="一本打开的书上长出一间橙色屋顶的小房子" unoptimized className="w-[30%] shrink-0" />
      )}
    </StickerCard>
  )
}

export function Planner({ content, update }: ToolProps) {
  const { task, notes } = content
  return (
    <section className="space-y-3">
      <p className="text-text-secondary text-sm">先记下几个关键词。可以用中文，也可以跳过，直接写初稿。</p>
      <div className="grid gap-3 sm:grid-cols-2">
        {task.plan.map((question, index) => (
          <StickerCard key={question} tone={index % 2 ? 'sky' : 'peach'} elevation="sm">
            <label className="flex h-full flex-col gap-3">
              <span className="flex items-start gap-2 font-bold">
                <Badge size="2" color={index % 2 ? 'blue' : 'orange'} radius="full">{index + 1}</Badge>
                {question}
              </span>
              <TextArea
                aria-label={question} value={notes[index]} maxLength={1500} rows={3}
                className="mt-auto w-full" resize="vertical" size="3"
                placeholder="写下我的想法…"
                onChange={event => update({
                  notes: notes.map((note, i) => i === index ? event.target.value : note),
                })}
              />
            </label>
          </StickerCard>
        ))}
      </div>
    </section>
  )
}

export function WritingHints({ content, update }: ToolProps) {
  const { task, support, notes, stage } = content
  const [active, setActive] = useState<Support | undefined>(
    content.approach === 1 && stage === 'plan' && task.model ? 'model' : undefined,
  )
  const starter = task.grade && task.grade <= 2 && task.genre ? starters[task.genre] : null
  const showNotes = stage !== 'plan' && notes.some(note => note.trim())
  const options: Support[] = []
  if (task.model && (!content.approach || content.approach === 1)) options.push('model')
  if (content.approach !== 4 && task.words.length) options.push('words')
  if (content.approach !== 4 && stage === 'draft') options.push('reader')
  const ask = () => {
    const text = content.body.trim()
    if (!text) return '你脑海里最清楚的画面是什么？先说给自己听，再写下来。'
    if (/\b(nice|good|bad|cool|great|very)\b/i.test(text)) {
      return '能用一个动作、声音或例子，让我猜出你的感受吗？'
    }
    return task.revise[0]
  }
  return (
    <div className="space-y-3">
      {showNotes && (
        <details className="text-sm">
          <summary className="cursor-pointer py-2 font-bold text-emerald-900">我的构思</summary>
          <ol className="space-y-2">
            {notes.map((note, i) => note.trim() ? (
              <li key={i} className="flex items-start gap-2">
                <Badge radius="full" color="green">{i + 1}</Badge>
                <span className="whitespace-pre-wrap wrap-anywhere">{note}</span>
              </li>
            ) : null)}
          </ol>
        </details>
      )}
      <div className="flex flex-wrap gap-2">
        {options.map(option => (
          <Button
            key={option} variant={active === option ? 'solid' : 'soft'} color="violet"
            aria-expanded={active === option}
            onClick={() => {
              if (active === option) return setActive(undefined)
              setActive(option)
              if (!support.includes(option)) update({ support: withSupport(support, option) })
            }}
          >
            {option === 'model' && <BookOpen size={16} aria-hidden />}
            {supports[option]}
          </Button>
        ))}
      </div>
      {active && (
        <StickerCard variant="soft" tone="violet" radius="md" className="space-y-3">
          {active === 'model' && (
            <>
              <p lang="en" className="text-base leading-7 whitespace-pre-wrap">{task.model}</p>
              <p className="text-sm leading-6 font-semibold text-violet-950">{task.notice}</p>
            </>
          )}
          {active === 'words' && (
            <>
              <div className="flex flex-wrap gap-2">
                {task.words.map(word => <Badge key={word} color="violet" size="3" radius="full">{word}</Badge>)}
              </div>
              {starter && (
                <div>
                  <p className="text-sm text-violet-900">想试试这样的句子吗？空白处换成你自己的想法。</p>
                  <p lang="en" className="mt-1 text-lg font-bold">{starter}</p>
                </div>
              )}
            </>
          )}
          {active === 'reader' && <p className="font-semibold">{ask()}</p>}
        </StickerCard>
      )}
    </div>
  )
}

export function Checklist({ content, update }: ToolProps) {
  const { checked, task, stage } = content
  const editing = stage === 'edit'
  const items = editing ? editingChecks : task.revise
  return (
    <StickerCard tone={editing ? 'sky' : 'peach'} variant="soft" className="space-y-1">
      <h3 className="mb-2 flex items-center gap-2 font-black">
        <LearningIcon name="learn" />{editing ? '再看拼写和标点' : '先读意思，改一处内容'}
      </h3>
      {items.map((question, index) => {
        const key = stage + index
        return (
          <label key={key} className="flex min-h-10 cursor-pointer items-start gap-2 py-2">
            <Checkbox
              size="3" color="green" checked={checked.includes(key)}
              onCheckedChange={value => update({
                checked: value ? [...checked, key] : checked.filter(item => item !== key),
              })}
            />
            <span className="text-sm leading-6">{question}</span>
          </label>
        )
      })}
    </StickerCard>
  )
}
