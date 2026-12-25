'use client'

import { useRef, useState, type RefObject } from 'react'
import { companionDefaults, type CompanionSignal, type PracticePulse } from '@rosie/core'
import { AppDialog, StickerCard } from '@rosie/ui'
import { Button } from '@rosie/ui/themes'
import { PetTouch, SpiritEvolution, SpiritCompanion, spiritById, type EvolutionEvent, type Outfit, type PetId, type Stage } from '@rosie/spirit-pets'
import { partners, type SpiritSubject } from './personal'

export function CelebrationPreview({ id,stage,event,open,outfit,reduce,setReduce,growButton }: {
  growButton: RefObject<HTMLButtonElement | null>
  outfit: Outfit; reduce: boolean; setReduce: (value:boolean) => void
  id: PetId; stage: Stage; event?: EvolutionEvent; open: (value?: EvolutionEvent) => void
}) {
  const [quiet,setQuiet] = useState(false)
  const [touch,setTouch] = useState(false)
  const [pulse,setPulse] = useState<PracticePulse>({ signal:'practice_started',serial:0,streak:0 })
  const subject = (Object.keys(partners) as SpiritSubject[]).find(key => partners[key] === id) ?? 'calc'
  const trigger = useRef<HTMLButtonElement>(null)
  const pet = spiritById(id)
  function show(signal: CompanionSignal) {
    setPulse(old => ({ signal,serial:old.serial+1,streak:signal === 'streak_reached' ? 10 : 0 }))
  }
  return <StickerCard tone="mint" size="sm" className="mt-4 grid gap-3">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <strong>模拟进化与陪伴 · {pet.name}</strong>
      <SpiritCompanion id={id} stage={stage} outfit={outfit} nick={pet.nick} pulse={pulse} subject={subject}
        prefs={{ ...companionDefaults,mode:quiet ? 'quiet' : 'lively',reduce }} />
    </div>
    <div className="flex flex-wrap gap-2">
      <Button color="pink" onClick={e => { trigger.current = e.currentTarget; setTouch(true) }}>摸摸{pet.nick}</Button>
      <Button variant="soft" aria-pressed={quiet} onClick={() => setQuiet(v => !v)}>
        {quiet ? '安静陪伴' : '活泼陪伴'}
      </Button>
      <Button variant={reduce ? 'solid' : 'soft'} aria-pressed={reduce} onClick={() => setReduce(!reduce)}>
        减少动画
      </Button>
      {([['进化',395,402,15],['恢复',200,300,0],['满级',698,700,10]] as const).map(([label,before,after,gain]) =>
        <Button key={label} onClick={e => {
          trigger.current = e.currentTarget
          open({ id:'demo',pet:id,before,after,gain,
            reason:label === '恢复' ? 'restore' : id === 'pixiu' ? 'challenge' : id === 'jiuweihu' ? 'tomato' : 'practice' })
        }}>{label}</Button>)}
      {([['答对','answer_correct'],['答错','answer_wrong'],['连对','streak_reached'],
        ['订正成功','mistake_corrected'],['练习完成','practice_completed'],['专注完成','focus_completed'],
        ['计划完成','daily_plan_completed']] as const).map(([label,type]) =>
        <Button key={type} variant="soft" color="teal" onClick={() => show(type)}>{label}</Button>)}
    </div>
    {touch && <AppDialog title={'摸摸' + pet.nick} presentation="bottom-drawer" centerBottomDrawerOnDesktop
      compactBottomDrawer returnFocusRef={trigger} open onOpenChange={setTouch}>
      <PetTouch id={id} nick={pet.nick} outfit={outfit} stage={stage} reduce={reduce} />
    </AppDialog>}
    {event && <AppDialog title="模拟成长 · 不消耗正式奖励" presentation="bottom-drawer"
      centerBottomDrawerOnDesktop returnFocusRef={event.id === 'simulation' ? growButton : trigger} open onOpenChange={v => { if (!v) open() }}>
      <SpiritEvolution event={event} outfit={outfit} reduce={reduce} nick={spiritById(event.pet).nick} finish={() => open()} />
    </AppDialog>}
  </StickerCard>
}
