'use client'

import { useCallback, useEffect, useState } from 'react'
import { AppDialog, StickerCard } from '@rosie/ui'
import { Button } from '@rosie/ui/themes'
import { pictureRequest, reviewWork } from './pictureClient'
import { storyNumber, writingStories, type PictureWork } from './picture-writing'
import { StoryImage } from './PictureWriting'
import { Feedback, SavedPhoto } from './WorkMedia'
import { sendToParent, StudentReviews } from './ParentReviews'

type Page = { works: PictureWork[]; more: boolean }

type Props = { owner: string; onUpdated?: () => void }

function Works({ owner, onUpdated }: Props) {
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
    <div className="flex flex-wrap items-center gap-2">
      <StudentReviews owner={owner} source="picture" onUpdated={onUpdated} />
      <span className="text-sm">查看提交给家长的原稿和评语</span>
    </div>
    {!works.length && !more && <p>还没有另存的作品。</p>}
    {works.map(work => {
      const story = writingStories.find(s => s.slug === work.story)
      const open = expanded === work.id
      return <StickerCard key={work.id} size="sm" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="font-bold">{story && storyNumber(story)}　{story?.title ?? work.story}</h4>
            <p className="text-sm text-text-secondary">{new Date(work.createdAt).toLocaleString('zh-CN')}
              {work.hasPhoto && ' · 照片'}{work.feedback && ' · AI 已批改'}{work.sentToParent && ' · 已交家长'}</p>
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
                setWorks(rows => rows.map(row => row.id === work.id ? { ...row, ...updated } : row))
              })}>AI 批改</Button>
            </div>}
          {work.sentToParent ? <StudentReviews owner={owner} source="picture" questionKey={work.story} onUpdated={onUpdated} />
            : story && <Button variant="soft" color="teal" disabled={!!busy} onClick={() => run('正在提交原稿…', async () => {
              await sendToParent(owner, work.id, {
                source: 'picture', question_key: work.story, answer: work.answer,
                work_id: work.hasPhoto ? work.id : undefined, evidence: {},
              })
              setWorks(rows => rows.map(row => row.id === work.id ? { ...row, sentToParent: true } : row))
              onUpdated?.()
            })}>提交家长批改</Button>}
          {work.sentToParent && work.hasPhoto ? <p className="text-sm">家长批改记录已保留这份原稿。</p> : removeId === work.id ? <div className="flex flex-wrap items-center gap-2">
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

export function PictureWorks({ owner, onUpdated }: Props) {
  return <AppDialog title="我的写话作品" presentation="bottom-drawer" size="preview"
    trigger={<Button color="teal" variant="soft">我的作品</Button>}>
    <Works key={owner} owner={owner} onUpdated={onUpdated} />
  </AppDialog>
}
