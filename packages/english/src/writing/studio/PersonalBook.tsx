'use client'

import { useState } from 'react'
import { businessDate } from '@rosie/core/calendar'
import { AppDialog, ArrowIcon, LearningIcon, StickerCard, X } from '@rosie/ui'
import { Badge, Button, Checkbox, IconButton, TextField } from '@rosie/ui/themes'
import { genres, workLabel, type WorkSummary, type WritingWork } from '../types'
import BookReader from './BookReader'
import { useBook } from './useBook'

interface Props {
  owner: string
  works: WorkSummary[]
  onRead: (id: string) => Promise<WritingWork>
}

function WorkPicker({ works, ids, onChange }: Pick<Props, 'works'> & {
  ids: string[]
  onChange: (ids: string[]) => void
}) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const search = query.trim().toLowerCase()
  const matches = works.filter(work => work.title.toLowerCase().includes(search))
  return (
    <AppDialog
      title="从作品集中挑选" size="form" mobileFullscreen open={open}
      onOpenChange={next => { setOpen(next); setQuery('') }}
      trigger={<Button size="3" variant={ids.length ? 'soft' : 'solid'} color="green">挑选作品</Button>}
      footer={
        <div className="flex items-center justify-between gap-2">
          <span role="status">已选 {ids.length} 篇</span>
          <Button size="3" color="green" onClick={() => setOpen(false)}>回到目录</Button>
        </div>
      }
    >
      <TextField.Root
        size="3" aria-label="搜索已收录的作品" placeholder="按标题查找" value={query}
        onChange={event => setQuery(event.target.value)}
      />
      <div className="mt-3 space-y-2">
        {matches.length === 0 && <p role="status">没有找到这个标题，换个词试试。</p>}
        {matches.map(work => {
          const position = ids.indexOf(work.id)
          return (
            <StickerCard key={work.id} variant="soft" tone={position < 0 ? 'paper' : 'mint'} size="none" radius="md">
              <label className="flex cursor-pointer items-center gap-3 p-3">
                <Checkbox
                  color="green" size="3" checked={position >= 0}
                  onCheckedChange={value => onChange(value === true
                    ? [...ids, work.id]
                    : ids.filter(id => id !== work.id))}
                />
                <span className="min-w-0 flex-1">
                  <span className="block font-bold wrap-anywhere">{work.title}</span>
                  <span className="text-text-secondary text-sm">
                    {work.genre ? genres[work.genre] : workLabel(work.task_key, work.mode)} · {businessDate(work.updated_at)}
                  </span>
                </span>
                {position >= 0 && <Badge color="green" radius="full">第 {position + 1} 篇</Badge>}
              </label>
            </StickerCard>
          )
        })}
      </div>
    </AppDialog>
  )
}

export default function PersonalBook({ owner, works, onRead }: Props) {
  const { layout, dirty, status, save, update, saved, refresh } = useBook(owner)
  const { work_ids: selection, title, author } = layout
  const setSelection = (work_ids: string[]) => update({ work_ids })
  if (status === 'loading') return <p role="status">正在翻开作品册…</p>
  if (status === 'loadError' && !saved) return (
    <StickerCard tone="warning">暂时读不到作品册。 <Button variant="soft" onClick={refresh}>重试</Button></StickerCard>
  )
  const byId = new Map(works.map(work => [work.id, work]))
  const chapters = selection.flatMap(id => byId.get(id) ?? [])
  const ids = chapters.map(work => work.id)

  function move(from: number, to: number) {
    const next = ids.slice()
    next.splice(to, 0, ...next.splice(from, 1))
    setSelection(next)
  }

  return (
    <StickerCard as="section" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-xl font-black">
          <LearningIcon name="focus" size={28} />我的英文作品册
        </h2>
        {works.length > 0 && <WorkPicker works={works} ids={ids} onChange={setSelection} />}
      </div>
      {works.length === 0 ? (
        <p className="text-text-secondary">写好一篇，点「收进作品集」，就能来这里做一本书了。</p>
      ) : (
        <p className="text-text-secondary text-sm leading-6">
          可从已收录的 {works.length} 篇作品中多选。离开前点「保存作品册」，下次还能接着排。也可以打印或另存为 PDF。
        </p>
      )}
      {(dirty || !!saved?.revision || status === 'saving' || status === 'conflict' || status === 'loadError') && (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          {status === 'conflict' || status === 'loadError' ? (
            <>
              <p role="alert">{status === 'conflict' ? '另一处更新了目录。' : '暂时读不到最新目录。'}重新读取将替换这里的编排。</p>
              <Button color="orange" variant="soft" onClick={refresh}>放弃本次修改，重新读取</Button>
            </>
          ) : (
            <>
              <Button color="green" loading={status === 'saving'} disabled={!dirty || status === 'saving'} onClick={save}>
                保存作品册
              </Button>
              <span role="status">{status === 'error' ? '保存失败，编排还在，请重试。' :
                dirty ? '编排尚未保存' : '已保存到我的账号'}</span>
            </>
          )}
        </div>
      )}
      {chapters.length > 0 && (
        <>
          <StickerCard tone="sky" variant="soft" radius="md" className="grid gap-3 sm:grid-cols-[3fr_2fr]">
            <label className="grid min-w-0 gap-1">
              <span className="text-sm font-bold">封面书名</span>
              <TextField.Root
                size="3" value={title} placeholder="My English Book" maxLength={80}
                onChange={event => update({ title: event.target.value })}
              />
            </label>
            <label className="grid min-w-0 gap-1">
              <span className="text-sm font-bold">封面署名（选填）</span>
              <TextField.Root
                size="3" value={author} placeholder="我的笔名" maxLength={40}
                onChange={event => update({ author: event.target.value })}
              />
            </label>
          </StickerCard>
          <h3 className="text-lg font-bold">目录 · {chapters.length} 篇</h3>
          <ol className="space-y-2" aria-label="编排作品顺序">
            {chapters.map(({ id, title }, index) => (
              <StickerCard key={id} as="li" variant="soft" tone="paper" radius="md" size="sm"
                className="flex flex-wrap items-center gap-2">
                <div className="flex min-w-0 flex-1 basis-40 items-baseline gap-2">
                  <Badge size="2" radius="full" color="green">{index + 1}</Badge>
                  <span className="min-w-0 font-bold wrap-anywhere">{title}</span>
                </div>
                <div className="ml-auto flex items-center gap-2">
                  <IconButton
                    size="3" color="green" variant="soft" disabled={index === 0}
                    aria-label={'上移《' + title + '》'} title="上移" onClick={() => move(index, index - 1)}
                  ><ArrowIcon size={18} className="-rotate-90" /></IconButton>
                  <IconButton
                    size="3" color="green" variant="soft" disabled={index === chapters.length - 1}
                    aria-label={'下移《' + title + '》'} title="下移" onClick={() => move(index, index + 1)}
                  ><ArrowIcon size={18} className="rotate-90" /></IconButton>
                  <IconButton
                    size="3" color="gray" variant="soft" title="从目录移出" aria-label={'从目录移出《' + title + '》'}
                    onClick={() => setSelection(ids.filter(value => value !== id))}
                  ><X size={18} aria-hidden /></IconButton>
                </div>
              </StickerCard>
            ))}
          </ol>
          <BookReader key={ids.join('/')}
            title={title.trim() || 'My English Book'} author={author.trim()} chapters={chapters} onRead={onRead}
          />
        </>
      )}
    </StickerCard>
  )
}
