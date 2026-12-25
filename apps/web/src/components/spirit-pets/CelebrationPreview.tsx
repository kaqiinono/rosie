'use client'

import { useRef, useState, type RefObject } from 'react'
import { companionDefaults, type CompanionSignal, type PracticePulse } from '@rosie/core'
import { AppDialog, StickerCard } from '@rosie/ui'
import { Button } from '@rosie/ui/themes'
import { PetTouch, SpiritCompanion, spiritById, type EvolutionEvent, type Outfit, type PetId, type Stage } from '@rosie/spirit-pets'
import { SpiritAwakening } from '@rosie/spirit-pets/SpiritAwakening'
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
  function previewStep(level: Stage, restore = false) {
    // A preview uses the gallery's frame index, never a real reward or an EXP grant.
    const after = Math.min(level, 7) * 100
    open({ id: 'demo', pet: id, before: after - (restore ? 100 : 1), after, gain: 0,
      reason: restore ? 'restore' : id === 'pixiu' ? 'challenge' : id === 'jiuweihu' ? 'tomato' : 'practice' })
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
      {(['进化', '恢复', '满级'] as const).map(label =>
        <Button key={label} color={label === '进化' ? 'teal' : 'amber'} onClick={e => {
          trigger.current = e.currentTarget
          previewStep(label === '满级' ? 7 : stage, label === '恢复')
        }}>{label === '进化' ? (stage === 8 ? '重温觉醒' : `进化 · Lv.${stage} → ${stage + 1}`) : label}</Button>)}
      {([['答对','answer_correct'],['答错','answer_wrong'],['连对','streak_reached'],
        ['订正成功','mistake_corrected'],['练习完成','practice_completed'],['专注完成','focus_completed'],
        ['计划完成','daily_plan_completed']] as const).map(([label,type]) =>
        <Button key={type} variant="soft" color="teal" onClick={() => show(type)}>{label}</Button>)}
    </div>
    {touch && <AppDialog title={'摸摸' + pet.nick} presentation="bottom-drawer" centerBottomDrawerOnDesktop
      compactBottomDrawer returnFocusRef={trigger} open onOpenChange={setTouch}>
      <PetTouch id={id} nick={pet.nick} outfit={outfit} stage={stage} reduce={reduce} />
    </AppDialog>}
    {event && <AppDialog title={event.reason === 'restore' ? '形态恢复 · 预览' : '灵宠觉醒 · 预览'}
      presentation="bottom-drawer" size="form" compactBottomDrawer
      centerBottomDrawerOnDesktop returnFocusRef={event.id === 'simulation' ? growButton : trigger} open onOpenChange={v => { if (!v) open() }}>
      <SpiritAwakening event={event} reduce={reduce} finish={() => open()}
        next={event.id === 'demo' && event.reason !== 'restore' ? previewStep : undefined} />
    </AppDialog>}
  </StickerCard>
}
