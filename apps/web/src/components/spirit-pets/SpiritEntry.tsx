'use client'

import dynamic from 'next/dynamic'
import { useRef, useState, type ComponentProps, type MouseEvent } from 'react'
import { useAuth } from '@rosie/core'
import { SpiritSprite } from '@rosie/spirit-pets/SpiritSprite'
import { AppDialog, StickerCard } from '@rosie/ui'
import { Button, Spinner } from '@rosie/ui/themes'
import { useSpiritPets } from '@/hooks/useSpiritPets'
import { invitations, partners, profileFor, type SpiritSubject } from './personal'
import { SpiritEntryView } from './SpiritEntryView'

const PendingEvolution = dynamic(() => import('./Celebrations').then(m => m.PendingEvolution))
type PetTouchProps = ComponentProps<typeof import('@rosie/spirit-pets').PetTouch>
const PetTouch = dynamic<PetTouchProps>(() => import('@rosie/spirit-pets').then(m => m.PetTouch), {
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
  const { pet, profile, nick, progress, stage, meter, countdown } = profileFor(state, id)
  const home = !subject && !fox
  const [drawer, setDrawer] = useState<'pet' | 'touch' | null>(null)
  const pauseSprites = (profile?.satiety ?? 100) < 40 || paused || !!drawer || state?.preferences.reduce || state?.preferences.mode === 'off'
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

  const hungry = state ? Object.values(state.pets).filter(p => p && p.satiety < 60).length : 0
  const petActions = home && profile ? <ShopPanel key={id} model={model} id={id} layout="quick" /> : null
  return (
    <SpiritEntryView
      nick={nick}
      petName={pet.name}
      status={profile ? `Lv.${progress.stage}` : canAdopt ? '可领养' : '待唤醒'}
      description={canAdopt ? '给我一个家，一起去学习吧！' : invitations[id]}
      sprite={<SpiritSprite id={id} outfit={profile?.outfit} stage={stage} size={home ? 112 : 72} paused={pauseSprites} />}
      progress={profile ? {
        value: meter.percent,
        label: `${nick}的经验`,
        text: [meter.text, '饱腹 ' + profile.satiety, '灵力 ' + profile.energy, countdown].filter(Boolean).join(' · '),
      } : undefined}
      tomatoes={id === 'jiuweihu' ? state?.tomatoes ?? 0 : undefined}
      primaryLabel={home && profile && hungry ? hungry + ' 只想吃饭' : id === 'pixiu' ? '去巩固' : profile ? progress.full ? '看看它' : '成长与喂养' : canAdopt ? '领养' : '认识它'}
      primaryHref={id === 'pixiu' && !hungry ? '/spirit-pets/review' : undefined}
      primaryHasDialog={id !== 'pixiu' || !!hungry}
      onPrimaryClick={id === 'pixiu' && !hungry ? undefined : show('pet')}
      touchable={home && !!profile}
      onSpriteClick={show(home && profile ? 'touch' : 'pet')}
      spriteHasDialog
      secondaryHref={subject || fox ? `/spirit-pets?pet=${id}` : '/spirit-pets'}
      daily={home && state ? <DailySummary state={state} home paused={pauseSprites} /> : undefined}
      overlays={<>
        {fox && !paused && !drawer && <PendingEvolution model={model} pet="jiuweihu" />}
        {(drawer === 'touch' || (drawer === 'pet' && id === 'pixiu')) && (
          <AppDialog title={drawer === 'touch' ? `摸摸${nick}` : '貔貅伙伴'} open presentation="bottom-drawer"
            compactBottomDrawer centerBottomDrawerOnDesktop returnFocusRef={button}
            onOpenChange={v => { if (!v) setDrawer(null) }}>
            <div className="mx-auto grid w-full max-w-lg gap-3">
              {drawer === 'touch' && profile && (
                <PetTouch id={id} nick={nick} stage={stage} outfit={profile.outfit} reduce={state?.preferences.reduce} />
              )}
              {drawer === 'pet' && id === 'pixiu' && state && <>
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

