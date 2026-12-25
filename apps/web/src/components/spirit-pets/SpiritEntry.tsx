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

const FoodInteraction = dynamic(() => import('@rosie/spirit-pets').then(m => m.FoodInteraction), {
  loading: () => <span role="status"><Spinner /> 正在准备互动…</span>,
})
const PixiuPanel = dynamic(() => import('./PixiuPanel').then(m => m.PixiuPanel))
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
  const home = !subject && !fox
  const [drawer, setDrawer] = useState<'pet' | 'touch' | null>(null)
  const pauseSprites = paused || !!drawer || state?.preferences.reduce || state?.preferences.mode === 'off'
  const button = useRef<HTMLButtonElement>(null)
  const canAdopt = state?.unlocked.includes(id)
  const show = (next: 'pet' | 'touch') => (event: MouseEvent<HTMLButtonElement>) => {
    button.current = event.currentTarget
    setDrawer(next)
  }

  if (!state && !drawer) {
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

  const petActions = home && profile ? <ShopPanel key={id} model={model} id={id} layout="quick" /> : null
  return (
    <SpiritEntryView
      nick={nick}
      petName={pet.name}
      status={profile ? `Lv.${progress.stage}` : canAdopt ? '可领养' : '待唤醒'}
      description={canAdopt ? '给我一个家，一起去学习吧！' : invitations[id]}
      sprite={<SpiritSprite id={id} outfit={profile?.outfit} stage={stage} size={home ? 112 : 72} paused={pauseSprites} />}
      progress={profile ? {
        value: progress.xp,
        label: `${nick}的经验`,
        text: progress.full ? '已满级 · 八阶守护神' :
          home ? `${progress.xp}/100 EXP · 下一阶「${pet.stages[progress.stage].name}」` :
          `${progress.xp}/100 EXP · 再得 ${progress.remaining} 点解锁「${pet.stages[progress.stage].name}」`,
      } : undefined}
      tomatoes={id === 'jiuweihu' ? state?.tomatoes ?? 0 : undefined}
      primaryLabel={id === 'pixiu' ? '去巩固' : profile ? progress.full ? '看看它' : '培养升级' : canAdopt ? '领养' : '认识它'}
      primaryHref={id === 'pixiu' ? '/spirit-pets/review' : undefined}
      primaryHasDialog={id !== 'pixiu'}
      onPrimaryClick={id === 'pixiu' ? undefined : show('pet')}
      touchable={home && !!profile}
      onSpriteClick={show(home && profile ? 'touch' : 'pet')}
      spriteHasDialog
      secondaryHref={subject || fox ? `/spirit-pets?pet=${id}` : '/spirit-pets'}
      daily={home && state ? <DailySummary state={state} home paused={pauseSprites} /> : undefined}
      overlays={<>
        {(drawer === 'touch' || (drawer === 'pet' && id === 'pixiu')) && (
          <AppDialog title={drawer === 'touch' ? `摸摸${nick}` : '貔貅伙伴'} open presentation="bottom-drawer"
            compactBottomDrawer centerBottomDrawerOnDesktop returnFocusRef={button}
            onOpenChange={v => { if (!v) setDrawer(null) }}>
            <div className="mx-auto grid w-full max-w-lg gap-3">
              {drawer === 'touch' && profile && (
                <FoodInteraction guests={[{ id, nick, stage, outfit: profile.outfit }]} food="touch" />
              )}
              {id === 'pixiu' && state && <>
                <PixiuPanel state={state} />
                {petActions}
              </>}
            </div>
          </AppDialog>
        )}
        {drawer === 'pet' && id !== 'pixiu' && (
          <SpiritFeedDrawer id={id} model={model} returnFocusRef={button}
            petActions={petActions} onClose={() => setDrawer(null)} />
        )}
      </>}
    />
  )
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
