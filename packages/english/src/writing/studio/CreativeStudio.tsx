'use client'

import { useState } from 'react'
import { businessDate } from '@rosie/core/calendar'
import { FormSelect, LearningIcon, StickerCard } from '@rosie/ui'
import { Badge, Button, TextField } from '@rosie/ui/themes'
import { genres, stages, type Genre, type Grade, type WorkSummary, type WritingTask, type WritingWork } from '../types'
import { ideas, studioKey, studioTask } from './ideas'
import PersonalBook from './PersonalBook'
import { MaterialShelf } from '../materials/MaterialShelf'

interface Props {
  owner: string
  works: WorkSummary[]
  grade: Grade
  onRead: (id: string) => Promise<WritingWork>
  onOpen: (id: string) => void
  onWrite: (task: WritingTask) => void
}

const options = [
  { value: '', label: '不限文体' },
  ...Object.entries(genres).map(([value, label]) => ({ value, label })),
]

export default function CreativeStudio({ owner, works, grade, onRead, onOpen, onWrite }: Props) {
  const drafts = works.filter(work =>
    !work.finished && work.mode === 'free' && work.task_key === studioKey(work.genre),
  )

  return (
    <div className="space-y-5">
      <NewPiece grade={grade} onWrite={onWrite} />
      {drafts.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-lg font-black">我的创作草稿 · {drafts.length}</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            {drafts.map(work => (
              <StickerCard as="article" key={work.id} size="sm" elevation="sm" className="flex items-center justify-between gap-2">
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge radius="full" color="violet">{work.genre ? genres[work.genre] : '自由创作'}</Badge>
                    <span className="text-text-secondary text-xs">
                      {stages[work.stage]} · {businessDate(work.updated_at)}
                    </span>
                  </div>
                  <h3 className="line-clamp-2 font-bold wrap-anywhere">{work.title}</h3>
                </div>
                <Button
                  size="3" color="green" variant="soft" className="shrink-0"
                  aria-label={'接着写《' + work.title + '》'} onClick={() => onOpen(work.id)}
                >接着写</Button>
              </StickerCard>
            ))}
          </div>
        </section>
      )}
      <MaterialShelf owner={owner} works={works} grade={grade} onWrite={onWrite} onOpen={onOpen} />
      <PersonalBook key={owner} owner={owner} works={works.filter(work => work.finished)} onRead={onRead} />
    </div>
  )
}

function NewPiece({ grade, onWrite }: Pick<Props, 'grade' | 'onWrite'>) {
  const [genre, setGenre] = useState<Genre | null>(null)
  const [topic, setTopic] = useState('')
  const [ideaIndex, setIdeaIndex] = useState<number | null>(null)
  const choices = ideas[genre ?? 'open']
  const idea = ideaIndex === null ? null : choices[ideaIndex]

  return (
    <StickerCard as="section" tone="mint" className="space-y-4">
      <h2 className="flex items-center gap-2 text-xl font-black text-emerald-950">
        <LearningIcon name="learn" size={28} />自由创作
      </h2>
      <div className="grid gap-3 sm:grid-cols-[10rem_1fr]">
        <div className="grid gap-1">
          <span className="text-sm font-bold">文体</span>
          <FormSelect
            size="3" ariaLabel="选择创作文体" options={options} value={genre ?? ''}
            onValueChange={value => setGenre(value ? value as Genre : null)}
          />
        </div>
        <label className="grid min-w-0 gap-1">
          <span className="text-sm font-bold">我的题目（选填）</span>
          <TextField.Root
            size="3" value={topic} maxLength={120} placeholder="给自己出个题，也可以写完再想"
            onChange={event => setTopic(event.target.value)}
          />
        </label>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Button size="3" color="green" onClick={() => onWrite(studioTask(genre, topic))}>
          从空白页开始
        </Button>
        <Button
          size="3" color="violet" variant="soft" aria-expanded={!!idea}
          onClick={() => setIdeaIndex(idea ? null : grade <= 2 ? 0 : 1)}
        >{idea ? '收起灵感' : '找点灵感'}</Button>
      </div>
      {idea && (
        <StickerCard tone="paper" radius="md" elevation="flat" className="space-y-3">
          <div aria-live="polite">
            <h3 className="font-bold text-violet-950">{idea.title}</h3>
            <p className="mt-1 text-lg leading-7" lang="en">{idea.prompt}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button size="3" color="violet" onClick={() => onWrite(studioTask(genre, topic, idea))}>用这个灵感写</Button>
            <Button size="3" color="gray" variant="soft" onClick={() => setIdeaIndex(ideaIndex === 0 ? 1 : 0)}>
              换一个
            </Button>
          </div>
        </StickerCard>
      )}
    </StickerCard>
  )
}
