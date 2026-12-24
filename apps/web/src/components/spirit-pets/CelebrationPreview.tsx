'use client'

import { useRef, useState } from 'react'
import { companionDefaults, type CompanionSignal, type PracticePulse } from '@rosie/core'
import { AppDialog, StickerCard } from '@rosie/ui'
import { Button } from '@rosie/ui/themes'
import { SpiritEvolution, SpiritCompanion, spiritById, type EvolutionEvent, type PetId, type Stage } from '@rosie/spirit-pets'
import { partners, type SpiritSubject } from './personal'

export function CelebrationPreview({ id,stage,event,open }: {
  id: PetId; stage: Stage; event?: EvolutionEvent; open: (value?: EvolutionEvent) => void
}) {
  const [quiet,setQuiet] = useState(false)
  const [reduce,setReduce] = useState(false)
  const [pulse,setPulse] = useState<PracticePulse>({ signal:'practice_started',serial:0,streak:0 })
  const subject = (Object.keys(partners) as SpiritSubject[]).find(key => partners[key] === id) ?? 'calc'
  const trigger = useRef<HTMLButtonElement>(null)
  const pet = spiritById(id)
  function show(signal: CompanionSignal) {
    setPulse(old => ({ signal,serial:old.serial+1,streak:signal === 'streak_reached' ? 10 : 0 }))
  }
  return <StickerCard tone="mint" size="sm" className="mb-4 grid gap-3">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <strong>模拟进化与陪伴 · {pet.name}</strong>
      <SpiritCompanion id={id} stage={stage} nick={pet.nick} pulse={pulse} subject={subject}
        prefs={{ ...companionDefaults,mode:quiet ? 'quiet' : 'lively',reduce }} />
    </div>
    <div className="flex flex-wrap gap-2">
      <Button variant="soft" aria-pressed={quiet} onClick={() => setQuiet(v => !v)}>
        {quiet ? '安静陪伴' : '活泼陪伴'}
      </Button>
      <Button variant={reduce ? 'solid' : 'soft'} aria-pressed={reduce} onClick={() => setReduce(v => !v)}>
        减少动画
      </Button>
      {([['普通投喂',355,370],['升级',377,402],['跨级',190,410],['满级',690,700]] as const).map(([label,before,after]) =>
        <Button key={label} onClick={e => {
          trigger.current = e.currentTarget
          const gain = after-before
          const source = id === 'jiuweihu' ? { tomato:gain/5 } : id === 'pixiu' ? {} :
            id === 'suanni' ? { star:gain*5 } : id === 'unicorn' ? { moon:gain } :
              id === 'xuanwu' ? { sun:gain/5 } : { cloud:gain }
          open({ id:'demo',pet:id,before,after,...source,
            reason:id === 'pixiu' ? 'challenge' : id === 'jiuweihu' ? 'tomato' : 'feed' })
        }}>{label}</Button>)}
      {([['答对','answer_correct'],['答错','answer_wrong'],['连对','streak_reached'],
        ['订正成功','mistake_corrected'],['练习完成','practice_completed'],['专注完成','focus_completed'],
        ['计划完成','daily_plan_completed']] as const).map(([label,type]) =>
        <Button key={type} variant="soft" color="teal" onClick={() => show(type)}>{label}</Button>)}
    </div>
    {event && <AppDialog title="模拟成长 · 不消耗正式奖励" presentation="bottom-drawer"
      centerBottomDrawerOnDesktop returnFocusRef={trigger} open onOpenChange={v => { if (!v) open() }}>
      <SpiritEvolution event={event} reduce={reduce} nick={spiritById(event.pet).nick} finish={() => open()} />
    </AppDialog>}
  </StickerCard>
}
