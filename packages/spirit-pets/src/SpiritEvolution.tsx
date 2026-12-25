'use client'

import { useEffect, useState, type ReactNode } from 'react'
import { launchConfetti } from '@rosie/core'
import { StickerCard } from '@rosie/ui'
import { Badge, Button } from '@rosie/ui/themes'
import { levels, spiritById } from './catalog'
import { progressFor, type PetId } from './growth'
import { evolutionMessages } from './evolutionMessages'
import { SpiritMotion } from './SpiritMotion'
import { SpiritSprite } from './SpiritSprite'
import type { Outfit } from './Outfit'
import './companion.css'

export type EvolutionEvent = {
  id: string; pet: PetId; before: number; after: number
  gain?: number
  reason: 'practice' | 'restore' | 'feed' | 'tomato' | 'correct' | 'master' | 'challenge'
  star?: number; moon?: number; sun?: number; cloud?: number; tomato?: number
}
const energy = { baize:'⭐🌙☀️☁️', suanni:'🔥⭐', qinglong:'☁️🍃', xuanwu:'☀️💧',
  unicorn:'🌙🌈', jiuweihu:'🍅🔥', pixiu:'💎✨' }
const sources = { practice:'练习成长', restore:'连续学习 · 恢复形态', feed:'元素培养', tomato:'专注番茄', correct:'错题订正', master:'独立掌握', challenge:'每日挑战' }
export function evolutionSource(event: EvolutionEvent) {
  const units = ([['star','⭐'],['moon','🌙'],['sun','☀️'],['cloud','☁️'],['tomato','🍅']] as const)
    .flatMap(([key,icon]) => event[key] ? [icon + ' × ' + event[key]] : [])
  return units.join('　') || sources[event.reason]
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

function Burst({ event, rising }: { event: EvolutionEvent; rising: boolean }) {
  const icons = [...(rising ? evolutionSource(event).replace(/[\s×0-9]/g,'') : energy[event.pet])]
    .filter(i => i.codePointAt(0)! > 0xffff || ['⭐','☁','☀','🌙'].includes(i))
  return <span className="pointer-events-none absolute inset-0" aria-hidden>
    {Array.from({length:8},(_,i) => <span key={i} className="absolute inset-0 grid place-items-center"
      style={{ transform:'rotate('+45*i+'deg)' }}>
      <span className={rising ? 'spirit-rise' : 'spirit-pop'} style={{ animationDelay:i*48+'ms' }}>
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
  const [replay,setReplay] = useState(0)
  return <Sequence key={props.event.id + '/' + replay} {...props} replay={() => setReplay(n => n+1)} />
}
function Sequence({ event, nick, outfit, reduce, finish, finishText, guardian, history, replay }: Props & { replay: () => void }) {
  const pet = spiritById(event.pet)
  const from = progressFor(event.before)
  const to = progressFor(event.after)
  const grew = to.stage > from.stage
  const restored = event.reason === 'restore'
  const gain = event.gain ?? (restored ? 0 : event.after-event.before)
  const [still] = useState(() => reduce ||
    (typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches))
  const [phase,setPhase] = useState<'absorb'|'change'|'reveal'|'result'>(still ? 'result' : 'absorb')
  const done = phase === 'result'
  const unlocked = levels.filter(level => level > from.stage && level <= to.stage)
  useEffect(() => {
    if (phase === 'result') return
    const timer = setTimeout(() => {
      if (phase === 'absorb') setPhase(grew ? 'change' : 'result')
      else if (phase === 'change') {
        setPhase('reveal')
        if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) launchConfetti(to.full ? 52 : 24)
      } else setPhase('result')
    },phase === 'absorb' ? 1050 : phase === 'change' ? 600 : 900)
    return () => clearTimeout(timer)
  },[phase,grew,to.full])
  return <div className="grid min-w-0 gap-3 text-center">
    <div role="status" className="grid justify-items-center gap-2">
      <Badge size="3" color={to.full ? 'amber' : 'teal'}>
        {grew ? 'Lv.' + from.stage + ' → Lv.' + to.stage : 'Lv.' + to.stage}{gain > 0 && '　+' + gain + ' EXP'}
      </Badge>
      <strong className="text-xl wrap-anywhere">{done && grew ? (restored ? '恢复形态 · ' : to.full ? '👑 满级守护神 · ' : '进化成功 · ') +
        pet.stages[to.stage-1].name : nick + (restored ? '正在恢复！' : grew ? '正在长大！' : '收到能量啦！')}</strong>
      <span className="text-text-secondary text-sm">{evolutionSource(event)}</span>
    </div>
    {done && grew ? <>
      <StickerCard size="none" className="overflow-hidden text-left">
        {still ? <div className="flex justify-center"><SpiritSprite id={event.pet} stage={to.stage} size={202} outfit={outfit} paused /></div> :
          <SpiritMotion pet={pet} stage={to.stage} suspended={false} />}
      </StickerCard>
      <div className="flex flex-wrap justify-center gap-2">
        {unlocked.map(l => <Badge key={l} color="violet">Lv.{l} · {pet.stages[l-1].name}</Badge>)}
      </div>
      <p className="font-bold wrap-anywhere">{nick}说「{evolutionMessages[event.pet][to.stage-2]}」</p>
    </> : <div className="relative mx-auto grid size-52 place-items-center">
      <div key={phase} className={'spirit-' + phase}>
        <SpiritSprite id={event.pet} stage={phase === 'reveal' || done ? to.stage : from.stage}
          outfit={outfit} size={158} paused={still} />
      </div>
      {!done && <Burst key={phase} event={event} rising={phase === 'absorb'} />}
    </div>}
    {to.full && done ? <strong>八阶形态全部解锁</strong> :
      <ExperienceGain key={done ? 'end' : 'start'} from={from.xp} to={!done && grew ? 100 : to.xp} animate={!done} />}
    <div className="flex flex-wrap justify-center gap-2">
      {done ? <>
        {to.full && guardian}
        {history}
        {grew && !still && <Button variant="soft" onClick={replay}>再看一次</Button>}
        <Button size="3" onClick={finish}>{finishText ?? '完成'}</Button>
      </> : <Button variant="soft" onClick={() => setPhase('result')}>跳过动画</Button>}
    </div>
  </div>
}
