'use client'

import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react'
import { Badge } from '@rosie/ui/themes'
import BubbleTaskIcon from './BubbleTaskIcon'
import { BUBBLE_COLORS, BubbleDurationArc } from './BubbleDurationArc'
import { ACADEMIC_BUBBLE_DIAMETER, GROUND_BUBBLE_DIAMETER, PENDING_ACADEMIC_BUBBLE_DIAMETER, bubbleSubject, flowersOfBud, type Bud } from './model'

/** 泡泡底色按科目区分（语文红 / 数学黄 / 英语蓝 / 生活绿）；状态由文案和边框表达，见 garden.css */
export const bubbleStates = {
  ready: { label: '▷ 待开始' },
  overdue: { label: '↻ 待补做' },
  running: { label: '◷ 进行中' },
  done: { label: '✓ 已完成 · 点我开花' },
}
export type BubbleState = keyof typeof bubbleStates

function countdownDisplay(elapsedMs: number, minutes: number) {
  const remaining = Math.ceil((minutes * 60000 - elapsedMs) / 1000)
  const seconds = Math.abs(remaining)
  const mm = String(Math.floor(seconds / 60)).padStart(2, '0')
  const ss = String(seconds % 60).padStart(2, '0')
  return { caption: remaining < 0 ? '超时' : '剩余', time: `${mm}:${ss}`, overtime: remaining < 0 }
}

const SUBJECT_TINT = {
  chinese: '#ff9d9d',
  math: '#ffe25a',
  english: '#8fc2ff',
  life: '#7fe39a',
} as const

/** 短按上限。超过才进入按住开花，轻点不会画出快圈。 */
const ARM_MS = 180
/** 快圈转满的时间，从进入按住开始算，不用分钟进度圈。 */
const FILL_MS = 800
const TAP_SLOP = 12
/** 滑出判定含外圈：慢进度环约 8px，按住环再往外约 15px。 */
const HOLD_PAD = 18
const RETRACT_MS = 180

export type BubblesProps = {
  bubbles: Bud[]
  states?: Record<string, BubbleState>
  slots: Record<string, number>
  /** 进行中泡泡的开始时刻。没有开始时刻的泡泡不画进度环。 */
  clockOffsetMs?: number
  startedAt?: Record<string, string>
  pausedAt?: Record<string, string>
  onOpen: (budId: string) => void
  savingIds?: ReadonlySet<string>
  hiddenIds?: ReadonlySet<string>
  /** 进行中泡泡按住转满后松开。没传则仍是点一下打开。 */
  onHoldFinish?: (budId: string) => void
  /** 正在记账时不要开始新的按住完成。 */
  holdLocked?: boolean
  positions?: Record<string, { x: number; y: number; diameter?: number; hitCell?: string }>
}

type BubbleStyle = CSSProperties & Record<'--tg-size' | '--tg-tint' | '--tg-bubble-reflection' | '--tg-dur' | '--tg-delay' | '--tg-drift-x' | '--tg-drift-y', string>

export function isGroundBubble(bud: Pick<Bud, 'subject' | 'crown'>) {
  return bud.subject === 'life' || !!bud.crown
}

export function bubbleBaseDiameter(bud: Pick<Bud, 'subject' | 'crown'>, status?: BubbleState) {
  if (isGroundBubble(bud)) return GROUND_BUBBLE_DIAMETER
  return status === 'ready' || status === 'overdue' ? PENDING_ACADEMIC_BUBBLE_DIAMETER : ACADEMIC_BUBBLE_DIAMETER
}

function pendingBubbleName(name: string) {
  const fullName = name.trim()
  if (Array.from(fullName).length <= 4) return fullName
  const specific = fullName.replace(/^(每日|每天|今日|每周|本周)\s*/u, '')
  return Array.from(specific).slice(0, 4).join('')
}

function compactName(name: string, diameter: number) {
  const lineWidth = diameter - 16
  let lines = 1
  let width = 0
  for (const letter of name.trim()) {
    const advance = letter.codePointAt(0)! < 128 ? 8 : 13
    if (width + advance > lineWidth) {
      lines++
      width = 0
    }
    width += advance
  }
  if (lines <= (diameter >= 68 ? 2 : 1)) return name
  const specific = name.replace(/^(每日|每天|今日|每周|本周|厚海)/, '').trim() || name
  if (/workbook/i.test(specific)) return 'WB'
  const repeated = specific.match(/^(.)(?:一|了)\1$/u)
  if (repeated) return repeated[1]
  const keyword = specific.match(/口算|单词|作文|写话|阅读|听力|复习|预习|书包|上床/u)
  return keyword?.[0] ?? Array.from(specific).slice(0, 2).join('')
}

type HoldGesture = {
  id: string
  pointerId: number
  x: number
  y: number
  lastX: number
  lastY: number
  dist: number
  armed: boolean
  armedAt: number
  progress: number
  el: HTMLDivElement
  armTimer: number
  timer: number
  stopWindow: () => void
}

const OVERTIME = '#d97706'

function LifeBubbleWings() {
  const wing = (
    <>
      <path fill="#fff9ef" d="M25 18.5C19 16.5 14.5 11.5 10 5.5C6.5 0.8 2.5 1.6 2 6C1.4 10.2 4.2 14.2 7.4 17C3.4 16.1 1.4 19.1 3.4 22.6C5 25 8 26.3 11 26.3C9.9 28.4 11.4 30.4 14.3 30C17.2 29.7 19.2 28.7 20.8 27.2C23.6 29.7 28.2 28.9 29.3 25.4C30.3 22.3 28.1 19.6 25 18.5Z" />
      <path d="M20.8 27.2C18.7 25.1 19.2 22 21.7 21.5" />
    </>
  )

  return (
    <svg className="tg-bubble-wings" viewBox="0 0 144 32" fill="none" stroke="#809487"
      strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      {wing}
      <g transform="translate(144 0) scale(-1 1)">{wing}</g>
    </svg>
  )
}

function pointInside(el: HTMLElement, x: number, y: number): boolean {
  const rect = el.getBoundingClientRect()
  const cx = rect.left + rect.width / 2
  const cy = rect.top + rect.height / 2
  const radius = rect.width / 2 + HOLD_PAD
  const dx = x - cx
  const dy = y - cy
  return dx * dx + dy * dy <= radius * radius
}

function RunningTimer({
  minutes,
  elapsedMs,
  color,
}: {
  minutes: number
  elapsedMs: number
  color: string
}) {
  const ratio = Math.min(1, elapsedMs / (minutes * 60000))
  const arc = ratio === 1 ? OVERTIME : color
  const drawn = ratio * 100
  return (
    <svg className="tg-bubble-timer" viewBox="0 0 100 100" aria-hidden="true">
      <circle className="tg-bubble-track" cx="50" cy="50" r="48" />
      {drawn > 0 && (
        <circle
          className="tg-bubble-arc"
          cx="50"
          cy="50"
          r="48"
          pathLength={100}
          stroke={arc}
          strokeLinecap={ratio >= 1 ? 'butt' : 'round'}
          strokeDasharray={`${drawn} ${100 - drawn}`}
          transform="rotate(-90 50 50)"
        />
      )}
      <circle className="tg-bubble-bead" cx="50" cy="2" r="3.5" fill="#fffdf6" stroke={arc} strokeWidth="1.5" />
    </svg>
  )
}

function HoldRing({ progress, color }: { progress: number; color: string }) {
  const drawn = Math.max(0, Math.min(100, progress * 100))
  return (
    <svg className="tg-bubble-hold" viewBox="0 0 100 100" aria-hidden="true">
      <circle className="tg-bubble-track" cx="50" cy="50" r="48" />
      {drawn > 0 && (
        <circle
          className="tg-bubble-hold-arc"
          cx="50"
          cy="50"
          r="48"
          pathLength={100}
          stroke={color}
          strokeLinecap="round"
          strokeDasharray={`${drawn} ${100 - drawn}`}
          transform="rotate(-90 50 50)"
        />
      )}
    </svg>
  )
}

/** 飘在树上的作业泡泡。正式场景传入选中的任务和位置。 */
export default function Bubbles({ bubbles, slots, states, startedAt, pausedAt, clockOffsetMs = 0, onOpen, savingIds, hiddenIds, onHoldFinish, holdLocked = false, positions }: BubblesProps) {
  const timing = bubbles.some((bud) => states?.[bud.id] === 'running' && startedAt?.[bud.id] && !pausedAt?.[bud.id])
  const [localNow, setNow] = useState(() => Date.now())
  const now = localNow + clockOffsetMs
  const [holdingId, setHoldingId] = useState<string | null>(null)
  const [holdRing, setHoldRing] = useState<{ id: string; progress: number } | null>(null)
  const holdRef = useRef<HoldGesture | null>(null)
  const retractRef = useRef(0)
  const settledPointer = useRef<number | null>(null)
  const handledPointerClick = useRef(false)
  const leaveRef = useRef<() => void>(() => {})
  useEffect(() => {
    if (!timing) return
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [timing])

  function clearGesture(): void {
    const gesture = holdRef.current
    if (!gesture) return
    window.clearTimeout(gesture.armTimer)
    window.clearInterval(gesture.timer)
    gesture.stopWindow()
    holdRef.current = null
  }

  function retractRing(id: string, from: number): void {
    cancelAnimationFrame(retractRef.current)
    if (from <= 0 || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setHoldRing((ring) => (ring?.id === id ? null : ring))
      return
    }
    let started: number | undefined
    function tick(time: number) {
      if (holdRef.current) return
      started ??= time
      const progress = from * (1 - Math.min(1, (time - started) / RETRACT_MS))
      if (progress <= 0.02) {
        setHoldRing((ring) => (ring?.id === id ? null : ring))
        return
      }
      setHoldRing({ id, progress })
      retractRef.current = requestAnimationFrame(tick)
    }
    retractRef.current = requestAnimationFrame(tick)
  }

  function leaveHold(): void {
    const gesture = holdRef.current
    if (!gesture) return
    handledPointerClick.current = true
    const armed = gesture.armed
    const progress = gesture.progress
    const id = gesture.id
    clearGesture()
    setHoldingId(null)
    if (armed) retractRing(id, progress)
    else setHoldRing((ring) => (ring?.id === id ? null : ring))
  }
  useEffect(() => {
    leaveRef.current = leaveHold
  })

  useEffect(() => {
    if (holdLocked) leaveRef.current()
  }, [holdLocked])
  useEffect(
    () => () => {
      const gesture = holdRef.current
      if (gesture) {
        window.clearTimeout(gesture.armTimer)
        window.clearInterval(gesture.timer)
        gesture.stopWindow()
      }
      cancelAnimationFrame(retractRef.current)
      holdRef.current = null
    },
    [],
  )

  function startHold(event: ReactPointerEvent<HTMLDivElement>, id: string): void {
    if (event.button !== 0 || holdLocked || !onHoldFinish || holdRef.current) return
    event.preventDefault()
    const el = event.currentTarget
    try {
      el.setPointerCapture(event.pointerId)
    } catch {
      // 合成事件或指针已结束时没有捕获，元素上的松开仍然有效。
    }
    cancelAnimationFrame(retractRef.current)
    settledPointer.current = null
    const gesture: HoldGesture = {
      id,
      pointerId: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      lastX: event.clientX,
      lastY: event.clientY,
      dist: 0,
      armed: false,
      armedAt: 0,
      progress: 0,
      el,
      armTimer: 0,
      timer: 0,
      stopWindow: () => {},
    }
    gesture.stopWindow = listenOutside(gesture)
    gesture.armTimer = window.setTimeout(() => {
      if (holdRef.current !== gesture) return
      if (!pointInside(gesture.el, gesture.lastX, gesture.lastY)) {
        leaveHold()
        return
      }
      gesture.armed = true
      gesture.armedAt = performance.now()
      gesture.progress = 0
      const started = gesture.armedAt
      setHoldingId(gesture.id)
      setHoldRing({ id: gesture.id, progress: 0 })
      gesture.timer = window.setInterval(() => {
        if (holdRef.current !== gesture) return
        const progress = Math.min(1, (performance.now() - started) / FILL_MS)
        gesture.progress = progress
        setHoldRing({ id: gesture.id, progress })
        if (progress >= 1) {
          window.clearInterval(gesture.timer)
          gesture.timer = 0
        }
      }, 32)
    }, ARM_MS)
    holdRef.current = gesture
  }

  function moveHold(event: ReactPointerEvent<HTMLDivElement>): void {
    const gesture = holdRef.current
    if (!gesture || event.pointerId !== gesture.pointerId) return
    gesture.lastX = event.clientX
    gesture.lastY = event.clientY
    gesture.dist = Math.max(gesture.dist, Math.hypot(event.clientX - gesture.x, event.clientY - gesture.y))
    if (!pointInside(gesture.el, event.clientX, event.clientY)) leaveHold()
  }

  function listenOutside(gesture: HoldGesture): () => void {
    const onMove = (event: PointerEvent) => {
      if (event.pointerId !== gesture.pointerId || holdRef.current !== gesture) return
      gesture.lastX = event.clientX
      gesture.lastY = event.clientY
      gesture.dist = Math.max(gesture.dist, Math.hypot(event.clientX - gesture.x, event.clientY - gesture.y))
      if (!pointInside(gesture.el, event.clientX, event.clientY)) leaveHold()
    }
    const onUp = (event: PointerEvent) => {
      if (event.pointerId !== gesture.pointerId || holdRef.current !== gesture) return
      endHold(event)
    }
    const onCancel = (event: PointerEvent) => {
      if (event.pointerId !== gesture.pointerId || holdRef.current !== gesture) return
      leaveHold()
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onCancel)
    return () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onCancel)
    }
  }

  function endHold(event: PointerEvent | ReactPointerEvent<HTMLDivElement>): void {
    const gesture = holdRef.current
    if (!gesture || event.pointerId !== gesture.pointerId) return
    const inside = pointInside(gesture.el, event.clientX, event.clientY)
    const armed = gesture.armed
    const progress = armed ? Math.max(0, Math.min(1, (performance.now() - gesture.armedAt) / FILL_MS)) : 0
    const filled = progress >= 1
    const tap = inside && Math.max(gesture.dist, Math.hypot(event.clientX - gesture.x, event.clientY - gesture.y)) <= TAP_SLOP
    const id = gesture.id
    settledPointer.current = event.pointerId
    handledPointerClick.current = true
    clearGesture()
    setHoldingId(null)
    if (armed && filled && inside) {
      setHoldRing(null)
      onHoldFinish?.(id)
      return
    }
    if (armed) retractRing(id, progress)
    else setHoldRing((ring) => (ring?.id === id ? null : ring))
    if (tap) onOpen(id)
  }

  function lostHold(event: ReactPointerEvent<HTMLDivElement>): void {
    const pointerId = event.pointerId
    if (settledPointer.current === pointerId) return
    queueMicrotask(() => {
      if (settledPointer.current === pointerId) return
      const gesture = holdRef.current
      if (!gesture || gesture.pointerId !== pointerId) return
      leaveHold()
    })
  }

  return (
    <>
      {bubbles.map((bud) => {
        if (hiddenIds?.has(bud.id)) return null
        const n = flowersOfBud(bud)
        const meta = bubbleSubject(bud)
        const slot = slots[bud.id] ?? 0
        const status = states?.[bud.id]
        const saving = savingIds?.has(bud.id) ?? false
        const disabled = saving || holdLocked
        const start = status === 'running' ? startedAt?.[bud.id] : undefined
        const startedMs = start ? Date.parse(start) : NaN
        const pause = pausedAt?.[bud.id]
        const liveMs = Number.isFinite(startedMs) ? Math.max(0, (pause ? Date.parse(pause) : now) - startedMs) : 0
        const elapsedMs = (bud.recordedElapsedMs ?? 0) + liveMs
        const countdown = Number.isFinite(startedMs) && bud.minutes > 0
          ? countdownDisplay(elapsedMs, bud.minutes)
          : null
        const stateLabel = countdown ? `${pause ? '暂停' : countdown.caption} ${countdown.time}` : status ? bubbleStates[status].label : ''
        const small = isGroundBubble(bud)
        const originalSize = bubbleBaseDiameter(bud, status)
        const pending = originalSize === PENDING_ACADEMIC_BUBBLE_DIAMETER
        const displayName = pending ? pendingBubbleName(bud.name) : bud.name
        const position = positions?.[bud.id]
        const diameter = position?.diameter ?? originalSize
        const compact = diameter < originalSize
        const palette = BUBBLE_COLORS[bud.priority]
        const label = small || bud.crown ? '点一下完成' : bud.cycleLabel && status === 'ready' ? bud.cycleLabel
          : status === 'running' && bud.overdue ? stateLabel + ' · 补做' : stateLabel
        const holdable = !disabled && status === 'running' && !!onHoldFinish
        const hint = saving ? '，正在开花，请稍候' : holdable ? '，按住开花，点一下查看' : status === 'running' ? '，点击查看详情' : ''
        const style: BubbleStyle = {
          '--tg-size': `${diameter}px`,
          '--tg-tint': bud.crown ? meta.tint : SUBJECT_TINT[bud.subject],
          '--tg-bubble-reflection': small ? 'var(--tg-tint)' : `color-mix(in srgb, var(--tg-tint) 75%, ${palette.reflection} 25%)`,
          '--tg-dur': `${positions ? 6.4 + (slot % 7) * 0.73 : 3.8 + (slot % 3) * 0.7}s`,
          '--tg-delay': `${-slot * 1.37}s`,
          '--tg-drift-x': `${(slot % 2 ? -1 : 1) * (5 + slot % 4)}px`,
          '--tg-drift-y': `${6 + slot % 3}px`,
        }
        return (
          <div key={bud.id} className="tg-bslot" data-slot={slot} style={position ? { left: position.x, top: position.y } : undefined}>
            {/* native-ok: 泡泡是游戏物件，不是标准按钮，用 div + role=button 并支持键盘 */}
            <div
              role="button"
              tabIndex={0}
              data-state={status}
              data-saving={saving || undefined}
              aria-busy={saving}
              aria-disabled={disabled}
              data-bubble-id={bud.id}
              data-compact={compact || undefined}
              data-hit-cell={position?.hitCell ? true : undefined}
              title={compact || displayName !== bud.name ? bud.name : undefined}
              data-holdable={holdable || undefined}
              data-holding={holdingId === bud.id ? 'true' : undefined}
              aria-label={`${meta.label}：${bud.name}，${n} 朵花 ${label}${
                small ? '' : `，优先级 ${bud.priority}，预计 ${bud.minutes} 分钟`
              }${!small && elapsedMs >= 60000 ? `，已用 ${Math.floor(elapsedMs / 60000)} 分钟` : ''}${bud.cycleLabel && status !== 'ready' ? `，${bud.cycleLabel}` : ''}${bud.makeupDate ? `，补做，原任务日期 ${bud.makeupDate}` : ''}${hint}`}
              className="tg-bubble"
              style={style}
              onClick={disabled ? undefined : event => {
                if (event.detail === 0 || !handledPointerClick.current) onOpen(bud.id)
              }}
              onPointerDown={disabled ? undefined : event => {
                if (event.button !== 0 || holdRef.current) return
                handledPointerClick.current = false
                if (holdable) startHold(event, bud.id)
              }}
              onContextMenu={holdable ? event => event.preventDefault() : undefined}
              onPointerMove={holdable ? moveHold : undefined}
              onPointerUp={holdable ? endHold : undefined}
              onPointerCancel={holdable ? leaveHold : undefined}
              onLostPointerCapture={holdable ? lostHold : undefined}
              onKeyDown={(e: KeyboardEvent<HTMLDivElement>) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault()
                  if (!disabled) onOpen(bud.id)
                }
              }}
            >
              {!small && <BubbleDurationArc minutes={bud.minutes} elapsedMs={elapsedMs} color={palette.arc} />}
              {position?.hitCell && <span aria-hidden="true" className="tg-bubble-hit" style={{ clipPath: position.hitCell }} />}
              {!compact && bud.subject === 'life' && !bud.crown && <LifeBubbleWings />}
              {!compact && bud.crown && (
                <span className="tg-bubble-crown" aria-hidden="true">
                  <BubbleTaskIcon subject={bud.subject} crown size={28} />
                </span>
              )}
              {saving && (
                <svg className="tg-bubble-saving-ring" viewBox="0 0 100 100" aria-hidden="true">
                  <g fill="var(--amber-5)" stroke="var(--amber-11)" strokeWidth="1.5">
                    <circle cx="50" cy="4" r="4" />
                    <circle cx="90" cy="73" r="3" />
                    <circle cx="10" cy="73" r="3" />
                  </g>
                </svg>
              )}
              {countdown && (
                <RunningTimer minutes={bud.minutes} elapsedMs={elapsedMs} color={meta.color} />
              )}
              {holdRing?.id === bud.id && <HoldRing progress={holdRing.progress} color={meta.color} />}
              {!compact && bud.makeupDate && (
                <>
                  <svg className="tg-makeup-bow" viewBox="0 0 48 36" aria-hidden="true">
                    <g stroke="currentColor" strokeWidth="2" strokeLinejoin="round">
                      <path fill="var(--amber-5)" d="m20 19-7 14-3-5-6 1 10-14m14 4 7 14 3-5 6 1-10-14" />
                      <path fill="var(--amber-4)" d="M21 13C9 1 2 3 3 13S9 25 21 19m6-6C39 1 46 3 45 13s-6 12-18 6" />
                      <rect x="19" y="11" width="10" height="11" rx="4" fill="var(--amber-7)" />
                    </g>
                  </svg>
                  <span className="tg-makeup-candy" aria-hidden="true">
                    <Badge className="tg-makeup-date" color="amber" variant="solid" radius="full" size="1">
                      {bud.makeupDate.slice(5).replace('-', '/')}
                    </Badge>
                  </span>
                </>
              )}
              {compact ? (
                <span className="tg-bubble-compact-name">
                  {compactName(displayName, diameter)}
                  {countdown && diameter >= 68 && <small className="block tabular-nums">{countdown.time}</small>}
                </span>
              ) : <span className="tg-bubble-in">
                {!bud.crown && (
                  <BubbleTaskIcon subject={bud.subject} className="tg-bubble-subject-icon" />
                )}
                <span className={`mt-0.5 font-extrabold leading-tight ${pending ? 'block whitespace-nowrap' : 'line-clamp-2'} ${small ? 'text-xs text-[#4a3728]' : 'text-[14px] text-[#1e293b]'}`}>
                  {countdown && bud.overdue ? '补做 · ' : ''}{displayName}
                </span>
                {bud.cycleLabel && countdown && !saving && (
                  <span className="block text-[calc(var(--tg-size)*0.1)] leading-none">{bud.cycleLabel}</span>
                )}
                {saving ? (
                  <Badge color="amber" radius="full" mt="1" role="status">正在开花…</Badge>
                ) : countdown ? (
                  <Badge
                    size={{ initial: '1', sm: '2' }}
                    variant="solid"
                    radius="full"
                    color={countdown.overtime ? 'orange' : 'amber'}
                    mt="1"
                  >
                    <span className="whitespace-nowrap">
                      {pause ? '暂停' : countdown.caption}{' '}
                      <strong className="tabular-nums">{countdown.time}</strong>
                    </span>
                  </Badge>
                ) : !small && (status !== 'ready' || bud.cycleLabel) && (
                  <span className="block text-[calc(var(--tg-size)*0.1)] leading-none tracking-wider">{label || '🌸'.repeat(n)}</span>
                )}
              </span>}
            </div>
          </div>
        )
      })}
    </>
  )
}
