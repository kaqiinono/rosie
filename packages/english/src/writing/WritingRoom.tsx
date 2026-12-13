'use client'

import { useEffect, useRef, useState } from 'react'
import { LoadingOverlay, PageShell, StickerCard } from '@rosie/ui'
import { Button } from '@rosie/ui/themes'
import { startContent } from './tasks'
import { currentGrade, projectSlot } from './course/catalog'
import type { Grade, WorkSummary, WritingTask, WritingWork } from './types'
import { listWorks, loadWork } from './works'
import WritingEditor from './WritingEditor'
import WritingHome, { type Panel } from './WritingHome'

interface Props {
  owner: string
  entry?: WritingTask
  initialLibrary: boolean
  onLeaveEntry: (library: boolean) => void
}

function newWork(task: WritingTask): WritingWork {
  const id = task.course ? projectSlot(task.course) : crypto.randomUUID()
  return { id, revision: 0, finished: false, content: startContent(task) }
}

function pendingDraft(works: WorkSummary[], task: WritingTask) {
  // Free writing and diaries always offer a fresh page. The library still opens each past draft.
  if (task.mode === 'free' || task.mode === 'diary') return
  return works.find(work => !work.finished && work.task_key === task.id)
}

export default function WritingRoom({ owner, entry, initialLibrary, onLeaveEntry }: Props) {
  const [initialTask] = useState(entry)
  const [works, setWorks] = useState<WorkSummary[]>([])
  const [open, setOpen] = useState<WritingWork>()
  const [panel, setPanel] = useState<Panel>(initialLibrary && !entry ? 'library' : 'today')
  const [grade, setGrade] = useState<Grade>()
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)
  const [reload, setReload] = useState(0)
  const opening = useRef(false)

  useEffect(() => {
    let active = true
    async function read() {
      const shelf = await listWorks(owner)
      if (!active) return
      setWorks(shelf)
      if (initialTask) {
        const draft = pendingDraft(shelf, initialTask)
        const work = draft ? await loadWork(owner, draft.id) : newWork(initialTask)
        if (active) setOpen(work)
      }
    }
    void read().catch(() => { if (active) setError(true) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [owner, initialTask, reload])

  function goHome(next = panel) {
    if (initialTask) return onLeaveEntry(next === 'library')
    setPanel(next)
    setLoading(true)
    setError(false)
    setOpen(undefined)
    setReload(value => value + 1)
    window.scrollTo(0, 0)
  }

  async function onOpen(id: string) {
    if (opening.current) return
    opening.current = true
    setLoading(true)
    try {
      setOpen(await loadWork(owner, id))
      window.scrollTo(0, 0)
    } catch {
      setError(true)
    } finally {
      opening.current = false
      setLoading(false)
    }
  }

  function onWrite(task: WritingTask) {
    if (task.course) {
      setGrade(task.course.grade)
      const existing = works.find(work => work.task_key === task.id)
      if (existing) return void onOpen(existing.id)
    }
    const draft = pendingDraft(works, task)
    if (draft && draft.id !== open?.id) return void onOpen(draft.id)
    setOpen(newWork(task))
    window.scrollTo(0, 0)
  }

  if (loading) return <LoadingOverlay visible placement="content" />
  if (error) {
    return (
      <PageShell title="作文" backHref={initialTask ? '/english/writing' : '/english'}>
        <StickerCard tone="warning" className="flex flex-wrap items-center justify-between gap-3">
          <p role="alert">作文本暂时打不开。请检查网络后重试。</p>
          <Button onClick={() => { setError(false); setLoading(true); setReload(n => n + 1) }}>重新加载</Button>
        </StickerCard>
      </PageShell>
    )
  }
  if (open) {
    return (
      <WritingEditor
        key={open.id}
        owner={owner}
        initial={open}
        works={works}
        onExit={() => goHome()}
        onLibrary={() => goHome('library')}
        onWrite={onWrite}
      />
    )
  }
  return (
    <WritingHome
      works={works}
      panel={panel}
      onPanel={setPanel}
      grade={grade ?? currentGrade(works)}
      onGrade={setGrade}
      onOpen={onOpen}
      onWrite={onWrite}
    />
  )
}
