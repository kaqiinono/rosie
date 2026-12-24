'use client'

import { useEffect, useRef, useState } from 'react'
import type { CompanionPreferences, CompanionSubject, PracticePulse } from '@rosie/core/companion'
import { Badge } from '@rosie/ui/themes'
import { SpiritSprite } from './SpiritSprite'
import type { Outfit } from './Outfit'
import type { PetId, Stage } from './growth'
import './companion.css'

type Props = {
  id: PetId; stage: Stage; nick: string; outfit?: Outfit; prefs: CompanionPreferences
  pulse: PracticePulse; subject: CompanionSubject; silent?: boolean; compact?: boolean
}
const words = {
  calc: ['一起算吧！','算对啦！','慢慢算，我陪你。','这回算对啦！','又爬高了一步！'],
  math: ['一起想办法吧！','思路对啦！','再读读题，我等你。','这次想明白啦！','一起解开难题啦！'],
  english: ['Let’s learn!','Great job!','Try again!','You got it!','We did it!'],
  chinese: ['一起读一读吧！','真棒！','慢慢想，别着急。','这次记住啦！','又学会新本领啦！'],
}
const accents = { calc:'🔥', math:'💧', english:'🌙', chinese:'☁️' }
export function signalText(subject: CompanionSubject, pulse: PracticePulse) {
  const line = words[subject]
  switch (pulse.signal) {
    case 'practice_started': return line[0]
    case 'answer_correct': return line[1]
    case 'answer_wrong': return line[2]
    case 'mistake_corrected': return line[3]
    case 'streak_reached': return accents[subject] + ' 连对 ' + pulse.streak + ' 题！'
    case 'practice_completed': return line[4]
    case 'daily_plan_completed': return '今天的计划完成啦！'
    case 'focus_completed': return '专注的果实成熟啦！'
  }
}

export function SpiritCompanion({ id, stage, outfit, nick, prefs, pulse, subject, silent, compact }: Props) {
  const [bubble,setBubble] = useState<{ serial:number; text:string }>()
  const cooldown = useRef(0)
  const last = useRef(-1)
  const { signal, serial } = pulse
  const milestone = signal === 'streak_reached'
  const important = milestone || signal === 'mistake_corrected' || signal.endsWith('_completed')
  const enabled = prefs.mode !== 'off' && !silent && (!milestone || prefs.streaks)
  const speak = enabled && prefs.speech && (prefs.mode === 'lively' || important)
  const motion = enabled && prefs.actions && !prefs.reduce && (prefs.mode === 'lively' || important)
  const text = signalText(subject,pulse)
  useEffect(() => {
    if (!speak) return
    if (signal === 'answer_wrong' && Date.now() < cooldown.current && last.current !== serial) return
    last.current = serial
    if (signal === 'answer_wrong') cooldown.current = Date.now()+10000
    const show = setTimeout(() => setBubble({ serial,text }),0)
    const hide = setTimeout(() => setBubble(undefined),2100)
    return () => { clearTimeout(show); clearTimeout(hide) }
  },[serial,signal,speak,text])
  if (prefs.mode === 'off') return null
  const action = important ? 'spirit-cheer' : signal === 'answer_wrong' ? 'spirit-think' : 'spirit-nod'
  return <div className={'pointer-events-none flex min-w-0 items-center justify-center gap-1 ' +
      (compact ? 'shrink-0' : 'flex-wrap')} aria-label={nick + '陪你学习'}>
    <span key={motion ? serial : 'rest'} className={'relative inline-flex ' + (motion ? action : '')}>
      <SpiritSprite id={id} outfit={outfit} stage={stage} size={compact ? 40 : 54}
        paused={!motion || prefs.mode !== 'lively'} alt={nick} />
      {motion && important && <span aria-hidden className="absolute -top-1 right-0 text-sm">{accents[subject]}</span>}
    </span>
    <div role="status" className={compact ? 'hidden md:inline-flex' : 'min-w-0'}>
      {speak && bubble?.serial === serial && bubble.text === text && <Badge size="2" color="teal">{text}</Badge>}
    </div>
  </div>
}
