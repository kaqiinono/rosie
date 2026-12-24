'use client'

import Image from 'next/image'
import { useCallback, useEffect, useRef, useState } from 'react'
import { AppDialog, ImageZoomTarget, StickerCard } from '@rosie/ui'
import { Button } from '@rosie/ui/themes'
import { loadPhoto, pictureRequest, reviewWork } from './pictureClient'
import { storyNumber, writingStories, type PictureFeedback, type PictureWork } from './picture-writing'
import { StoryImage } from './PictureWriting'

export function WritingPhoto({ src }: { src: string }) {
  const [open, setOpen] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)
  return <>
    <ImageZoomTarget label="放大作答照片" onOpen={event => { trigger.current = event.currentTarget; setOpen(true) }}>
      <Image src={src} width={800} height={600} unoptimized alt="我的手写作答"
        className="mx-auto h-auto max-h-64 w-full rounded-xl object-contain" />
    </ImageZoomTarget>
    <AppDialog title="我的手写作答" returnFocusRef={trigger} size="preview" presentation="bottom-drawer" open={open} onOpenChange={setOpen}>
      <Image src={src} width={1600} height={1200} unoptimized alt="作答照片大图" className="h-auto w-full" />
    </AppDialog>
  </>
}

export function Feedback({ value }: { value: PictureFeedback }) {
  return <StickerCard tone="mint" elevation="flat" className="space-y-3 leading-7">
    <h4 className="text-lg font-black">AI 批改</h4>
    <p>{value.suggestion}</p>
    <ol className="space-y-1">
      {value.panels.map((note, index) => <li key={index}><strong>第 {index + 1} 幅</strong>　{note}</li>)}
    </ol>
    <p><strong>开头六要素</strong>　{value.opening}</p>
    <p><strong>字词、标点和句子</strong>　{value.language}</p>
    <h5 className="font-bold">试试这样写</h5>
    <p className="indent-[2em]">{value.polished}</p>
    <p className="text-sm text-text-secondary">AI 也可能看错，读一读再决定怎么改。</p>
  </StickerCard>
}

function SavedPhoto({ owner, id }: { owner: string; id: string }) {
  const [src, setSrc] = useState('')
  const [failed, setFailed] = useState(false)
  const [retry, setRetry] = useState(0)
  useEffect(() => {
    let current = true
    let objectUrl = ''
    void loadPhoto(owner, id).then(url => {
      if (!current) return URL.revokeObjectURL(url)
      objectUrl = url
      setSrc(url)
    }).catch(() => { if (current) setFailed(true) })
    return () => { current = false; if (objectUrl) URL.revokeObjectURL(objectUrl) }
  }, [owner, id, retry])
  return src ? <WritingPhoto src={src} /> : failed
    ? <Button variant="soft" onClick={() => { setFailed(false); setRetry(retry + 1) }}>重新读取照片</Button>
    : <p role="status">正在读取照片…</p>
}

type Page = { works: PictureWork[]; more: boolean }

function Works({ owner }: { owner: string }) {
  const [works, setWorks] = useState<PictureWork[]>([])
  const [more, setMore] = useState(true)
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [expanded, setExpanded] = useState('')
  const [removeId, setRemoveId] = useState('')
  const run = useCallback(async (label: string, task: () => Promise<void>) => {
    setBusy(label)
    setError('')
    try { await task() }
    catch (e) { setError(e instanceof Error ? e.message : '请稍后重试。') }
    finally { setBusy('') }
  }, [])
  const next = useCallback((offset: number) => {
    return run('正在读取作品…', async () => {
      const page = await pictureRequest<Page>(owner, undefined, '?offset=' + offset)
      setWorks(current => offset ? [...current, ...page.works] : page.works)
      setMore(page.more)
    })
  }, [owner, run])
  useEffect(() => { void next(0) }, [next]) // 每次打开抽屉重新加载
  return <div className="mx-auto max-w-2xl space-y-4 pb-4">
    {!works.length && !more && <p>还没有作品。练习时保存一篇，就能在这里回看。</p>}
    {works.map(work => {
      const story = writingStories.find(s => s.slug === work.story)
      const open = expanded === work.id
      return <StickerCard key={work.id} size="sm" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="font-bold">{story && storyNumber(story)}　{story?.title ?? work.story}</h4>
            <p className="text-sm text-text-secondary">{new Date(work.createdAt).toLocaleString('zh-CN')}
              {work.hasPhoto && ' · 照片'}{work.feedback && ' · 已批改'}</p>
          </div>
          <Button variant="soft" disabled={!!busy} aria-expanded={open} onClick={() => {
            setExpanded(open ? '' : work.id); setRemoveId(''); setError('')
          }}>{open ? '收起' : '回看'}</Button>
        </div>
        {open && <>
          {story && <StoryImage story={story} />}
          {work.hasPhoto && <SavedPhoto owner={owner} id={work.id} />}
          {work.answer && <p className="text-lg leading-9 whitespace-pre-wrap">{work.answer}</p>}
          {work.feedback ? <Feedback value={work.feedback} /> : !!work.answer.trim() && !work.answer.includes('□') &&
            <div className="space-y-2">
              <p className="text-sm text-text-secondary">点击后将原题图和文字发给智谱，使用 1 次 AI 额度。</p>
              <Button color="teal" disabled={!!busy} onClick={() => run('正在批改…', async () => {
                const updated = await reviewWork(owner, work.id)
                setWorks(rows => rows.map(row => row.id === work.id ? updated : row))
              })}>AI 批改</Button>
            </div>}
          {removeId === work.id ? <div className="flex flex-wrap items-center gap-2">
            <p>删除这篇作品、照片和批改？练习进度会保留。</p>
            <Button variant="soft" disabled={!!busy} onClick={() => setRemoveId('')}>取消</Button>
            <Button color="red" disabled={!!busy} onClick={() => run('正在删除…', async () => {
              await pictureRequest(owner, { action: 'delete', id: work.id })
              setWorks(rows => rows.filter(row => row.id !== work.id))
              setRemoveId(''); setExpanded('')
            })}>确认删除</Button>
          </div> : <Button disabled={!!busy} variant="ghost" color="red" onClick={() => setRemoveId(work.id)}>删除作品</Button>}
        </>}
      </StickerCard>
    })}
    {busy && <p role="status">{busy}</p>}
    {error && <p role="alert" className="text-red-800">{error}</p>}
    {more && !busy && <Button variant="soft" onClick={() => next(works.length)}>{works.length ? '更多作品' : '重新读取'}</Button>}
  </div>
}

export function PictureWorks({ owner }: { owner: string }) {
  return <AppDialog title="我的写话作品" presentation="bottom-drawer" size="preview"
    trigger={<Button color="teal" variant="soft">我的作品</Button>}>
    <Works key={owner} owner={owner} />
  </AppDialog>
}
