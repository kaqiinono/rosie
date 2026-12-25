'use client'

import Link from 'next/link'
import { useRef, useState, type ReactNode, type RefObject } from 'react'
import { useAuth } from '@rosie/core'
import { AppDialog, StickerCard } from '@rosie/ui'
import { Badge, Button, Spinner } from '@rosie/ui/themes'
import {
  emptyPortions, FeedPanel, maxXp, progressFor, resources,
  SpiritAvatar, SpiritProgress, SpiritSprite, type Portions, type EvolutionEvent,
} from '@rosie/spirit-pets'
import { claimEvolution, EvolutionReceipt } from './Celebrations'
import type { SpiritPetId } from '@/hooks/useSpiritPets'
import { dateLabel, invitations, profileFor, subjectElement, type PracticeGift, type SpiritModel } from './personal'

type DrawerProps = {
  model: SpiritModel
  id: SpiritPetId
  gift?: PracticeGift
  petActions?: ReactNode
  onClose: () => void
  returnFocusRef: RefObject<HTMLElement | null>
  onFed?: (notice: string) => void
}

export function SpiritFeedDrawer({ model, id, gift, petActions, onClose, returnFocusRef, onFed }: DrawerProps) {
  const { user } = useAuth()
  const [confirming,setConfirming] = useState(false)
  const { state, loading, busy, error, refresh, mutate } = model
  const { pet, profile, nick, stage, progress } = profileFor(state, id)
  const [problem, setProblem] = useState('')
  const [failedAt, setFailedAt] = useState<number | null>(null)
  const [receipt, setReceipt] = useState<{ message: string; xp: number; event?: EvolutionEvent } | null>(null)
  const submitting = useRef(false)
  const canAdopt = state?.unlocked.includes(id)

  async function submit(amounts?: Portions) {
    if (submitting.current || busy || !state) return
    submitting.current = true
    setProblem('')
    try {
      if (!profile) {
        await mutate({ kind: 'adopt', pet: id })
        return
      }
      if (!amounts) return
      const { star, moon, sun, cloud } = amounts
      const saved = await mutate(id === 'jiuweihu'
        ? { kind: 'tomato', pet: id, expectedXp: profile.xp, count: amounts.tomato }
        : {
        kind: 'feed', pet: id, expectedXp: profile.xp, amounts: { star, moon, sun, cloud },
      })
      const updated = saved.pets[id]
      if (!updated) throw new Error('没有读到投喂结果，请先刷新。')
      if (gift) gift.onConfirmed?.(amounts[subjectElement[gift.subject]])
      const after = progressFor(updated.xp)
      const evolved = after.stage > progress.stage
      const message = evolved
        ? `${nick}进化到了 Lv.${after.stage} · ${pet.stages[after.stage - 1].name}！`
        : `${nick}吃饱啦！`
      const result = `${message} +${updated.xp - profile.xp} EXP`
      const pending = saved.pending.find(e => e.pet === id && e.before === profile.xp && e.after === updated.xp)
      let event: EvolutionEvent | undefined
      if (pending && user) {
        setConfirming(true)
        event = await claimEvolution(user.id,pending.id).catch(() => null) ?? undefined
        setConfirming(false)
      } else if (!evolved) {
        event = { id:'gain', pet:id, before:profile.xp, after:updated.xp,
          reason:id === 'jiuweihu' ? 'tomato' : 'feed', ...amounts }
      }
      setReceipt({ message:result, xp:updated.xp, event })
    } catch (cause) {
      // 请求超时后，重新读取可能已经拿到了这次投喂的进度。不要用新的经验再次扣款。
      if (amounts && profile) setFailedAt(profile.xp)
      setProblem(cause instanceof Error ? cause.message : '暂时无法确认，请先刷新。')
    } finally {
      submitting.current = false
    }
  }

  const finish = () => receipt && onFed ? onFed(receipt.message) : onClose()
  return (
    <AppDialog
      title={receipt ? receipt.event && receipt.event.before/100 < Math.floor(receipt.xp/100) ? '伙伴进化啦' : '成长记录' : profile && !progress.full ? `培养升级 · ${nick}` : `认识${nick}`}
      presentation="bottom-drawer" compactBottomDrawer centerBottomDrawerOnDesktop
      icon={<SpiritAvatar id={id} stage={stage} size={36} />}
      returnFocusRef={returnFocusRef} open closeDisabled={busy || confirming}
      onOpenChange={open => { if (!open && !busy && !confirming) finish() }}
    >
      <div className="mx-auto grid w-full max-w-lg gap-3">
        {profile && !loading && !busy && !confirming && !receipt && !error && petActions}
        {confirming ? <span role="status"><Spinner /> 正在准备成长记录…</span> :
          receipt?.event ? <EvolutionReceipt model={model} event={receipt.event} close={finish} learning={!!gift} /> :
          receipt ? (
          <>
            <div className="text-center"><SpiritSprite id={id} stage={stage} outfit={profile?.outfit} /></div>
            <SpiritProgress pet={pet} total={receipt.xp} notice={receipt.message} />
            <Button size="3" onClick={finish}>完成</Button>
          </>
        ) : loading ? (
          <div className="flex items-center gap-2" role="status"><Spinner />正在取回灵宠和背包…</div>
        ) : !state || error ? (
          <StickerCard tone="warning" variant="soft" size="sm">
            <p role="alert">{error || '暂时无法读取灵宠。'}</p>
            <Button variant="soft" onClick={() => void refresh()}>重新读取</Button>
          </StickerCard>
        ) : !profile ? (
          <div className="grid justify-items-center gap-3 text-center">
            <SpiritSprite id={id} stage={1} />
            <p className="text-sm">{canAdopt ? pet.hello : invitations[id]}</p>
            {canAdopt ? (
              <Button size="3" loading={busy} disabled={busy} onClick={() => void submit()}>免费领养{nick}</Button>
            ) : (
              <Button variant="soft" onClick={() => void refresh()}>已完成练习，刷新看看</Button>
            )}
          </div>
        ) : failedAt !== null && profile.xp !== failedAt ? (
          <>
            <SpiritProgress pet={pet} total={profile.xp} />
            <p role="alert">灵宠经验有变化。请先在成长记录里看看这次投喂有没有成功。</p>
            <Button size="3" onClick={onClose}>知道了</Button>
          </>
        ) : progress.full ? (
          <SpiritProgress pet={pet} total={profile.xp} />
        ) : (
          <>
            <div className="text-text-secondary grid gap-1 text-sm">
              <p>{dateLabel(profile.adoptedAt)}领养 · {pet.stages[stage - 1].name}</p>
              <p>Lv.{progress.stage} · {progress.xp}/100　再得 {progress.remaining} 点解锁「{pet.stages[progress.stage].name}」</p>
            </div>
            <PersonalFeed
              key={id} model={model} id={id} total={profile.xp} gift={gift}
              onFeed={amounts => void submit(amounts)}
            />
          </>
        )}
        {problem && <p className="text-sm text-red-800" role="alert">{problem}</p>}
        {!onFed && !busy && !confirming && !receipt && (
          <Button asChild variant="soft" color="teal" size="3">
            <Link href={`/spirit-pets?pet=${id}`} prefetch={false} onClick={onClose}>去我的灵宠</Link>
          </Button>
        )}
      </div>
    </AppDialog>
  )
}

function PersonalFeed({ model, id, total, gift, onFeed }: {
  model: SpiritModel
  id: SpiritPetId
  total: number
  gift?: PracticeGift
  onFeed: (amounts: Portions) => void
}) {
  const [all, setAll] = useState(false)
  const { busy, wallet } = model
  const key = gift && subjectElement[gift.subject]
  const item = key && resources[key]
  const recent = { ...emptyPortions }
  const initial = { ...emptyPortions }
  if (gift && key && item) {
    recent[key] = Math.min(wallet[key], gift.amount)
    initial[key] = item.step * Math.min(
      Math.floor(recent[key] / item.step), Math.floor((maxXp - total) / item.xp),
    )
  }
  return (
    <>
      {gift && key && item && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Badge size="2" color="teal">本轮可用 {item.icon} {item.label} × {recent[key]}</Badge>
          <Button size="2" variant="soft" disabled={busy} onClick={() => setAll(!all)}>
            {all ? '只用本次奖励' : '使用背包余额'}
          </Button>
          {!all && !initial[key] && <p className="text-text-secondary text-sm">
            {maxXp - total < item.xp ? '还差不到一组就满级了，试试背包里的星星、月亮或云朵。' :
              wallet[key] < item.step ? '背包里的余额不够一组，先存着吧。' : '这次奖励不够一组，试试从背包里搭配吧。'}
          </p>}
        </div>
      )}
      <FeedPanel
        key={!all && key ? `recent-${key}-${initial[key]}` : 'wallet'} pet={profileFor(model.state, id).pet}
        total={total} wallet={{ ...wallet, tomato: model.state?.tomatoes ?? 0 }} allowance={gift && !all ? recent : undefined}
        initialAmounts={initial} onFeed={onFeed} busy={busy}
      />
    </>
  )
}
