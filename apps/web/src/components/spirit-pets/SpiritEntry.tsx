'use client'

import dynamic from 'next/dynamic'
import { useEffect, useRef, useState, type MouseEvent, type RefObject } from 'react'
import { subscribeSpiritFeeding, useAuth } from '@rosie/core'
import { SpiritSprite } from '@rosie/spirit-pets/SpiritSprite'
import { AppDialog, StickerCard } from '@rosie/ui'
import { Button, Spinner } from '@rosie/ui/themes'
import { useSpiritPets } from '@/hooks/useSpiritPets'
import { invitations, partners, profileFor, type PracticeGift, type SpiritSubject } from './personal'
import { SpiritEntryView } from './SpiritEntryView'

const ShopPanel = dynamic(() => import('./SpiritShop').then(m => m.ShopPanel))
const DailySummary = dynamic(() => import('./PixiuPanel').then(m => m.DailySummary))
const SpiritFeedDrawer = dynamic(() => import('./SpiritFeedDrawer').then(m => m.SpiritFeedDrawer))

export function SpiritEntry({ subject, fox, paused }: { subject?: SpiritSubject; fox?: boolean; paused?: boolean }) {
  const { user } = useAuth()
  return user ? <EntryCard key={user.id} subject={subject} fox={fox} paused={paused} /> : null
}

function EntryCard({ subject, fox, paused }: { subject?: SpiritSubject; fox?: boolean; paused?: boolean }) {
  const model = useSpiritPets()
  const { state, loading, error, refresh } = model
  const id = fox ? 'jiuweihu' : subject ? partners[subject] : state?.companion ?? 'baize'
  const { pet, profile, nick, progress, stage } = profileFor(state, id)
  const [open, setOpen] = useState(false)
  const [shopping, setShopping] = useState(false)
  const button = useRef<HTMLButtonElement>(null)
  const canAdopt = state?.unlocked.includes(id)
  function showPet(event: MouseEvent<HTMLButtonElement>) {
    button.current = event.currentTarget
    setOpen(true)
  }

  if (!state && !open) {
    return (
      <StickerCard size="sm" tone="mint" className="flex items-center justify-between gap-2">
        {loading ? <span role="status" className="flex items-center gap-2"><Spinner />灵宠正在赶来…</span> : (
          <>
            <p className="text-text-secondary text-sm">{error || '暂时无法读取灵宠。'}</p>
            <Button size="2" variant="soft" onClick={() => void refresh()}>重试</Button>
          </>
        )}
      </StickerCard>
    )
  }

  return (
    <SpiritEntryView
      nick={nick}
      petName={pet.name}
      status={profile ? `Lv.${progress.stage}` : canAdopt ? '可领养' : '待唤醒'}
      description={canAdopt ? '给我一个家，一起去学习吧！' : invitations[id]}
      sprite={<SpiritSprite id={id} outfit={profile?.outfit} stage={stage} size={72} paused={paused || open || shopping || state?.preferences.reduce || state?.preferences.mode === 'off'} />}
      progress={profile ? {
        value: progress.xp,
        label: `${nick}的经验`,
        text: progress.full ? '已满级 · 八阶守护神' :
          `${progress.xp}/100 EXP · 再得 ${progress.remaining} 点解锁「${pet.stages[progress.stage].name}」`,
      } : undefined}
      tomatoes={id === 'jiuweihu' ? state?.tomatoes ?? 0 : undefined}
      primaryLabel={id === 'pixiu' ? '去巩固' : profile ? progress.full ? '看看它' : '培养升级' : canAdopt ? '领养' : '认识它'}
      primaryHref={id === 'pixiu' ? '/spirit-pets/review' : undefined}
      primaryHasDialog={id !== 'pixiu'}
      onPrimaryClick={id === 'pixiu' ? undefined : showPet}
      onSpriteClick={showPet}
      spriteHasDialog
      secondaryHref={subject || fox ? `/spirit-pets?pet=${id}` : '/spirit-pets'}
      shop={!subject && !fox && state && profile ?
        <ShopPanel key={id} model={model} id={id} layout="quick" onSheet={setShopping} /> : undefined}
      daily={!subject && !fox && state ? <DailySummary state={state} /> : undefined}
      overlays={<>
        {open && id === 'pixiu' && <PixiuDrawer model={model} button={button} close={() => setOpen(false)} />}
        {open && id !== 'pixiu' && <SpiritFeedDrawer id={id} model={model} returnFocusRef={button} onClose={() => setOpen(false)} />}
      </>}
    />
  )
}

const PixiuPanel = dynamic(() => import('./PixiuPanel').then(m => m.PixiuPanel))
function PixiuDrawer({ model, button, close }: {
  model: ReturnType<typeof useSpiritPets>; button: RefObject<HTMLElement | null>; close: () => void
}) {
  return <AppDialog presentation="bottom-drawer" title="貔貅伙伴" open returnFocusRef={button}
    onOpenChange={v => { if (!v) close() }}>
    {model.state && <PixiuPanel state={model.state} />}
  </AppDialog>
}

// 仅监听练习结果页上的主动投喂操作，抽屉打开后才读取当前账号的数据。
export function SpiritFeedingHost() {
  const { user } = useAuth()
  return user ? <FeedListener key={user.id} /> : null
}

function FeedListener() {
  const [gift, setGift] = useState<PracticeGift | null>(null)
  const trigger = useRef<HTMLElement | null>(null)
  useEffect(() => {
    const unsubscribe = subscribeSpiritFeeding(detail => {
      if (detail.pet !== 'baize' && partners[detail.subject] !== detail.pet) return
      if (!Number.isSafeInteger(detail.amount) || detail.amount <= 0) return
      trigger.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
      setGift(detail)
    })
    return () => { unsubscribe() }
  }, [])
  return gift && <PracticeDrawer gift={gift} returnFocusRef={trigger} onClose={() => setGift(null)} />
}

function PracticeDrawer({ gift, returnFocusRef, onClose }: {
  gift: PracticeGift
  returnFocusRef: RefObject<HTMLElement | null>
  onClose: () => void
}) {
  const model = useSpiritPets()
  return <SpiritFeedDrawer model={model} id={gift.pet} gift={gift} returnFocusRef={returnFocusRef} onClose={onClose} />
}
