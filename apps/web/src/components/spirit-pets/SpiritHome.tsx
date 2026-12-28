'use client'

import dynamic from 'next/dynamic'
import { useRef, useState } from 'react'
import { useAuth } from '@rosie/core'
import { AppDialog, BookOpen, List, PageShell, Pencil, StickerCard } from '@rosie/ui'
import { Badge, Button, IconButton, Spinner, TextField } from '@rosie/ui/themes'
import {
  SpiritAvatar, SpiritGallery, SpiritMotion, SpiritSprite, SpiritProgress, SpiritResources, SpiritStory,
  type Experience, type PetId, type Stage,
} from '@rosie/spirit-pets'
import { useSpiritPets, type SpiritAction, type SpiritState } from '@/hooks/useSpiritPets'
import Link from 'next/link'
import { ShopPanel } from './SpiritShop'
import { PixiuPanel } from './PixiuPanel'
import { dateLabel, energyRule, invitations, profileFor, recoveryRule, type SpiritModel } from './personal'
import { SpiritFeedDrawer } from './SpiritFeedDrawer'
import { SpiritHistory } from './SpiritHistory'
import { PendingEvolution } from './Celebrations'
import { PartnerGrid } from './PartnerGrid'

const Closet = dynamic(() => import('./Wardrobe').then(m => m.Closet))
const Album = dynamic(() => import('./Album').then(m => m.Album))
const sections = { partners: '我的伙伴', gallery: '成长图鉴', album: '成长相册', shop: '灵宠小铺' }
type Section = keyof typeof sections
type Drawer = 'dress' | 'story' | 'feed' | 'rename' | 'history'

export function SpiritHome({ initialPet, album }: { initialPet?: PetId; album?: PetId }) {
  const { user } = useAuth()
  const model = useSpiritPets()
  if (!user || !model.state) {
    return (
      <PageShell title="我的灵宠" tone="mint">
        <StickerCard className="flex flex-wrap items-center justify-center gap-3">
          {model.loading || !user ? <span className="flex items-center gap-2" role="status"><Spinner />正在取回灵宠…</span> : (
            <>
              <span role="alert">{model.error || '暂时无法读取灵宠。'}</span>
              <Button onClick={() => void model.refresh()}>重新读取</Button>
            </>
          )}
        </StickerCard>
      </PageShell>
    )
  }
  return (
    <HomeGallery
      key={`${user.id}/${initialPet ?? ''}/${album ?? ''}`} album={album} state={model.state} model={model}
      deepLink={!!initialPet}
      initialPet={initialPet ?? model.state.companion ?? 'baize'}
    />
  )
}

function HomeGallery({ state, model, initialPet, deepLink, album }: {
  album?: PetId
  deepLink: boolean
  state: SpiritState
  model: SpiritModel
  initialPet: PetId
}) {
  const [id, setId] = useState(initialPet)
  const [section, setSection] = useState<Section>(album ? 'album' : deepLink ? 'gallery' : 'partners')
  const [filter, setFilter] = useState<PetId | undefined>(album)
  const [detail, setDetail] = useState(false)
  const cardTrigger = useRef<HTMLButtonElement>(null)
  const dressButton = useRef<HTMLButtonElement>(null)
  const [preview, setPreview] = useState<Stage>()
  const [shopOpen, setShopOpen] = useState(false)
  const [drawer, setDrawer] = useState<Drawer | null>(null)
  const [sequence, setSequence] = useState(false)
  const [name, setName] = useState('')
  const nameLength = [...name.trim()].length
  const [notice, setNotice] = useState('')
  const [problem, setProblem] = useState('')
  const storyButton = useRef<HTMLButtonElement>(null)
  const feedButton = useRef<HTMLButtonElement>(null)
  const renameButton = useRef<HTMLButtonElement>(null)
  const historyButton = useRef<HTMLButtonElement>(null)
  const { wallet, error, busy, refresh, mutate } = model
  const { pet, profile, nick, progress, stage, countdown } = profileFor(state, id)
  const shown = preview && preview <= (profile?.peak ?? progress.stage) ? preview : stage
  const canAdopt = state.unlocked.includes(id)
  const companion = state.companion === id
  const experience: Experience = {
    baize: state.pets.baize?.xp ?? null, qinglong: state.pets.qinglong?.xp ?? null,
    xuanwu: state.pets.xuanwu?.xp ?? null, unicorn: state.pets.unicorn?.xp ?? null,
    suanni: state.pets.suanni?.xp ?? null, jiuweihu: state.pets.jiuweihu?.xp ?? null, pixiu: state.pets.pixiu?.xp ?? null,
  }
  const nicknames = Object.fromEntries(Object.entries(state.pets)
    .flatMap(([key, value]) => value?.nick ? [[key, value.nick]] : []))

  function closeDrawer() {
    setDrawer(null)
    setProblem('')
  }

  async function update(action: SpiritAction, success: string) {
    if (busy) return
    setProblem('')
    setNotice('')
    try {
      await mutate(action)
      setSequence(false)
      setPreview(undefined)
      setDrawer(null)
      setNotice(success)
    } catch (cause) {
      setProblem(cause instanceof Error ? cause.message : '暂时无法保存，请重试。')
    }
  }

  function switchTo(next: Section, animal?: PetId) {
    if (busy) return
    setDetail(false)
    setShopOpen(false)
    setDrawer(null)
    setSection(next)
    setFilter(animal)
    setPreview(undefined)
    setSequence(false)
    setProblem('')
    setNotice('')
  }
  const panel = (
    <StickerCard as="article" className="grid min-w-0 gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="wrap-anywhere text-2xl font-bold">{nick}</h2>
            {profile && (
              <IconButton
                ref={renameButton} variant="soft" color="gray" aria-label="更改昵称"
                disabled={busy} onClick={() => {
                  setProblem('')
                  setName(profile.nick ?? '')
                  setDrawer('rename')
                }}
              ><Pencil size={16} /></IconButton>
            )}
            <Badge color="teal">{pet.role}</Badge>
            {state.guardian === id && <Badge color="violet">生命树守护</Badge>}
            {companion && <Badge color="amber">随行中</Badge>}
          </div>
          <p className="text-text-secondary mt-1 text-sm">{pet.name} · {pet.pinyin}</p>
        </div>
        <Button ref={storyButton} variant="soft" onClick={() => setDrawer('story')}>
          <BookOpen size={16} />读故事
        </Button>
      </div>

      {profile && <div className="grid gap-1 text-sm">
        <strong>饱腹 {profile.satiety}/100 · 灵力 {profile.energy}/100 · 累计 {profile.points} EXP</strong>
        {countdown && <strong className="text-amber-900">{countdown}</strong>}
        <p className="text-text-secondary">{energyRule}{recoveryRule}{id === 'pixiu' && '没有待掌握的错题时暂停退化。'}</p>
      </div>}
      <SpiritProgress
        pet={pet} total={experience[id]} points={profile?.points} lost={profile?.lost} recovery={profile?.recovery} notice={notice}
        invitation={canAdopt ? pet.hello : invitations[id]}
      />
      {id === 'pixiu' ? <PixiuPanel state={state} /> :
        <SpiritResources id={id} wallet={{ ...wallet, tomato: state.tomatoes }} bells={profile?.bells} />}
      {id === 'jiuweihu' && <Button asChild variant="soft" color="tomato">
        <Link href="/tomato">去专注，收获番茄</Link>
      </Button>}
      {id === 'baize' && profile?.bells.length === 4 && (
        <StickerCard tone="mint" variant="soft" size="sm" className="flex items-center gap-3">
          <SpiritAvatar id="baize" stage={progress.stage} size={68} />
          <div className="min-w-0">
            <Badge color="amber">四枚星铃 · 纪念卡</Badge>
            <p className="mt-1 text-sm font-bold wrap-anywhere">
              我和{nick}一起集齐了星星、月亮、太阳和云朵！
            </p>
          </div>
        </StickerCard>
      )}
      {profile ? (
        <>
          <p className="text-text-secondary text-sm">
            {dateLabel(profile.adoptedAt)}领养 · 随行形态{profile.stage ? ` Lv.${stage}` : '随等级变化'}
          </p>
          <div className="flex flex-wrap gap-2">
            {!companion && (
              <Button disabled={busy} color="teal" variant="soft" onClick={() =>
                void update({ kind: 'companion', pet: id }, `${nick}会陪你一起学习！`)
              }>设为随行</Button>
            )}
            {!sequence && shown <= progress.stage && (shown !== stage || (profile.stage && shown === progress.stage)) && (
              <Button disabled={busy} variant="soft" onClick={() =>
                void update({ kind: 'shape', pet: id, stage: shown === progress.stage ? null : shown },
                  shown === progress.stage ? '外观会随着等级变化。' : `已使用 Lv.${shown} 的形态。`)
              }>{shown === progress.stage ? '跟随等级' : `使用 Lv.${shown} 形态`}</Button>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="soft" color="violet" ref={dressButton} disabled={busy} onClick={() => setDrawer('dress')}>灵宝阁</Button>
            <Button asChild variant="soft" color="blue"><Link href={'/spirit-pets/teach?pet=' + id}>教它做题</Link></Button>
            <Button variant="soft" color="pink" onClick={() => switchTo('album', id)}>它的相册</Button>
            {progress.full && <Button variant="soft" color="green" disabled={busy}
              onClick={() => void update({ kind: 'guardian', pet: id, active: state.guardian !== id },
                state.guardian === id ? '已收回守护伙伴。' : nick + '开始守护生命树啦！')}>
              {state.guardian === id ? '取消守护' : state.guardian ? '替换' + profileFor(state,state.guardian).nick + '守护生命树' : '守护生命树'}
            </Button>}
          </div>
          {!progress.full && <p className="text-text-secondary text-xs">升到 Lv.8 可守护生命树，随行伙伴可单独设置。</p>}
          {id !== 'pixiu' && <Button
            ref={feedButton} size="4" disabled={busy || !!error}
            onClick={event => {
              setNotice('')
              setProblem('')
              setSequence(false)
              if (progress.full) historyButton.current = event.currentTarget
              setDrawer(progress.full ? 'history' : 'feed')
            }}
          ><span className="truncate">{progress.full ? '回顾成长记录' : `成长与喂养 · ${nick}`}</span></Button>}
        </>
      ) : canAdopt ? (
        <Button size="4" disabled={busy} loading={busy} onClick={() =>
          void update({ kind: 'adopt', pet: id }, `领养成功！${nick}从 Lv.1 开始陪你学习。`)
        }>免费领养{nick}</Button>
      ) : id !== 'pixiu' && (
        <Button variant="soft" onClick={() => void refresh()}>刷新领养资格</Button>
      )}
      {problem && drawer !== 'rename' && <p role="alert" className="text-sm text-red-800">{problem}</p>}
    </StickerCard>
  )
  const full = Object.values(state.pets).filter(p => p?.xp === 700).length
  const guardian = state.guardian ? profileFor(state,state.guardian).nick : '暂无'
  return (
    <PageShell
      title="我的灵宠" tone="mint" width="wide"
      subtitle={`已领养 ${Object.keys(state.pets).length}/7 · 满级 ${full}/7 · 生命树守护 ${guardian}`}
      actions={
        <AppDialog
          presentation="bottom-drawer" centerBottomDrawerOnDesktop size="form"
          title="成长记录" description="最近 50 次成长 · 北京时间"
          returnFocusRef={historyButton}
          trigger={<Button variant="soft" onClick={event => { historyButton.current = event.currentTarget }}>
            <List size={16} />成长记录
          </Button>}
          open={drawer === 'history'} onOpenChange={open => setDrawer(open ? 'history' : null)}
        >
          <SpiritHistory state={state} />
        </AppDialog>
      }
    >
      {error && (
        <StickerCard tone="warning" size="sm" className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <span role="alert">{error}</span>
          <Button onClick={() => void refresh()}>重新读取</Button>
        </StickerCard>
      )}
      {section === 'partners' && !detail && !drawer && <PendingEvolution model={model} />}
      <nav className="mb-4 flex flex-wrap gap-2" aria-label="灵宠活动">
        {(Object.keys(sections) as Section[]).map(k =>
          <Button key={k} size="3" color="teal" disabled={busy} variant={section === k ? 'solid' : 'soft'}
            aria-pressed={section === k} onClick={() => switchTo(k)}>{sections[k]}</Button>)}
        <Button size="3" asChild variant="soft"><Link href="/spirit-pets/teach">小老师 · {state.taught} 次</Link></Button>
      </nav>
      {section === 'partners' && <>
        {state.holiday && <Badge color="teal" mb="3">假期保护中 · 暂停消耗饱腹与灵力</Badge>}
        <PartnerGrid state={state} paused={detail || !!drawer} select={(key,button) => {
          cardTrigger.current = button
          setId(key)
          setNotice('')
          setProblem('')
          setDetail(true)
        }} />
        {detail && <AppDialog title={pet.name + ' · ' + nick} presentation="bottom-drawer" centerBottomDrawerOnDesktop
          open returnFocusRef={cardTrigger} closeDisabled={busy || shopOpen}
          onOpenChange={v => { if (!v && !drawer && !busy && !shopOpen) setDetail(false) }}>
          <div className="mx-auto grid w-full max-w-xl gap-3">
            <StickerCard size="none" className="overflow-hidden">
              <SpiritMotion key={id + stage} pet={pet} stage={stage} suspended={!!drawer || shopOpen} />
            </StickerCard>
            <div className="flex flex-wrap items-center justify-center gap-3">
              <SpiritSprite id={id} stage={stage} outfit={profile?.outfit} paused={!!drawer || shopOpen} size={94} />
              <Button variant="soft" onClick={() => switchTo('gallery')}>查看八阶图鉴</Button>
            </div>
            {panel}
            {profile && <ShopPanel key={id} layout="quick" model={model} id={id} onSheet={setShopOpen} />}
            {profile && <Button variant="soft" onClick={() => switchTo('shop')}>换 ROSIE 币</Button>}
          </div>
        </AppDialog>}
      </>}
      {section === 'album' && <Album model={model} initial={filter} />}
      {section === 'shop' && <>
        <div className="mb-2 flex justify-end"><Button variant="soft" asChild><Link href="/setting/spirit-pets">家长设置</Link></Button></div>
        <ShopPanel layout="shop" model={model} id={id} />
      </>}
      {section === 'gallery' && <>
        <ShopPanel model={model} id={id} onSheet={setShopOpen} />
        <SpiritGallery
          pet={pet} peak={profile?.peak} experience={experience} nicknames={nicknames} stage={shown}
          suspended={drawer !== null || shopOpen} sequence={sequence} setSequence={setSequence}
          onPet={next => {
            if (busy) return
            setId(next)
            setPreview(undefined)
            setNotice('')
            setProblem('')
          }}
          onStage={setPreview}
        >
          <div className="grid gap-3">
            {profile && <div className="flex justify-center"><SpiritSprite id={id} stage={shown} size={116} outfit={profile.outfit} paused={!!drawer || shopOpen} /></div>}
            {panel}
          </div>
        </SpiritGallery>
      </>}
      {drawer === 'dress' && <AppDialog presentation="bottom-drawer" size="preview" centerBottomDrawerOnDesktop
        title={nick + '的灵宝阁'} open returnFocusRef={dressButton} onOpenChange={v => { if (!v) closeDrawer() }}>
        <Closet model={model} initial={id} />
      </AppDialog>}

      <SpiritStory key={id} pet={pet} open={drawer === 'story'} returnFocusRef={storyButton}
        onOpenChange={open => setDrawer(open ? 'story' : null)} />
      {profile && drawer === 'feed' && (
        <SpiritFeedDrawer
          model={model} id={id} returnFocusRef={feedButton} onClose={closeDrawer}
        />
      )}
      {profile && (
        <AppDialog
          title={`给${pet.name}取个名字`} presentation="bottom-drawer" compactBottomDrawer
          centerBottomDrawerOnDesktop returnFocusRef={renameButton} closeDisabled={busy}
          open={drawer === 'rename'} onOpenChange={open => { if (!open) closeDrawer() }}
          icon={<SpiritAvatar id={id} stage={stage} size={36} />}
        >
          <form className="grid gap-3" onSubmit={event => {
            event.preventDefault()
            if (!busy && nameLength <= 12) {
              void update({ kind: 'rename', pet: id, nick: name.trim() }, '昵称已保存。')
            }
          }}>
            <TextField.Root
              size="3" aria-label="灵宠昵称" value={name} placeholder={pet.nick}
              aria-invalid={nameLength > 12}
              onChange={event => setName(event.target.value)} disabled={busy}
            />
            <p className="text-text-secondary text-sm">
              {nameLength > 12 ? `请再减少 ${nameLength - 12} 个字。` : `${nameLength}/12 字 · 留空恢复为「${pet.nick}」。`}
            </p>
            {problem && <p role="alert" className="text-sm text-red-800">{problem}</p>}
            <Button size="3" type="submit" loading={busy} disabled={busy || nameLength > 12}>保存昵称</Button>
          </form>
        </AppDialog>
      )}
    </PageShell>
  )
}
