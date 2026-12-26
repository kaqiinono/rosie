'use client'

import Link from 'next/link'
import { useState, type ReactNode, type RefObject } from 'react'
import { AppDialog } from '@rosie/ui'
import { Button } from '@rosie/ui/themes'
import { SpiritProgress, SpiritSprite, type PetId } from '@rosie/spirit-pets'
import { invitations, profileFor, type SpiritModel } from './personal'
import { ShopPanel } from './SpiritShop'

const practice = {
  baize: '/', qinglong: '/chinese', unicorn: '/english', suanni: '/calc', xuanwu: '/math',
  jiuweihu: '/tomato', pixiu: '/spirit-pets/review',
}

export function SpiritFeedDrawer({ model, id, petActions, onClose, returnFocusRef }: {
  model: SpiritModel
  id: PetId
  petActions?: ReactNode
  onClose: () => void
  returnFocusRef: RefObject<HTMLElement | null>
}) {
  const { pet, profile, nick, stage } = profileFor(model.state,id)
  const [problem,setProblem] = useState('')
  const ready = model.state?.unlocked.includes(id)
  return <AppDialog title={nick + '的成长'} open presentation="bottom-drawer"
    compactBottomDrawer centerBottomDrawerOnDesktop returnFocusRef={returnFocusRef}
    onOpenChange={open => { if (!open) onClose() }}>
    <div className="mx-auto grid w-full max-w-lg gap-3">
      <div className="flex justify-center">
        <SpiritSprite id={id} outfit={profile?.outfit} stage={stage} size={132}
          paused={model.state?.preferences.reduce || (profile?.satiety ?? 100) < 40} />
      </div>
      <SpiritProgress pet={pet} total={profile?.xp ?? null} points={profile?.points}
        lost={profile?.lost} recovery={profile?.recovery} invitation={ready ? pet.hello : invitations[id]} />
      {profile && <>
        <strong>饱腹 {profile.satiety}/100 · 灵力 {profile.energy}/100</strong>
        <p className="text-sm">每天消耗 20 点饱腹和 15 点灵力。喂食补饱腹，学习补灵力，每天最多恢复 30 点。</p>
        <p className="text-sm">{profile.dailyGain !== undefined && `今天已得 ${profile.dailyGain} EXP。`}{id === 'qinglong' ? '每天前 40 朵云每朵加 1 点经验，之后每朵加 0.5 点。'
          : id === 'baize' ? '青龙实际经验的 25% 直接分享，其他三科分享每天最多 15 点。'
          : '每天前 10 点经验全额获得，之后减半，最多 15 点。'}</p>
        <p className="text-sm">连续 7 天没有练习会暂退一级，连续练习两天恢复一级。经验一直保留。</p>
        <div className="flex flex-wrap gap-2 text-sm">
          {Object.entries(model.state?.pets ?? {}).map(([key,friend]) => friend &&
            <span key={key}>{profileFor(model.state,key as PetId).nick} {friend.satiety}%</span>)}
        </div>
        {petActions ?? <ShopPanel key={id} model={model} id={id} layout="quick" />}
      </>}
      {!profile && ready && <Button disabled={model.busy} onClick={() => {
        void model.mutate({kind:'adopt',pet:id}).catch(e => setProblem(e.message))
      }}>领养{nick}</Button>}
      {problem && <p role="alert">{problem}</p>}
      <Button asChild variant="soft"><Link href={practice[id]}>去学习赚奖励</Link></Button>
    </div>
  </AppDialog>
}
