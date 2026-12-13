'use client'

import { useState } from 'react'
import { FormSelect, StickerCard } from '@rosie/ui'
import { Badge, Button } from '@rosie/ui/themes'
import { genres, traits, type Genre, type Grade, type Trait, type WorkSummary, type WritingTask } from '../types'
import { type delayedPractice, focusHistory, focusTask, suggestedFocus } from './practice'

interface Props {
  works: WorkSummary[]
  grade: Grade
  onWrite: (task: WritingTask) => void
  onOpen: (id: string) => void
}

export function PracticeToday({ later, focus, grade, onWrite, onOpen }: Omit<Props, 'works'> & {
  later: ReturnType<typeof delayedPractice>
  focus: ReturnType<typeof suggestedFocus>
}) {
  if (!later.length && !focus) return null
  const current = later[0]
  return (
    <StickerCard as="section" tone="paper" className="space-y-3">
      <h2 className="font-black">G{grade} · 再试一次</h2>
      {current && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0 flex-1 basis-48">
            <strong>隔几天换题写 · {current.task.title}</strong>
            <p className="text-text-secondary text-sm wrap-anywhere">
              写过《{current.source.title}》了。{current.draft ? '接着写上次的草稿吧。' :
                current.ready ? '这次换个题目，试着自己写。' : current.due + ' 再来试试。'}
            </p>
          </div>
          {(current.ready || current.draft) && (
            <Button color="green" onClick={() => current.draft ? onOpen(current.draft.id) : onWrite(current.task)}>
              {current.draft ? '接着写' : '试试新题'}
            </Button>
          )}
        </div>
      )}
      {later.length > 1 && (
        <details>
          <summary className="cursor-pointer py-1 text-sm font-bold text-emerald-900">还有 {later.length - 1} 道换题练习</summary>
          {later.slice(1).map(({ task, draft, due, ready }) => (
            <div key={task.id} className="flex flex-wrap items-center justify-between gap-2 py-1 text-sm">
              <span>{task.title}</span>
              {ready || draft
                ? <Button variant="soft" onClick={() => draft ? onOpen(draft.id) : onWrite(task)}>{draft ? '接着写' : '去练习'}</Button>
                : <span>{due} 可写</span>}
            </div>
          ))}
        </details>
      )}
      {focus && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0 flex-1 basis-48">
            <strong>练练{traits[focus.skill]} · {focus.task.title}</strong>
            <p className="text-text-secondary text-sm wrap-anywhere">《{focus.source.title}》 · {focus.reason}</p>
            <Button color="gray" size="1" variant="soft" onClick={() => onOpen(focus.source.id)}>读读原作</Button>
          </div>
          <Button color="violet" onClick={() => focus.draft ? onOpen(focus.draft.id) : onWrite(focus.task)}>
            {focus.draft ? '接着写' : '练一练'}
          </Button>
        </div>
      )}
    </StickerCard>
  )
}

export function FocusWorkshop({ grade, works, onWrite, onOpen }: Props) {
  const focus = suggestedFocus(works, grade)
  const [skill, setSkill] = useState<Trait>(focus?.skill ?? 'ideas')
  const [genre, setGenre] = useState<Genre | null>(focus?.source.genre ?? null)
  const suggestion = focus && focus.skill === skill && focus.source.genre === genre ? focus : undefined
  const task = suggestion?.task ?? focusTask(grade, skill, genre)
  const { draft, previous } = focusHistory(works, grade, skill, genre)
  return (
    <StickerCard as="section" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-black">我想练哪个本领？</h2>
        <FormSelect ariaLabel="选择练习文体" value={genre ?? ''} onValueChange={value => setGenre(value ? value as Genre : null)}
          options={[{ value: '', label: '不限文体' }, ...Object.entries(genres).map(([value, label]) => ({ value, label }))]} />
      </div>
      <div role="group" aria-label="选择写作本领" className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {Object.entries(traits).map(([key, label]) => (
          <Button size="3" key={key} color="green" aria-pressed={skill === key}
            variant={skill === key ? 'solid' : 'soft'} onClick={() => setSkill(key as Trait)}>{label}</Button>
        ))}
      </div>
      <StickerCard variant="soft" tone="mint" className="space-y-2">
        {suggestion && <Badge radius="full" color="green">
          {suggestion.source.practiceFocus === skill ? '你选的练习目标' : '根据最近的作品推荐'}
        </Badge>}
        <h3 className="font-black">{task.title}</h3>
        <p lang="en" className="text-lg leading-7">{task.prompt}</p>
        <p className="text-sm leading-6">{task.goal}</p>
      </StickerCard>
      <div className="flex flex-wrap gap-2">
        <Button size="3" color="green" onClick={() => draft ? onOpen(draft.id) : onWrite(task)}>
          {draft ? '接着写' : previous ? '再试一次' : '自己写一写'}
        </Button>
        {previous && <Button variant="soft" onClick={() => onOpen(previous.id)}>读上次的练习</Button>}
      </div>
    </StickerCard>
  )
}
