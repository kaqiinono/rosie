'use client'

import { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from 'react'
import { StickerCard } from '@rosie/ui'
import { Button } from '@rosie/ui/themes'
import { headTarget, type Outfit } from './Outfit'
import { isDecorated } from './decorations'
import { TouchPortrait, type HeadMotion } from './TouchPortrait'
import { TouchArt, TouchMeadow } from './TouchArt'
import { pickLine, touchProfiles, type TouchSign } from './touchProfiles'
import type { PetId, Stage } from './growth'
import './pet-touch.css'

type Props = { id: PetId; stage: Stage; nick: string; outfit?: Outfit; reduce?: boolean }
type Point = { x: number; y: number }
type Gesture = {
  pointer: number
  start: Point
  last: Point
  travel: number
  trail: number
  dragging: boolean
  held: boolean
  timer: ReturnType<typeof setTimeout>
}
type Spark = Point & { key: number; sign: TouchSign; dx: number; dy: number; delay: number }
const capacity = 5
const clamp = (n: number) => Math.max(0, Math.min(1, n))

function position(event: PointerEvent<HTMLButtonElement>): Point {
  const box = event.currentTarget.getBoundingClientRect()
  return { x: clamp((event.clientX - box.left) / box.width), y: clamp((event.clientY - box.top) / box.height) }
}

export function PetTouch(props: Props) {
  return <TouchSession key={props.id + '/' + props.stage} {...props} />
}

function TouchSession({ id, stage, nick, outfit, reduce }: Props) {
  const profile = touchProfiles[id]
  const head = headTarget(id, stage, outfit)
  const side = head.x < .5 ? -1 : 1
  const ear = {
    x: Math.max(.08, Math.min(.92, head.x + side * head.radius * .96)),
    y: Math.max(.09, head.y - head.radius * .68),
  }
  const [line, setLine] = useState('来，摸摸我的头吧！')
  const [hearts, setHearts] = useState(0)
  const [sparks, setSparks] = useState<Spark[]>([])
  const [contact, setContact] = useState<'rest' | 'touch' | 'hug'>('rest')
  const [headReply, setHeadReply] = useState(0)
  const gesture = useRef<Gesture | null>(null)
  const motion = useRef<HeadMotion | null>(null)
  const fingertip = useRef<HTMLSpanElement>(null)
  const lastReply = useRef(-Infinity)
  const lastTap = useRef(-Infinity)
  const lastStroke = useRef(-Infinity)
  const previous = useRef('')
  const nextKey = useRef(0)
  const meter = useRef({ hearts: 0, celebrateUntil: 0 })

  useEffect(() => () => {
    if (gesture.current) clearTimeout(gesture.current.timer)
  }, [])

  function still() {
    return reduce || window.matchMedia('(prefers-reduced-motion: reduce)').matches
  }

  function onHead(point: Point) {
    return Math.hypot(point.x - head.x, point.y - head.y) <= head.radius
  }

  function respondAtHead() {
    const now = performance.now()
    if (now - lastReply.current < 680 || still()) return
    lastReply.current = now
    setHeadReply(n => n + 1)
  }

  function followFinger(point: Point) {
    const el = fingertip.current
    if (!el) return
    el.style.left = point.x * 100 + '%'
    el.style.top = point.y * 100 + '%'
    if (onHead(point) && !still()) {
      motion.current?.follow((point.x - head.x) / head.radius, (point.y - head.y) / head.radius)
      respondAtHead()
    } else {
      motion.current?.release()
    }
  }

  function scatter(point: Point, count: number, party = false) {
    if (still()) return
    const added = Array.from({ length: count }, (_, index): Spark => {
      const key = ++nextKey.current
      const origin = party && index % 2 ? ear : point
      const spread = party ? 42 : 18
      return {
        ...origin, key, sign: index === 0 || index % 3 === 0 ? 'heart' : profile.signs[key % 2],
        dx: (Math.random() * 2 - 1) * spread,
        dy: -(party ? 52 : 32) - Math.random() * 20,
        delay: index * (party ? 75 : 90),
      }
    })
    setSparks(old => [...old, ...added].slice(-14))
  }

  function reactToTouch(point: Point, kind: 'tap' | 'stroke' | 'hold') {
    const now = performance.now()
    const score = meter.current
    if (now < score.celebrateUntil) return
    const rapid = kind === 'tap' && now - lastTap.current < 370
    const continuing = kind === 'stroke' && now - lastStroke.current < 800
    lastStroke.current = kind === 'stroke' ? now : -Infinity
    lastTap.current = kind === 'tap' ? now : -Infinity
    score.hearts = score.hearts % capacity + 1
    setHearts(score.hearts)
    const full = score.hearts === capacity
    if (full) score.celebrateUntil = now + 1150
    // A long stroke can fill several hearts. Keep the line readable until the celebration.
    if (continuing && !full) {
      scatter(point, 1)
      return
    }

    const choices = rapid ? ['嘿嘿，好痒呀！', '有点害羞啦！'] :
      onHead(point) ? [...profile.touch, '嗯，就是这里！'] : profile.touch
    const message = full ? profile.joy : kind === 'hold' ? profile.hug : pickLine(choices, previous.current)
    previous.current = message
    setLine(message)
    if (full || kind === 'hold' || onHead(point)) respondAtHead()
    scatter(point, full ? 7 : rapid ? 1 : 2, full)
  }

  function start(event: PointerEvent<HTMLButtonElement>) {
    if (event.button !== 0 || !event.isPrimary || gesture.current) return
    const point = position(event)
    event.currentTarget.setPointerCapture?.(event.pointerId)
    setContact('touch')
    followFinger(point)
    const timer = setTimeout(() => {
      const active = gesture.current
      if (!active || active.dragging) return
      active.held = true
      setContact('hug')
      reactToTouch(active.last, 'hold')
    }, 500)
    gesture.current = {
      pointer: event.pointerId, start: point, last: point, travel: 0, trail: 0, held: false, dragging: false, timer,
    }
  }

  function move(event: PointerEvent<HTMLButtonElement>) {
    const active = gesture.current
    if (!active || active.pointer !== event.pointerId) return
    const point = position(event)
    const distance = Math.hypot(point.x - active.last.x, point.y - active.last.y)
    active.last = point
    followFinger(point)
    if (!active.dragging) {
      if (Math.hypot(point.x - active.start.x, point.y - active.start.y) < .04) return
      clearTimeout(active.timer)
      active.dragging = true
      setContact('touch')
      if (!active.held) reactToTouch(point, 'stroke')
      return
    }
    active.travel += distance
    active.trail += distance
    if (active.travel >= .55) {
      active.travel = 0
      active.trail = 0
      reactToTouch(point, 'stroke')
    } else if (active.trail >= .16 && performance.now() >= meter.current.celebrateUntil) {
      active.trail = 0
      scatter(point, 1)
    }
  }

  function end(event: PointerEvent<HTMLButtonElement>) {
    const active = gesture.current
    if (!active || active.pointer !== event.pointerId) return
    clearTimeout(active.timer)
    gesture.current = null
    motion.current?.release()
    setContact('rest')
    if (event.type === 'pointerup' && !active.dragging && !active.held) reactToTouch(active.last, 'tap')
  }

  return (
    <StickerCard tone={profile.tone} size="sm" className="pet-touch grid justify-items-center gap-2 overflow-hidden text-center"
      data-reduce={!!reduce}>
      <div role="status" className="pet-touch-line text-base font-bold text-text-primary">
        <span>{line}</span>
      </div>
      <div className="relative grid w-full place-items-center">
        {!isDecorated(outfit) && <TouchMeadow />}
        <Button type="button" variant="ghost" className="pet-touch-zone" aria-label={'摸摸' + nick}
          onPointerDown={start} onPointerMove={move} onPointerUp={end} onPointerCancel={end}
          onLostPointerCapture={end} onContextMenu={event => event.preventDefault()}
          onClick={event => {
            if (event.detail !== 0) return
            if (!still()) {
              motion.current?.follow(0, 0)
              motion.current?.release()
            }
            reactToTouch(head, 'tap')
          }}>
          <span className="pet-touch-body">
            <TouchPortrait id={id} stage={stage} outfit={outfit} motionRef={motion} />
          </span>
          <span ref={fingertip} className="pet-touch-contact" data-contact={contact} aria-hidden="true">
            <svg viewBox="0 0 56 56" fill="none" strokeLinecap="round">
              <path d="M10 14Q1 28 10 42M46 14Q55 28 46 42" stroke="white" strokeWidth="5" />
              <path d="M10 14Q1 28 10 42M46 14Q55 28 46 42" stroke="#ed8494" strokeWidth="2.5" />
            </svg>
          </span>
          {headReply > 0 && (
            <svg key={headReply} className="pet-touch-reply" aria-hidden="true" viewBox="0 0 40 40"
              style={{ left: ear.x * 100 + '%', top: ear.y * 100 + '%' }}>
              <g transform={side < 0 ? 'translate(40 0) scale(-1 1)' : undefined} fill="none" strokeLinecap="round">
                <path d="M9 18Q14 13 13 5M18 24Q26 21 29 13M21 32Q29 33 35 29" stroke="white" strokeWidth="7" />
                <path d="M9 18Q14 13 13 5M18 24Q26 21 29 13M21 32Q29 33 35 29" stroke="#df8426" strokeWidth="3.5" />
              </g>
            </svg>
          )}
          {sparks.map(spark => (
            <span key={spark.key} className="pet-touch-spark" aria-hidden="true" style={{
              left: spark.x * 100 + '%', top: spark.y * 100 + '%',
              '--dx': spark.dx + 'px', '--dy': spark.dy + 'px', animationDelay: spark.delay + 'ms',
            } as CSSProperties}>
              <TouchArt sign={spark.sign} size={spark.key % 2 ? 16 : 20}
                color={id === 'unicorn' ? ['#e4a2ff', '#ffc752', '#78d3ff'][spark.key % 3] : undefined} />
            </span>
          ))}
        </Button>
      </div>
      <div className="flex items-center justify-center gap-2 pt-1" role="img" aria-label={`开心值 ${hearts} / 5`}>
        <strong className="text-sm text-text-primary">开心值</strong>
        {Array.from({ length: capacity }, (_, i) =>
          <span key={i} className="pet-touch-heart" data-filled={i < hearts}>
            <TouchArt sign="heart" size={25} empty={i >= hearts} />
          </span>)}
      </div>
      <p className="pet-touch-hint text-sm font-bold text-text-secondary">
        {hearts === capacity ? '开心满满！再摸摸，收集下一轮爱心吧' : '轻点摸摸头，左右滑一滑，长按抱一抱'}
      </p>
    </StickerCard>
  )
}
