'use client'

import { useEffect, useState } from 'react'
import { businessDate } from '@rosie/core/calendar'
import { AppDialog, FormSelect, StickerCard } from '@rosie/ui'
import { Badge, Button, TextArea, TextField } from '@rosie/ui/themes'
import type { Grade, WorkSummary, WritingTask } from '../types'
import { kinds, materials, removeMaterial, saveMaterial, type Material, type MaterialKind } from './notes'
import { materialTask } from './transfer'

interface Studio {
  grade: Grade
  works: WorkSummary[]
  onWrite: (task: WritingTask) => void
  onOpen: (id: string) => void
}

const options = Object.entries(kinds).map(([value, label]) => ({ value, label }))

function AddNote({ owner, onSaved }: { owner: string; onSaved: () => void }) {
  const [kind, setKind] = useState<MaterialKind>('observation')
  const [excerpt, setExcerpt] = useState('')
  const [source, setSource] = useState('')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState('')
  async function save() {
    if (busy || !excerpt.trim()) return
    setBusy(true)
    try {
      setStatus(await saveMaterial(owner, { kind, excerpt: excerpt.trim(), source: source.trim(), note: note.trim() }))
      setExcerpt('')
      setSource('')
      setNote('')
      onSaved()
    } catch {
      setStatus('还没存好，内容已保留，请重试。')
    } finally {
      setBusy(false)
    }
  }
  return (
    <details>
      <summary className="cursor-pointer py-2 font-bold text-emerald-900">记一条新素材</summary>
      <div className="space-y-2 py-2">
        <FormSelect ariaLabel="素材种类" value={kind} options={options} disabled={busy}
          onValueChange={value => setKind(value as MaterialKind)} />
        <TextArea aria-label="素材内容" rows={3} value={excerpt} maxLength={500} disabled={busy}
          placeholder="今天听见的声音、喜欢的一个词或一句话…" onChange={event => { setStatus(''); setExcerpt(event.target.value) }} />
        <TextField.Root aria-label="素材出处" value={source} maxLength={240} disabled={busy}
          placeholder="来自哪里？（选填）" onChange={event => setSource(event.target.value)} />
        <TextField.Root aria-label="素材想法" value={note} maxLength={240} disabled={busy}
          placeholder="我也想试试这种写法…（选填）" onChange={event => setNote(event.target.value)} />
        <Button color="green" loading={busy} disabled={busy || !excerpt.trim()} onClick={save}>存入素材本</Button>
        {status && <p role="status" className="text-sm">{status}</p>}
      </div>
    </details>
  )
}

function Shelf({ owner, studio }: { owner: string; studio?: Studio }) {
  const [items, setItems] = useState<Material[]>()
  const [reload, setReload] = useState(0)
  const [error, setError] = useState('')
  const [filter, setFilter] = useState('')
  const [search, setSearch] = useState('')
  const [limit, setLimit] = useState(10)
  const [removing, setRemoving] = useState<string>()
  const [busy, setBusy] = useState(false)
  function refresh() {
    setError('')
    setReload(value => value + 1)
  }
  useEffect(() => {
    let active = true
    materials(owner).then(data => { if (active) setItems(data) })
      .catch(() => { if (active) setError('暂时读不到素材。') })
    return () => { active = false }
  }, [owner, reload])

  async function remove(id: string) {
    setBusy(true)
    try {
      await removeMaterial(owner, id)
      setItems(current => current?.filter(item => item.id !== id))
      setRemoving(undefined)
      refresh()
    } catch {
      setError('没有移除成功，请重试。')
    } finally {
      setBusy(false)
    }
  }

  const matches = items?.filter(item => (!filter || item.kind === filter) &&
    [item.excerpt, item.source, item.note].some(value => value.toLowerCase().includes(search.trim().toLowerCase())))
  return (
    <div className="space-y-3">
      <p className="text-text-secondary text-sm">
        {studio ? '在英文故事或厚海课文里选词，点「摘句」就能把原句带到这里。用素材练写时，出处和摘录会留在那篇稿子里。' :
          '读一读，合上素材本，再用自己的话写。这里的内容不会自动填入正文。'}
      </p>
      {studio && <AddNote owner={owner} onSaved={() => { setFilter(''); setSearch(''); refresh() }} />}
      {error && <div role="alert">{error} <Button variant="soft" onClick={refresh}>重新读取</Button></div>}
      {!items && !error && <p role="status">正在翻开素材本…</p>}
      {items && (items.length === 0 ? <p>还没有素材，可以从「创作」里记下第一条。</p> : (
        <div className="flex flex-wrap gap-2">
          <FormSelect ariaLabel="筛选素材" options={[{ value: '', label: '全部素材' }, ...options]}
            value={filter} onValueChange={value => { setFilter(value); setLimit(10) }} />
          <TextField.Root className="min-w-0 flex-1 basis-36" aria-label="查找素材" placeholder="找内容、想法或出处"
            value={search} onChange={event => { setSearch(event.target.value); setLimit(10) }} />
        </div>
      ))}
      {items?.length && !matches?.length ? <p>没有找到，换个词试试。</p> : null}
      {matches?.slice(0, limit).map(item => {
        const task = studio && materialTask(item, studio.grade)
        const draft = studio?.works.find(work => !work.finished && work.task_key === task?.id)
        return (
          <StickerCard key={item.id} tone="paper" variant="soft" size="sm" className="space-y-2 wrap-anywhere">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <Badge color="violet">{kinds[item.kind]}</Badge>{businessDate(item.created_at)} {item.source}
            </div>
            <p className="leading-7 whitespace-pre-wrap">{item.excerpt}</p>
            {item.note && <p className="text-text-secondary text-sm">记一记 · {item.note}</p>}
            {studio && task && <div className="flex flex-wrap items-center gap-2">
              <Button color="green" variant="soft" onClick={() => draft ? studio.onOpen(draft.id) : studio.onWrite(task)}>
                {draft ? '接着写' : task.title}
              </Button>
              {removing === item.id ? (
                <>
                  <span className="text-sm">只从素材本移除，保留已有稿件中的摘录。</span>
                  <Button color="red" variant="soft" disabled={busy} onClick={() => remove(item.id)}>确认移除</Button>
                  <Button color="gray" variant="soft" disabled={busy} onClick={() => setRemoving(undefined)}>取消</Button>
                </>
              ) : <Button color="gray" variant="ghost" disabled={busy} onClick={() => setRemoving(item.id)}>移除</Button>}
            </div>}
          </StickerCard>
        )
      })}
      {matches && matches.length > limit && <Button variant="soft" onClick={() => setLimit(limit + 10)}>再看十条</Button>}
    </div>
  )
}

export function MaterialShelf({ owner, ...studio }: Studio & { owner: string }) {
  return (
    <StickerCard as="section" className="space-y-2">
      <h2 className="text-xl font-black">我的素材本</h2>
      <Shelf key={owner} owner={owner} studio={studio} />
    </StickerCard>
  )
}

export function MaterialButton({ owner, disabled, onView }: {
  owner: string; disabled: boolean; onView: () => void
}) {
  const [open, setOpen] = useState(false)
  return (
    <AppDialog title="我的素材本" open={open} size="form" mobileFullscreen
      onOpenChange={value => { if (value) onView(); setOpen(value) }}
      trigger={<Button color="violet" variant="soft" disabled={disabled}>翻翻素材本</Button>}>
      {open && <Shelf key={owner} owner={owner} />}
    </AppDialog>
  )
}
