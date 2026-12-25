'use client'

import Image from 'next/image'
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { RotateCw, StickerCard } from '@rosie/ui'
import { Badge, Button } from '@rosie/ui/themes'
import { AwakeningEmblem, GuardianCrest, themes } from './AwakeningArt'
import { awakeningSeconds, prepareAwakening } from './awakeningIdle'
import { createAwakeningRenderer } from './awakeningRenderer'
import { spiritById } from './catalog'
import { evolutionMessages } from './evolutionMessages'
import { progressFor, type PetId, type Stage } from './growth'
import { asset } from './media'
import type { EvolutionEvent } from './SpiritEvolution'
import './awakening.css'

type Props = {
  event: EvolutionEvent
  nick?: string
  reduce: boolean
  finish: () => void
  finishText?: string
  actions?: ReactNode
  result?: ReactNode
  next?: (level: Stage) => void
}

// Static portraits also cover loading, reduced motion and the CSS fallback.
function Form({ id, stage, ready, incoming }: {
  id: PetId; stage: Stage; incoming?: boolean; ready: (image: HTMLImageElement) => void
}) {
  const [index, setIndex] = useState(0)
  const media = asset(id, stage)
  const pictures = [media.art, media.still, media.thumb]
  const [x, y, w, h] = spiritById(id).stages[stage - 1].artBox
  return <div className={incoming ? 'awakening-next' : 'awakening-first'} style={{
    position: 'absolute', left: (x - w / 2) + '%', top: (y - h / 2) + '%', width: w + '%', height: h + '%',
  }}>
    {index < pictures.length ? <Image src={pictures[index]} unoptimized fill alt="" loading="eager"
      className="object-contain"
      onLoad={e => ready(e.currentTarget)} onError={() => setIndex(index + 1)} /> :
      <span className="absolute inset-0 grid place-items-center">暂时看不到这段动画</span>}
  </div>
}

export function SpiritAwakening(props: Props) {
  const { event } = props
  return <Sequence key={event.id + '/' + event.pet + '/' + event.before + '/' + event.after} {...props} />
}

function Sequence({ event, nick, reduce, finish, finishText, actions, result, next }: Props) {
  const pet = spiritById(event.pet)
  const name = nick || pet.nick
  const from = progressFor(event.before).stage
  const to = progressFor(event.after).stage
  const restored = event.reason === 'restore'
  const guardian = to === 8 && !restored
  const [systemQuiet, setSystemQuiet] = useState(() =>
    typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  const quiet = reduce || systemQuiet
  const [hidden, setHidden] = useState(() => typeof document !== 'undefined' && document.hidden)
  const [before, setBefore] = useState<HTMLImageElement>()
  const [after, setAfter] = useState<HTMLImageElement>()
  const [skyReady, setSkyReady] = useState(false)
  const [engine, setEngine] = useState<'waiting' | 'particles' | 'fade'>('waiting')
  const canvas = useRef<HTMLCanvasElement>(null)
  const stage = useRef<HTMLDivElement>(null)
  const opening = useRef<HTMLVideoElement>(null)
  const arrival = useRef<HTMLVideoElement>(null)
  const track = useRef<HTMLDivElement>(null)
  const motion = useRef<ReturnType<typeof prepareAwakening> | null>(null)
  const [finished, setFinished] = useState(false)
  const done = quiet || finished
  const running = !done && skyReady && engine !== 'waiting'
  const theme = themes[event.pet]

  useEffect(() => {
    const pref = window.matchMedia('(prefers-reduced-motion: reduce)')
    const stop = () => { if (pref.matches) setSystemQuiet(true) }
    const visibility = () => setHidden(document.hidden)
    pref.addEventListener('change', stop)
    document.addEventListener('visibilitychange', visibility)
    return () => {
      pref.removeEventListener('change', stop)
      document.removeEventListener('visibilitychange', visibility)
    }
  }, [])

  useEffect(() => {
    const surface = canvas.current
    const host = stage.current, first = opening.current, last = arrival.current
    if (!surface || !host || !first || !last || !before || !after || quiet) return
    let scene: ReturnType<typeof createAwakeningRenderer> | undefined
    const fallback = () => {
      motion.current?.dispose()
      motion.current = null
      setEngine('fade')
    }
    surface.addEventListener('webglcontextlost', fallback)
    const init = requestAnimationFrame(() => {
      try {
        scene = createAwakeningRenderer(surface, event.pet,
          { image: before, box: pet.stages[from - 1].artBox },
          { image: after, box: pet.stages[to - 1].artBox }, theme)
        scene.draw(0)
        motion.current = prepareAwakening(host, first, last, scene.draw)
        setEngine('particles')
      } catch { fallback() }
    })
    return () => {
      cancelAnimationFrame(init)
      surface.removeEventListener('webglcontextlost', fallback)
      motion.current?.dispose()
      motion.current = null
      scene?.dispose()
    }
  }, [after, before, event.pet, from, pet, quiet, theme, to])

  useLayoutEffect(() => {
    const playback = motion.current
    if (quiet || (!running && !done) || engine !== 'particles' || !playback) return
    // Native playback continues after the ceremony without a per-frame canvas copy.
    if (done) {
      playback.draw(awakeningSeconds, hidden)
      return
    }
    const clock = track.current?.getAnimations?.()[0]
    let frame = 0
    const draw = () => {
      const t = clock?.effect?.getComputedTiming().progress
      if (t == null) {
        playback.dispose()
        motion.current = null
        setEngine('fade')
        return
      }
      playback.draw(t * awakeningSeconds, hidden)
      if (!hidden) frame = requestAnimationFrame(draw)
    }
    draw()
    return () => cancelAnimationFrame(frame)
  }, [done, engine, hidden, quiet, running])

  useEffect(() => {
    if (hidden || done || running) return
    const timer = setTimeout(() => setFinished(true), 8000)
    return () => clearTimeout(timer)
  }, [done, hidden, running])

  return (
    <div className="spirit-awakening grid min-w-0 gap-3 text-center"
      style={{ '--awakening-time': awakeningSeconds + 's' } as CSSProperties}
      data-state={done ? 'result' : running ? 'playing' : 'loading'} data-engine={quiet ? 'fade' : engine} data-paused={hidden}>
      <StickerCard size="none" tone="sky" elevation="flat" className="relative aspect-video overflow-hidden">
        <div ref={stage} aria-hidden="true" className="absolute inset-0">
          <Image src="/pets/spirits/awakening-sky.png" alt="" fill unoptimized loading="eager"
            className="object-cover" onLoad={() => setSkyReady(true)} onError={() => setSkyReady(true)} />
          {!quiet && <Form id={event.pet} stage={from} ready={setBefore} />}
          <Form id={event.pet} stage={to} incoming ready={setAfter} />
          {!quiet && <>
            <video ref={opening} src={asset(event.pet, from).video} muted playsInline preload="auto"
              className="awakening-opening pointer-events-none absolute inset-0 size-full object-fill" />
            <video ref={arrival} src={asset(event.pet, to).video} muted playsInline loop preload="auto"
              className="awakening-arrival-video pointer-events-none absolute inset-0 size-full object-fill" />
            <canvas ref={canvas} className="awakening-surface absolute inset-0 size-full" />
          </>}
          {guardian && <GuardianCrest />}
        </div>
      </StickerCard>

      <div className="flex items-center gap-3" aria-label={`从 Lv.${from} 到 Lv.${to}`}>
        <Badge color="gray" size="2">Lv.{from}</Badge>
        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-amber-100">
          <div ref={track} className="awakening-track size-full rounded-full" style={{ backgroundColor: theme.ink }}
            onAnimationEnd={() => setFinished(true)} />
        </div>
        <Badge color={guardian ? 'amber' : 'teal'} size="2">Lv.{to}</Badge>
      </div>

      <div className="grid items-center" role="status" aria-atomic="true">
        <div className="awakening-intro col-start-1 row-start-1 grid gap-1" aria-hidden={done}>
          <strong className="flex items-center justify-center gap-2 text-xl wrap-anywhere">
            <AwakeningEmblem id={event.pet} />{name} · {theme.name}
          </strong>
          <p className="text-text-secondary text-base">
            {running ? pet.stages[from - 1].name + (restored ? ' · 正在恢复形态' : ' · 灵气汇聚中') : '正在准备新形态…'}
          </p>
        </div>
        <div className="awakening-caption col-start-1 row-start-1 grid gap-1" aria-hidden={!done}>
          <strong className="text-xl">
            {restored ? '恢复形态' : guardian ? '守护神觉醒' : '进化成功'} · {pet.stages[to - 1].name}
          </strong>
          <p className="text-base font-bold wrap-anywhere">{name}说「{evolutionMessages[event.pet][to - 2]}」</p>
          {result}
        </div>
      </div>
      <div className="flex min-h-12 flex-wrap items-center justify-center gap-2">
        {done ? <>
          {actions}
          {!quiet && <Button variant="soft" color="gray" onClick={() => setFinished(false)}>
            <RotateCw size={15} aria-hidden />再看一次
          </Button>}
          {next && to < 8 && <Button variant="soft" color="teal" onClick={() => next(to)}>下一阶</Button>}
          <Button color="teal" onClick={finish}>{finishText ?? '完成'}</Button>
        </> : <Button variant="soft" color="gray" onClick={() => setFinished(true)}>跳过动画</Button>}
      </div>
      {!result && event.gain != null && event.gain > 0 && <span className="text-text-secondary text-sm">
        本次成长 +{event.gain} EXP
      </span>}
    </div>
  )
}
