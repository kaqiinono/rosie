'use client'

import { useEffect, useRef, useState } from 'react'
import type { CompanionPreferences, CompanionSubject, PracticePulse } from '@rosie/core/companion'
import { Badge } from '@rosie/ui/themes'
import { SpiritSprite } from './SpiritSprite'
import type { Outfit } from './Outfit'
import { standardReward, type PetId, type Stage } from './growth'
import './companion.css'

type Props = {
  id: PetId; stage: Stage; nick: string; outfit?: Outfit; prefs: CompanionPreferences
  pulse: PracticePulse; subject: CompanionSubject; silent?: boolean; compact?: boolean
  sessionStars?: number
  sessionMoons?: number
  experience?: { learner:string; level:number; percent:number; total:number; last?: { id:string; amount:number; gain:number } }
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

const segments = 5

function PracticeExperience({ element, count, animate }: {
  element: 'star' | 'moon'; count: number; animate: boolean
}) {
  const xpStep = standardReward[element] / 10
  const earned = Math.floor(count / xpStep)
  const remainder = count % xpStep
  return <ExperienceRing earned={earned} animate={animate} filled={Math.floor(remainder * segments / xpStep)}
    label={`本场累计 ${earned} 点基础经验，再得 ${xpStep - remainder} ${element === 'moon' ? '个月亮' : '颗星星'}增加 1 点`} />
}

function ExperienceRing({ earned, animate, filled, label, showTotal = true }: {
  earned: number; animate: boolean; filled: number; label: string; showTotal?: boolean
}) {
  // 续练、关闭提示或结束拼写时，不补播已经获得的经验。
  const [baseline, setBaseline] = useState(earned)
  if (earned < baseline || (!animate && earned !== baseline)) setBaseline(earned)
  return <div key={earned} role="img"
    aria-label={label}
    style={showTotal ? undefined : { minWidth:44 }}
    className={animate && earned > baseline ? 'spirit-exp spirit-exp-gain' : 'spirit-exp'}>
    <svg aria-hidden="true" width="44" height="44" viewBox="0 0 44 44">
      {Array.from({ length: segments }, (_, i) => (
        <circle key={i} cx="22" cy="22" r="19.5" fill="none" pathLength={segments}
          stroke={i < Math.floor(filled) ? '#ffd363' : '#505b72'} strokeWidth="3.5" strokeLinecap="round"
          strokeDasharray={`0.72 ${segments - 0.72}`} transform={`rotate(${(i + 0.14) * 360 / segments - 90} 22 22)`} />
      ))}
      <path d="M14 8.5h16L38 22l-8 13.5H14L6 22Z" fill="#ffd363" />
      <text x="22" y="26" textAnchor="middle" fontSize="12" fontWeight="bold" fill="#4d2b0c">EXP</text>
    </svg>
    {showTotal && earned > 0 && <strong aria-hidden="true">+{earned}</strong>}
  </div>
}

export function SpiritCompanion({ id, stage, outfit, nick, prefs, pulse, subject, silent, compact, sessionStars, sessionMoons, experience }: Props) {
  const [bubble,setBubble] = useState<{ serial:number; text:string }>()
  const cooldown = useRef(0)
  const last = useRef(-1)
  const { signal, serial } = pulse
  const milestone = signal === 'streak_reached'
  const important = milestone || signal === 'mistake_corrected' || signal.endsWith('_completed')
  const enabled = prefs.mode !== 'off' && !silent && (!milestone || prefs.streaks)
  const speak = enabled && prefs.speech && (prefs.mode === 'lively' || important)
  const motion = enabled && prefs.actions && !prefs.reduce && (prefs.mode === 'lively' || important)
  const count = subject === 'english' ? sessionMoons : sessionStars
  const text = count !== undefined && milestone ? `连对 ${pulse.streak} 题！` : signalText(subject,pulse)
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
      (compact && !experience ? 'shrink-0' : 'flex-wrap')} aria-label={nick + '陪你学习'}>
    <span key={motion ? serial : 'rest'} className={'relative inline-flex ' + (motion ? action : '')}>
      <SpiritSprite id={id} outfit={outfit} stage={stage} size={compact ? 40 : 54}
        paused={!motion || prefs.mode !== 'lively'} alt={nick} />
      {count === undefined && motion && important && <span aria-hidden className="absolute -top-1 right-0 text-sm">{accents[subject]}</span>}
    </span>
    {experience && <>
      <ExperienceRing earned={experience.total} filled={experience.percent / 100 * segments}
        animate={prefs.actions && !prefs.reduce} showTotal={false}
        label={experience.learner+'等级进度 '+Math.floor(experience.percent)+'%'} />
      <span role="status" className="flex flex-col gap-0.5 text-xs font-bold text-text-secondary">
        <span>{experience.learner} Lv.{experience.level} · 本轮 +{experience.total} EXP</span>
        {experience.last && <Badge color="teal">
          {subject === 'math' ? '太阳' : '云朵'} +{experience.last.amount} · EXP +{experience.last.gain}
        </Badge>}
      </span>
    </>}
    {count !== undefined && <PracticeExperience element={subject === 'english' ? 'moon' : 'star'}
      count={count} animate={!silent && prefs.actions && !prefs.reduce} />}
    <div role="status" className={experience ? 'hidden lg:inline-flex' : compact ? 'hidden md:inline-flex' : 'min-w-0'}>
      {speak && bubble?.serial === serial && bubble.text === text && <Badge size="2" color="teal">{text}</Badge>}
    </div>
  </div>
}
