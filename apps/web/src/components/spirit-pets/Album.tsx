'use client'

import { useEffect, useRef, useState } from 'react'
import { useAuth } from '@rosie/core'
import { AppDialog, InlineHandwritingPad, StickerCard } from '@rosie/ui'
import { Badge, Button, Spinner, TextArea, TextField } from '@rosie/ui/themes'
import { ids, evolutionSummary, progressFor, SpiritEvolution, SpiritSprite, type PetId } from '@rosie/spirit-pets'
import { subjectNames } from '@/lib/spirit-pets'
import { dateLabel, profileFor, type SpiritModel } from './personal'
import { spiritRequest } from './spiritRequest'
import { LessonPrompt } from './LessonPrompt'
import { caption, kinds, lift, savePhoto, type Memory, type Portrait } from './albumPhoto'

function Cast({ people, arc, small }: { people: Portrait[]; arc: boolean; small?: boolean }) {
  const size = people.length === 1 ? (small ? 110 : 220) : (small ? 48 : 105)
  return <div className="flex flex-wrap items-end justify-center gap-1 pt-5">
    {people.map((p,i) => <div key={p.id} data-portrait className="grid min-w-0 justify-items-center gap-1"
      style={{ transform: arc ? 'translateY(-' + Math.round(lift(i,people.length)*18) + 'px)' : undefined }}>
      <SpiritSprite id={p.id} stage={p.stage} outfit={p.outfit} size={size} paused alt={caption(p)} />
      {(!small || people.length === 1) && <span className="max-w-36 truncate text-xs">{caption(p)}</span>}
    </div>)}
  </div>
}

export function Album({ model, initial }: { model: SpiritModel; initial?: PetId }) {
  const { user } = useAuth()
  const adopted = ids.filter(id => model.state?.pets[id]).sort((a,b) =>
    Date.parse(model.state!.pets[a]!.adoptedAt) - Date.parse(model.state!.pets[b]!.adoptedAt))
  const [pet,setPet] = useState<PetId | undefined>(initial)
  const [kind,setKind] = useState('')
  const [stars,setStars] = useState(false)
  const [date,setDate] = useState('')
  const [version,refresh] = useState(0)
  const [photo,setPhoto] = useState<PetId | 'group'>('group')
  const [title,setTitle] = useState('')
  const [note,setNote] = useState('')
  const [arc,setArc] = useState(false)
  const [open,setOpen] = useState<'camera' | Memory>()
  const [replay,setReplay] = useState(false)
  const [busy,setBusy] = useState(false)
  const [message,setMessage] = useState('')
  const trigger = useRef<HTMLButtonElement>(null)
  const replayTrigger = useRef<HTMLButtonElement>(null)
  const frame = useRef<HTMLDivElement>(null)
  const owner = user?.id
  const shot = open === 'camera' ? null : open
  const people = adopted.filter(id => photo === 'group' || id === photo).map(id => {
    const { stage, profile, progress } = profileFor(model.state,id)
    return { id, nick:profile!.nick, stage, level:progress.stage, outfit:profile!.outfit }
  })
  const favoriteChanged = useRef(false)
  function close() {
    setReplay(false)
    setOpen(undefined)
    setMessage('')
    if (favoriteChanged.current) {
      favoriteChanged.current = false
      refresh(n => n+1)
    }
  }
  async function act(action: 'save' | 'favorite' | 'png') {
    if (busy || !owner) return
    setBusy(true)
    setMessage('')
    try {
      if (action === 'save' && people.length) {
        await model.mutate({ kind:'photo', pet:people[0].id, group:photo === 'group', title, note, pose:arc ? 'arc' : 'line' })
        setDate(''); setStars(false); setKind('photo'); setPet(undefined)
        refresh(n => n+1)
        close()
      } else if (action === 'favorite' && shot) {
        await spiritRequest(owner,'album',{ id:shot.id, favorite:!shot.favorite })
        favoriteChanged.current = true
        setOpen({ ...shot, favorite:!shot.favorite })
      } else if (shot && frame.current) {
        await savePhoto(shot,frame.current)
      }
    } catch { setMessage(action === 'png' ? '图片尚未加载完成，请稍后再试。' : '相册暂未同步，请再试一次。') }
    finally { setBusy(false) }
  }
  if (!owner) return null
  return <div className="grid gap-4">
    <StickerCard size="sm" className="grid gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <Button size="3" disabled={!adopted.length} onClick={e => {
          trigger.current = e.currentTarget
          setPhoto(pet ?? 'group'); setArc(false); setTitle(''); setNote(''); setOpen('camera')
        }}>拍张照片</Button>
        <Button variant={stars ? 'solid' : 'soft'} aria-pressed={stars} onClick={() => setStars(!stars)}>我的收藏</Button>
        <TextField.Root type="date" aria-label="照片日期" value={date} onChange={e => setDate(e.target.value)} />
        {date && <Button variant="ghost" onClick={() => setDate('')}>全部日期</Button>}
      </div>
      <div className="flex flex-wrap gap-2">
        <Button variant={!pet ? 'solid' : 'soft'} onClick={() => setPet(undefined)}>全部伙伴</Button>
        {adopted.map(id => <Button key={id} variant={pet === id ? 'solid' : 'soft'} onClick={() => setPet(id)}>
          {profileFor(model.state,id).nick}</Button>)}
      </div>
      <div className="flex flex-wrap gap-2">{Object.entries({ '':'全部记录', ...kinds }).map(([k,v]) =>
        <Button key={k} color="teal" variant={kind === k ? 'solid' : 'soft'} onClick={() => setKind(k)}>{v}</Button>)}</div>
    </StickerCard>
    <Pages key={[owner,pet,kind,stars,date,version].join('/')} owner={owner} query={{pet,kind,stars,date}}
      select={(item,button) => { trigger.current = button; setOpen(item) }} />
    {open && <AppDialog presentation="bottom-drawer" centerBottomDrawerOnDesktop returnFocusRef={trigger}
      title={shot?.title ?? '伙伴留影'} closeDisabled={busy} open onOpenChange={v => { if (!v && !busy) close() }}>
      <div className="mx-auto grid max-w-xl gap-4">
        {shot ? <>
          <div ref={frame}>
            <StickerCard tone="paper" className="text-center">
              <Badge>{dateLabel(shot.created_at)}</Badge>
              <Cast people={shot.cast_list} arc={shot.extra.pose === 'arc'} />
              {shot.note && <p className="mt-3 whitespace-pre-line wrap-anywhere">{shot.note}</p>}
            </StickerCard>
          </div>
          {shot.extra.evolution && <div className="grid gap-2">
            <p className="text-center">
              Lv.{progressFor(shot.extra.evolution.before).stage} → Lv.{progressFor(shot.extra.evolution.after).stage}
              {' · '}{evolutionSummary(shot.extra.evolution)}
            </p>
            <Button ref={replayTrigger} color="teal" onClick={() => setReplay(true)}>回放这次进化</Button>
            {replay && <AppDialog title="成长回放" presentation="bottom-drawer" size="form" compactBottomDrawer
              centerBottomDrawerOnDesktop returnFocusRef={replayTrigger} open onOpenChange={setReplay}>
              <SpiritEvolution event={shot.extra.evolution}
                nick={shot.cast_list[0]?.nick || profileFor(null,shot.extra.evolution.pet).nick}
                outfit={shot.cast_list[0]?.outfit} finish={() => setReplay(false)}
                finishText="收起回放" reduce={model.state?.preferences.reduce} />
            </AppDialog>}
          </div>}
          {shot.extra.plan && <div className="flex flex-wrap justify-center gap-2">
            {Object.entries(shot.extra.plan).map(([key,method]) => <Badge key={key} color="teal">
              {subjectNames[key as keyof typeof subjectNames]} · {method === 'practice' ? '练习完成' : '含手动打卡'}
            </Badge>)}
          </div>}
          {shot.extra.subject && <strong>{subjectNames[shot.extra.subject]}小老师</strong>}
          {shot.extra.work?.map((w,i) => <StickerCard key={i} className="grid gap-3">
            <LessonPrompt subject={shot.extra.subject!} prompt={w.prompt} label={w.label} />
            <p className="wrap-anywhere">我教的答案　{w.answer}</p>
            {w.note && <p className="whitespace-pre-line wrap-anywhere">{w.note}</p>}
            {w.lines?.length > 0 && <InlineHandwritingPad label="我的讲解图" fullWidth canvasSize={{ width:400,height:200 }}
              readOnly strokes={w.lines} onDrawingChange={() => {}} onChange={() => {}} />}
          </StickerCard>)}
          <div className="flex flex-wrap justify-center gap-2">
            <Button disabled={busy} variant="soft" onClick={() => void act('favorite')}>{shot.favorite ? '取消收藏' : '收藏'}</Button>
            <Button disabled={busy} onClick={() => void act('png')}>下载照片 PNG</Button>
          </div>
        </> : <>
          <StickerCard tone="paper"><Cast people={people} arc={arc} /></StickerCard>
          <div className="flex flex-wrap gap-2">
            <Button variant={photo === 'group' ? 'solid' : 'soft'} onClick={() => setPhoto('group')}>全体合照</Button>
            {adopted.map(id => <Button key={id} variant={photo === id ? 'solid' : 'soft'} onClick={() => setPhoto(id)}>
              {profileFor(model.state,id).nick}</Button>)}
          </div>
          {photo === 'group' && people.length > 1 && <div className="flex gap-2">
            <Button variant={arc ? 'soft' : 'solid'} onClick={() => setArc(false)}>排排坐</Button>
            <Button variant={arc ? 'solid' : 'soft'} onClick={() => setArc(true)}>月牙队</Button>
          </div>}
          <TextField.Root placeholder="给照片取个名字" aria-label="照片标题" value={title} maxLength={32}
            onChange={e => setTitle(e.target.value)} />
          <TextArea placeholder="今天有什么想记住的事？" aria-label="照片留言" value={note} maxLength={160}
            onChange={e => setNote(e.target.value)} />
          <Button size="3" disabled={busy || !people.length} loading={busy} onClick={() => void act('save')}>保存到成长相册</Button>
        </>}
        {message && <p role="alert">{message}</p>}
      </div>
    </AppDialog>}
  </div>
}

function Pages({ owner, query, select }: {
  owner: string; query: object; select: (row: Memory, trigger: HTMLButtonElement) => void
}) {
  const [filters] = useState(query)
  const [items,setItems] = useState<Memory[]>([])
  const [page,load] = useState<{ before?: string }>({})
  const [status,setStatus] = useState<'loading' | 'more' | 'end' | 'error'>('loading')
  useEffect(() => {
    const controller = new AbortController()
    void spiritRequest<Memory[]>(owner,'album',{ ...filters,...page },controller.signal).then(rows => {
      if (controller.signal.aborted) return
      setItems(prev => page.before ? prev.concat(rows) : rows)
      setStatus(rows.length === 24 ? 'more' : 'end')
    }).catch(() => { if (!controller.signal.aborted) setStatus('error') })
    return () => controller.abort()
  },[owner,filters,page])
  return <>
    <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4">
      {items.map(row => <StickerCard key={row.id} size="sm" className="grid content-between gap-2 text-center">
        <div><Badge color={row.favorite ? 'amber' : 'teal'}>{row.favorite && '★ '}{kinds[row.kind]}</Badge></div>
        <Cast people={row.cast_list} arc={row.extra.pose === 'arc'} small />
        <strong className="wrap-anywhere">{row.title}</strong>
        <time className="text-text-secondary text-xs">{dateLabel(row.created_at)}</time>
        <Button variant="soft" onClick={e => select(row,e.currentTarget)}>查看回忆</Button>
      </StickerCard>)}
    </div>
    {status === 'end' && !items.length && <p>这里还没有照片。领养、成长和第一次换装都会留下回忆。</p>}
    {status === 'loading' && <Spinner />}
    {(status === 'more' || status === 'error') && <Button variant="soft" onClick={() => {
      load({ before:items.at(-1)?.id }); setStatus('loading')
    }}>{status === 'more' ? '更早的照片' : '重新读取相册'}</Button>}
  </>
}
