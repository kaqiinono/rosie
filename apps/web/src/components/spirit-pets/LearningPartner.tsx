'use client'

import Link from 'next/link'
import type { PracticePulse } from '@rosie/core'
import { SpiritCompanion, SpiritSprite, practiceXp, Talent } from '@rosie/spirit-pets'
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
  return <>
    {id === 'jiuweihu' && state.preferences.actions && <Talent id={id} outfit={profile?.outfit} reduce={state.preferences.reduce} />}
    <SpiritCompanion id={id} stage={stage} nick={nick} outfit={profile?.outfit}
      subject="calc" prefs={state.preferences} pulse={{ signal:'focus_completed',serial:1,streak:0 }} />
  </>
}

const complete: PracticePulse = { signal:'practice_completed', serial:1, streak:0 }

export function LearningPartner({ subject,pulse,silent,compact,sessionStars,amount,talent,teachingTarget }: CompanionProps) {
  const state = useSpiritSnapshot()
  if (!state) return null
  if (amount !== undefined) return <RewardPartner talent={talent} amount={amount} subject={subject} />
  const prefs = state.preferences
  const partner = partners[subject]
  const id = !prefs.follow && state.pets[partner] ? partner : state.companion
  if (!id || prefs.mode === 'off') return null
  const { nick,stage,profile } = profileFor(state,id)
  if (!profile) return null
  const companion = pulse && <SpiritCompanion id={id} nick={nick} stage={stage} outfit={profile.outfit}
    prefs={prefs} subject={subject} pulse={pulse} silent={silent} compact={compact} sessionStars={sessionStars} />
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

function RewardPartner({ subject, amount, talent }: { subject: SpiritSubject; amount: number; talent?: boolean }) {
  const model = useSpiritPets()
  const { state } = model
  if (!state) return null
  const id = partners[subject]
  const partner = profileFor(state,id)
  const { profile,nick,progress,stage,meter } = partner
  const prefs = state.preferences
  const { gain, share } = practiceXp(subjectElement[subject],amount)
  const white = profileFor(state,'baize')
  function experience(pet: ReturnType<typeof profileFor>, base: number) {
    if (pet.progress.full) return '已满级'
    if (subject !== 'calc') return `+${base} EXP`
    const today = pet.profile?.dailyGain
    return today == null ? '同步中' : `今日 +${today} EXP`
  }
  return <>
    <PendingEvolution model={model} pet={id} />
    {prefs.mode !== 'off' && <div className="mb-2 flex items-center gap-3 text-left">
      {profile ?
        <SpiritCompanion id={id} nick={nick} stage={stage} outfit={profile.outfit} subject={subject}
          prefs={{ ...prefs,speech:false }} pulse={complete} /> :
        <SpiritSprite id={id} stage={stage} size={50} paused />}
      <div className="grid min-w-0 flex-1 gap-1">
        <strong className="truncate text-amber-950">{nick} · Lv.{progress.stage} · {meter.text}</strong>
        <Progress aria-label={nick+'的成长'} value={meter.percent} />
        {amount > 0 && <div className="flex flex-wrap gap-1">
          <Badge color="teal">{nick} {experience(partner,gain)}</Badge>
          <Badge color="violet">{white.nick} {experience(white,share)}</Badge>
        </div>}
        {prefs.actions && talent && <Talent id={id} outfit={profile?.outfit} reduce={prefs.reduce} />}
      </div>
    </div>}
  </>
}
