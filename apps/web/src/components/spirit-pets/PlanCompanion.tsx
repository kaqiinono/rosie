'use client'

import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import { refreshSessionStore, useAuth } from '@rosie/core'
import { Talent, SpiritCompanion, SpiritSprite, type PetId } from '@rosie/spirit-pets'
import { AppDialog } from '@rosie/ui'
import { Badge, Button } from '@rosie/ui/themes'
import { useSpiritPets, type SpiritState } from '@/hooks/useSpiritPets'
import { subjectNames } from '@/lib/spirit-pets'
import { spiritRequest } from '@/lib/spirit-pets/request'
import type { useTodayPlanOverview } from '../today/TodayPlanSummary'
import { PendingEvolution } from './Celebrations'
import { profileFor } from './personal'

type Plan = NonNullable<ReturnType<typeof useTodayPlanOverview>['planSummary']>

export function PlanCompanion({ plan, compact = false }: { plan: Plan | null; compact?: boolean }) {
  const { user } = useAuth()
  const model = useSpiritPets()
  const { state } = model
  if (!user || !state) return null
  return <PendingEvolution key={user.id} model={model}>
    {plan && state.companion && state.preferences.mode !== 'off' &&
      <DailyGreeting key={plan.day} owner={user.id} state={state} id={state.companion} plan={plan} compact={compact} />}
  </PendingEvolution>
}

function DailyGreeting({ owner, state, id, plan, compact }: {
  owner: string; state: SpiritState; id: PetId; plan: Plan; compact: boolean
}) {
  const { nick, profile, stage, progress } = profileFor(state,id)
  const { preferences } = state
  const focus = useRef<HTMLElement>(null)
  const [card,setCard] = useState<Plan>()
  const pending = plan.subjects.filter(item => item.status === 'pending')
  const complete = plan.subjects.length > 0 && pending.length === 0
  const ready = complete && preferences.daily && !state.celebrated && state.day === plan.day
  // The overview is rebuilt on every render. Only a change of the actual plan should restart the delay.
  const snapshot = ready ? JSON.stringify(plan) : ''
  useEffect(() => {
    if (!snapshot) return
    let active = true
    let timer: ReturnType<typeof setTimeout>
    let sending = false
    function present() {
      clearTimeout(timer)
      if (document.hidden || sending) return
      if (document.querySelector('[role="dialog"][data-state="open"]')) {
        timer = setTimeout(present,600)
        return
      }
      focus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
      sending = true
      const saved: Plan = JSON.parse(snapshot)
      void spiritRequest<{ show:boolean }>(owner,'celebration',{
        kind:'daily',day:saved.day,plan:Object.fromEntries(saved.subjects.map(item => [item.subject,item.status])),
      }).then(result => {
        if (active && result.show) setCard(saved)
        void refreshSessionStore('spirit_pets',owner).catch(() => undefined)
      }).catch(() => { sending = false })
    }
    timer = setTimeout(present,450)
    document.addEventListener('visibilitychange',present)
    window.addEventListener('online',present)
    return () => {
      active = false
      clearTimeout(timer)
      document.removeEventListener('visibilitychange',present)
      window.removeEventListener('online',present)
    }
  },[owner,snapshot])

  const greeting = complete ? '今天的学科计划都完成啦！' :
    pending.length === 1 ? '还剩' + subjectNames[pending[0].subject] + '，我们一起吧！' :
    !progress.full && progress.remaining <= 10 ? '再攒 ' + progress.remaining + ' 点经验，我就要长大啦！' :
    state.mistakes.some(m => m.due) ? '今天有可以再试试的错题，我来陪你。' :
    pending.length ? '今天还有 ' + pending.length + ' 科，一起选一科吧！' : '今天想学点什么？'
  return <>
    {preferences.speech && compact && <span className="sr-only">{nick} · {greeting}</span>}
    {preferences.speech && !compact && <div className="mb-2 flex items-center gap-2 text-sm font-bold text-text-secondary">
      <SpiritSprite id={id} stage={stage} size={40} outfit={profile?.outfit} paused />
      <span>{nick} · {greeting}</span>
    </div>}
    {card && <AppDialog open title="今日学科计划完成" presentation="bottom-drawer" centerBottomDrawerOnDesktop
      returnFocusRef={focus} onOpenChange={v => { if (!v) setCard(undefined) }}>
      <div className="grid justify-items-center gap-4 text-center">
        <SpiritCompanion id={id} stage={stage} nick={nick} outfit={profile?.outfit} prefs={preferences}
          subject={card.subjects[0].subject} pulse={{ signal:'daily_plan_completed',serial:1,streak:0 }} />
        {preferences.actions && card.subjects.every(item => item.status !== 'checked') &&
          <Talent id="baize" outfit={state.pets.baize?.outfit} reduce={preferences.reduce} />}
        <div className="flex flex-wrap justify-center gap-2">{card.subjects.map(item =>
          <Badge key={item.subject} color={item.status === 'checked' ? 'amber' : 'teal'}>
            {subjectNames[item.subject]} · {item.status === 'checked' ? '含手动打卡' : '练习完成'}
          </Badge>)}</div>
        <p>{card.day} · 已收入{nick}的成长相册</p>
        <div className="flex flex-wrap gap-2">
          <Button variant="soft" asChild><Link href={'/spirit-pets?album='+id}>回顾相册</Link></Button>
          <Button onClick={() => setCard(undefined)}>继续</Button>
        </div>
      </div>
    </AppDialog>}
  </>
}
