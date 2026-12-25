'use client'

import dynamic from 'next/dynamic'
import { useEffect, useState, type ReactNode } from 'react'
import { Badge, Button } from '@rosie/ui/themes'
import { levels, spiritById } from './catalog'
import { progressFor, type PetId } from './growth'
import { SpiritSprite } from './SpiritSprite'
import type { Outfit } from './Outfit'
import './companion.css'

const SpiritAwakening = dynamic(() => import('./SpiritAwakening').then(m => m.SpiritAwakening), {
  loading: () => <div role="status" className="grid aspect-video place-items-center">正在准备新形态…</div>,
})

export type EvolutionEvent = {
  id: string; pet: PetId; before: number; after: number
  gain?: number
  reason: 'practice' | 'restore' | 'feed' | 'tomato' | 'correct' | 'master' | 'challenge'
  star?: number; moon?: number; sun?: number; cloud?: number; tomato?: number
}
const sources = { practice:'练习成长', restore:'连续学习 · 恢复形态', feed:'元素培养', tomato:'专注番茄', correct:'错题订正', master:'独立掌握', challenge:'每日挑战' }
export function evolutionSource(event: EvolutionEvent) {
  const units = ([['star','⭐'],['moon','🌙'],['sun','☀️'],['cloud','☁️'],['tomato','🍅']] as const)
    .flatMap(([key,icon]) => event[key] ? [icon + ' × ' + event[key]] : [])
  return units.join('　') || sources[event.reason]
}

// A recovery can earn EXP from the same practice, but the restored levels are not EXP.
function experienceGain(event: EvolutionEvent) {
  return event.gain ?? (event.reason === 'restore' ? 0 : event.after - event.before)
}

export function evolutionSummary(event: EvolutionEvent) {
  const gain = experienceGain(event)
  return evolutionSource(event) + (gain > 0 ? ' · +' + gain + ' EXP' : '')
}

function ExperienceGain({ from, to, animate }: { from: number; to: number; animate: boolean }) {
  const [value, setValue] = useState(animate ? from : to)
  useEffect(() => {
    if (!animate) return
    const start = performance.now()
    let frame: number
    function tick(at: number) {
      const t = Math.min(1,Math.max(0,(at-start)/940))
      setValue(Math.round(from+(to-from)*t))
      if (t < 1) frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  },[animate,from,to])
  const shown = animate ? value : to
  return <div className="grid w-full gap-2">
    <div className="flex items-center justify-between font-bold"><span>进化进度</span><span>{shown}%</span></div>
    <div className="h-3 overflow-hidden rounded-full bg-amber-100" role="progressbar" aria-label="进化进度"
      aria-valuenow={shown} aria-valuemax={100}>
      <div className="h-full rounded-full bg-amber-400" style={{width:shown+'%'}} />
    </div>
  </div>
}

function Burst({ event }: { event: EvolutionEvent }) {
  const icons = [...evolutionSource(event).replace(/[\s×0-9]/g,'')]
    .filter(i => i.codePointAt(0)! > 0xffff || ['⭐','☁','☀','🌙'].includes(i))
  return <span className="pointer-events-none absolute inset-0" aria-hidden>
    {Array.from({length:8},(_,i) => <span key={i} className="absolute inset-0 grid place-items-center"
      style={{ transform:'rotate('+45*i+'deg)' }}>
      <span className="spirit-rise" style={{ animationDelay:i*48+'ms' }}>
        <span className="block text-2xl" style={{ transform:'rotate('+(-45*i)+'deg)' }}>
          {icons[i%icons.length] ?? '💎'}
        </span>
      </span>
    </span>)}
  </span>
}

type Props = { event: EvolutionEvent; nick: string; outfit?: Outfit; reduce?: boolean
  finish: () => void; finishText?: string; guardian?: ReactNode; history?: ReactNode }

export function SpiritEvolution(props: Props) {
  const { event, nick, reduce, finish, finishText, guardian, history } = props
  const from = progressFor(event.before)
  const to = progressFor(event.after)
  if (to.stage <= from.stage) return <ProgressReceipt key={event.id} {...props} />

  const pet = spiritById(event.pet)
  const unlocked = levels.filter(level => level > from.stage && level <= to.stage)
  return <SpiritAwakening event={event} nick={nick} reduce={!!reduce} finish={finish} finishText={finishText}
    actions={<>{to.full && guardian}{history}</>}
    result={<>
      {unlocked.length > 1 && <div className="flex flex-wrap justify-center gap-2">
        {unlocked.map(level => <Badge key={level} color="violet">Lv.{level} · {pet.stages[level - 1].name}</Badge>)}
      </div>}
      <p className="text-text-secondary text-sm">
        {evolutionSummary(event)} · {to.full ? '八阶形态全部解锁' : '本阶进度 ' + to.xp + '%'}
      </p>
    </>} />
}

function ProgressReceipt({ event, nick, outfit, reduce, finish, finishText, guardian, history }: Props) {
  const from = progressFor(event.before)
  const to = progressFor(event.after)
  const gain = experienceGain(event)
  const [still] = useState(() => reduce ||
    (typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches))
  const [done,setDone] = useState(still)
  useEffect(() => {
    if (done) return
    const timer = setTimeout(() => setDone(true), 1050)
    return () => clearTimeout(timer)
  },[done])
  return <div className="grid min-w-0 gap-3 text-center">
    <div role="status" className="grid justify-items-center gap-2">
      <Badge size="3" color={to.full ? 'amber' : 'teal'}>
        Lv.{to.stage}{gain > 0 && '　+' + gain + ' EXP'}
      </Badge>
      <strong className="text-xl wrap-anywhere">{nick}收到能量啦！</strong>
      <span className="text-text-secondary text-sm">{evolutionSource(event)}</span>
    </div>
    <div className="relative mx-auto grid size-52 place-items-center">
      <SpiritSprite id={event.pet} stage={done ? to.stage : from.stage} outfit={outfit} size={158} paused={still} />
      {!done && <Burst event={event} />}
    </div>
    {to.full && done ? <strong>八阶形态全部解锁</strong> :
      <ExperienceGain key={done ? 'end' : 'start'} from={from.xp} to={to.xp} animate={!done} />}
    <div className="flex flex-wrap justify-center gap-2">
      {done ? <>
        {to.full && guardian}
        {history}
        <Button size="3" onClick={finish}>{finishText ?? '完成'}</Button>
      </> : <Button variant="soft" onClick={() => setDone(true)}>跳过动画</Button>}
    </div>
  </div>
}
