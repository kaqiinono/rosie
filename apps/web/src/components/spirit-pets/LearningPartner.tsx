'use client'

import Link from 'next/link'
import type { PracticePulse } from '@rosie/core'
import { SpiritCompanion, SpiritSprite, resources, xpFor } from '@rosie/spirit-pets'
import type { CompanionProps } from '@rosie/ui'
import { Badge, Button, Progress } from '@rosie/ui/themes'
import { useSpiritPets, useSpiritSnapshot } from '@/hooks/useSpiritPets'
import { PendingEvolution } from './Celebrations'
import { partners, profileFor, subjectElement, type SpiritSubject } from './personal'

export function FocusCompanion() {
  const state = useSpiritSnapshot()
  if (!state || state.preferences.mode === 'off') return null
  const id = state.pets.jiuweihu ? 'jiuweihu' : state.companion
  if (!id) return null
  const { profile,stage,nick } = profileFor(state,id)
  return <SpiritCompanion id={id} stage={stage} nick={nick} outfit={profile?.outfit}
    subject="calc" prefs={state.preferences} pulse={{ signal:'focus_completed',serial:1,streak:0 }} />
}

const complete: PracticePulse = { signal:'practice_completed', serial:1, streak:0 }

export function LearningPartner({ subject,pulse,silent,compact,amount,teachingTarget }: CompanionProps) {
  const state = useSpiritSnapshot()
  if (!state) return null
  if (amount !== undefined) return <RewardPartner amount={amount} subject={subject} />
  const prefs = state.preferences
  const partner = partners[subject]
  const id = !prefs.follow && state.pets[partner] ? partner : state.companion
  if (!id || prefs.mode === 'off') return null
  const { nick,stage,profile } = profileFor(state,id)
  if (!profile) return null
  const companion = pulse && <SpiritCompanion id={id} nick={nick} stage={stage} outfit={profile.outfit}
    prefs={prefs} subject={subject} pulse={pulse} silent={silent} compact={compact} />
  if (!teachingTarget) return companion ?? null
  return <div className="flex flex-wrap items-center justify-center gap-2">
    {companion}
    <Button size="2" variant="soft" asChild>
      <Link href={'/spirit-pets/teach?pet='+id+'&subject='+subject+'&target='+encodeURIComponent(teachingTarget)}>
        教{nick}{subject === 'math' ? '这道题' : '认这个字'}
      </Link>
    </Button>
  </div>
}

function RewardPartner({ subject, amount }: { subject: SpiritSubject; amount: number }) {
  const model = useSpiritPets()
  const { state, wallet, loading, error } = model
  if (!state) return null
  return <>
    <PendingEvolution model={model} pixiuOnly />
    {state.preferences.mode !== 'off' &&
      <RewardPreview subject={subject} amount={amount} state={state} wallet={wallet} available={!loading && !error} />}
  </>
}

function RewardPreview({ subject,amount,state,wallet,available }: {
  subject: SpiritSubject
  amount: number
  state: NonNullable<ReturnType<typeof useSpiritSnapshot>>
  wallet: ReturnType<typeof useSpiritPets>['wallet']
  available: boolean
}) {
  const id = partners[subject]
  const { profile,nick,progress,stage } = profileFor(state,id)
  const prefs = state.preferences
  const key = subjectElement[subject]
  const balance = wallet[key]
  const gain = xpFor(key, Math.min(amount,balance))
  const tip = !profile ? state.unlocked.includes(id) ? '可以领养啦' : '完成对应练习后可领养' :
    progress.full ? '已满级 · 奖励可留在背包' :
    !available ? '正在同步背包' :
    gain >= progress.remaining ? '本轮可以升级！' :
    xpFor(key,balance) >= progress.remaining ? '加上背包可以升级' :
    key === 'star' && !gain && balance >= resources.star.step ? '可与背包里的星星一起投喂' :
    key === 'star' && !gain ? '再攒 ' + (resources.star.step - balance % resources.star.step) + ' 颗星星可换 1 EXP' :
    '投喂本轮后还差 ' + (progress.remaining-gain) + ' EXP'
  if (!amount) {
    const companion = !prefs.follow && profile ? id : state.companion
    if (!companion) return null
    const friend = profileFor(state,companion)
    return <SpiritCompanion id={companion} nick={friend.nick} stage={friend.stage} outfit={friend.profile?.outfit}
      subject={subject} prefs={prefs} pulse={complete} />
  }
  return <div className="mb-2 flex items-center gap-3 text-left">
    {profile ?
      <SpiritCompanion id={id} nick={nick} stage={stage} outfit={profile.outfit} subject={subject}
        prefs={{ ...prefs,speech:false }} pulse={complete} /> :
      <SpiritSprite id={id} stage={stage} size={50} paused />}
    <div className="grid min-w-0 flex-1 gap-1">
      <span className="truncate font-bold text-amber-950">{nick} {profile && '· Lv.' + progress.stage + ' · ' + progress.xp + '/100'}</span>
      {profile && <Progress aria-label={nick+'的经验'} value={progress.xp} />}
      <div><Badge color="teal">{tip}</Badge></div>
    </div>
  </div>
}
