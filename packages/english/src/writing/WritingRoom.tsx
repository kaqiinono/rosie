'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { LoadingOverlay, PageShell, StickerCard } from '@rosie/ui'
import { Button } from '@rosie/ui/themes'
import { startContent } from './tasks'
import { projectProgress, projectSlot } from './course/catalog'
import { startApproach } from './independence/approach'
import { matchesTask, type Grade, type WorkSummary, type WritingTask, type WritingWork } from './types'
import { listWorks, loadWork } from './works'
import WritingEditor from './WritingEditor'
import WritingHome, { type ClassroomSection, type Panel } from './WritingHome'

interface Props {
  owner: string
  entry?: WritingTask
  initialLibrary: boolean
  initialGrade?: Grade
  onLeaveEntry: (library: boolean) => void
}

function newWork(task: WritingTask, works: WorkSummary[]): WritingWork {
  const id = task.course ? projectSlot(task.course) : crypto.randomUUID()
  return { id, revision: 0, finished: false, content: startApproach(startContent(task), works) }
}

function pendingDraft(works: WorkSummary[], task: WritingTask) {
  // Free writing and diaries always offer a fresh page. The library still opens each past draft.
  if (task.mode === 'free' || task.mode === 'diary') return
  return works.find(work => !work.finished && matchesTask(work, task))
}

export default function WritingRoom({ owner, entry, initialGrade, initialLibrary, onLeaveEntry }: Props) {
  const [initialTask] = useState(entry)
  const [works, setWorks] = useState<WorkSummary[]>([])
  const [open, setOpen] = useState<WritingWork>()
  const [panel, setPanel] = useState<Panel>(initialLibrary && !entry ? 'library' : 'today')
  const [section, setSection] = useState<ClassroomSection>('daily')
  const [grade, setGrade] = useState<Grade | undefined>(initialGrade)
  const [reportGrade, setReportGrade] = useState<Grade>()
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)
  const [reload, setReload] = useState(0)
  const opening = useRef(false)
  const readWork = useCallback((id: string) => loadWork(owner, id), [owner])

  useEffect(() => {
    let active = true
    async function read() {
      const shelf = await listWorks(owner)
      if (!active) return
      setWorks(shelf)
      if (initialTask) {
        const draft = pendingDraft(shelf, initialTask)
        const work = draft ? await readWork(draft.id) : newWork(initialTask, shelf)
        if (active) setOpen(work)
      }
    }
    void read().catch(() => { if (active) setError(true) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [owner, initialTask, readWork, reload])

  // Other tabs may have completed a lesson. Only refresh the shelf on return
  // to Today, never an open manuscript, book selection or plan form.
  useEffect(() => {
    if (panel !== 'today' || initialTask || open || loading || error) return
    let request = 0
    async function syncShelf() {
      const current = ++request
      try {
        const shelf = await listWorks(owner)
        if (current === request) setWorks(shelf)
      } catch {
        if (current === request) setError(true)
      }
    }
    window.addEventListener('focus', syncShelf)
    return () => {
      request++
      window.removeEventListener('focus', syncShelf)
    }
  }, [owner, panel, initialTask, open, loading, error])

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
      setOpen(await readWork(id))
      window.scrollTo(0, 0)
    } catch {
      setError(true)
    } finally {
      opening.current = false
      setLoading(false)
    }
  }

  function onWrite(task: WritingTask, shelf = works) {
    if (task.course) {
      const existing = projectProgress(task.course, shelf).work
      if (existing) return void onOpen(existing.id)
    } else {
      const draft = pendingDraft(shelf, task)
      if (draft && draft.id !== open?.id) return void onOpen(draft.id)
    }
    setOpen(newWork(task, shelf))
    window.scrollTo(0, 0)
  }

  // A just-published manuscript can lead directly into a new assignment
  // without visiting the shelf. Include its saved choices in the recommendation.
  async function writeAgain(task: WritingTask) {
    if (open?.finished) return onWrite(task)
    if (opening.current) return
    opening.current = true
    setLoading(true)
    try {
      const shelf = await listWorks(owner)
      setWorks(shelf)
      opening.current = false
      setLoading(false)
      onWrite(task, shelf)
    } catch {
      opening.current = false
      setOpen(undefined)
      setLoading(false)
      setError(true)
    }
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
        onWrite={writeAgain}
      />
    )
  }
  return (
    <WritingHome
      owner={owner}
      works={works}
      panel={panel}
      onPanel={setPanel}
      section={section}
      onSection={setSection}
      grade={grade}
      onGrade={setGrade}
      reportGrade={reportGrade}
      onReportGrade={setReportGrade}
      onRead={readWork}
      onOpen={onOpen}
      onWrite={onWrite}
    />
  )
}
