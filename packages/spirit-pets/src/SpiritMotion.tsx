'use client'

import Image from 'next/image'
import { useEffect, useRef, useState } from 'react'
import { ChevronDown, Eye, Pause, Play, RotateCw, ZoomIn, ZoomOut } from '@rosie/ui'
import { Button, IconButton, LabeledSlider } from '@rosie/ui/themes'
import type { Spirit } from './catalog'
import type { Stage } from './growth'
import { asset } from './media'

type MotionProps = {
  pet: Spirit
  stage: Stage
  suspended: boolean
  playNext?: () => void
}

const FPS = 30

// 素材更新时同一阶的片长可能变化，以浏览器读到的时长为准。
function frameCount(duration: number) {
  return Number.isFinite(duration) ? Math.max(0, Math.round(duration * FPS)) : 0
}

// 每次切换角色或阶段，父层用 key 结束旧的播放实例。只为当前片段挂一个 video。
export function SpiritMotion({ pet, stage, suspended, playNext }: MotionProps) {
  const [wantsPlay, setWantsPlay] = useState<boolean | null>(null)
  const [playing, setPlaying] = useState(false)
  const [failed, setFailed] = useState(false)
  const [retry, setRetry] = useState(0)
  const [zoom, setZoom] = useState(false)
  const [art, setArt] = useState(false)
  const [slow, setSlow] = useState(false)
  const [expanded, setExpanded] = useState(false)
  const [frames, setFrames] = useState(0)
  const [frame, setFrame] = useState(0)
  const video = useRef<HTMLVideoElement>(null)
  const current = pet.stages[stage - 1]
  const { video: clip, poster, art: original } = asset(pet.id, stage)
  const [x, y, w, h] = current.artBox
  const [fx, fy] = current.focus
  const title = `${pet.name} · ${current.name}`
  const canSeek = !art && frames > 1

  useEffect(() => {
    const el = video.current
    if (!el || failed) return
    const less = window.matchMedia('(prefers-reduced-motion: reduce)')
    let live = true
    const sync = () => {
      if (suspended || art || document.hidden || !(wantsPlay ?? !less.matches)) {
        el.pause()
        return
      }
      el.play().catch((err: unknown) => {
        if (live && (!(err instanceof DOMException) || err.name !== 'AbortError'))
          setWantsPlay(false)
      })
    }
    sync()
    document.addEventListener('visibilitychange', sync)
    less.addEventListener('change', sync)
    return () => {
      live = false
      document.removeEventListener('visibilitychange', sync)
      less.removeEventListener('change', sync)
      el.pause()
    }
  }, [wantsPlay, art, suspended, failed, retry, clip])
  useEffect(() => {
    if (video.current) video.current.playbackRate = slow ? 0.5 : 1
  }, [slow, retry, clip])
  const seek = (n: number) => {
    const el = video.current
    if (!el || failed || !canSeek) return
    el.pause()
    setWantsPlay(false)
    const next = Math.max(0, Math.min(frames - 1, n))
    el.currentTime = next / FPS
    setFrame(next)
  }
  const showArt = art || failed
  return (
    <div>
      <div className="relative aspect-video overflow-hidden bg-sky-50">
        <div
          className="absolute inset-0"
          style={
            zoom
              ? { transform: 'scale(1.85)', transformOrigin: fx * 100 + '% ' + fy * 100 + '%' }
              : undefined
          }
        >
          <video
            key={retry}
            ref={video}
            src={clip}
            poster={poster}
            muted
            playsInline
            loop={!playNext}
            preload="metadata"
            aria-label={`${title}，${current.action}`}
            className="h-full w-full object-contain"
            style={{ visibility: showArt ? 'hidden' : 'visible' }}
            onDurationChange={(e) => setFrames(frameCount(e.currentTarget.duration))}
            onPlay={() => setPlaying(true)}
            onPause={() => setPlaying(false)}
            onEnded={() => {
              setPlaying(false)
              if (!suspended && !art && !document.hidden) playNext?.()
            }}
            onTimeUpdate={({ currentTarget }) => {
              const count = frameCount(currentTarget.duration)
              if (!count) return
              setFrames(count)
              setFrame(Math.min(count - 1, Math.round(currentTarget.currentTime * FPS)))
            }}
            onError={() => {
              setFailed(true)
              setPlaying(false)
            }}
          />
          {showArt && (
            <div
              className="absolute"
              style={{
                left: x + '%',
                top: y + '%',
                width: w + '%',
                height: h + '%',
                transform: 'translate(-50%, -50%)',
              }}
            >
              <Image
                unoptimized
                fill
                src={original}
                alt={`${title}原画`}
                className="object-contain"
              />
            </div>
          )}
        </div>
      </div>
      {failed ? (
        <div className="flex flex-wrap items-center justify-between gap-2 p-3" role="status">
          视频暂时无法播放，先看原画。
          <Button
            variant="soft"
            onClick={() => {
              setRetry(retry + 1)
              setFailed(false)
              setArt(false)
              setWantsPlay(true)
              setFrame(0)
              setFrames(0)
            }}
          >
            <RotateCw size={16} />
            重新播放
          </Button>
        </div>
      ) : (
        <div className="space-y-3 px-3 py-3 sm:px-5">
          <div className="flex items-center gap-2 sm:gap-3">
            <IconButton
              size="3"
              radius="full"
              aria-label={playing ? '暂停' : '播放'}
              onClick={() => {
                setArt(false)
                setWantsPlay(!playing)
              }}
            >
              {playing ? <Pause size={18} /> : <Play size={18} />}
            </IconButton>
            <div className="min-w-0 flex-1">
              <LabeledSlider
                size="2"
                aria-label="当前帧"
                aria-valuetext={frames ? `第 ${frame + 1} 帧，共 ${frames} 帧` : '正在读取动画'}
                min={0}
                max={Math.max(1, frames - 1)}
                step={1}
                value={[frame]}
                disabled={!canSeek}
                onValueChange={(v) => seek(v[0])}
              />
            </div>
            <Button
              size="2"
              variant={art ? 'solid' : 'soft'}
              aria-pressed={art}
              onClick={() => setArt(!art)}
            >
              <Eye size={15} className="hidden sm:block" />
              {art ? '看动效' : '看原画'}
            </Button>
            <IconButton
              size="2"
              variant="soft"
              color="gray"
              aria-label={expanded ? '收起播放工具' : '展开播放工具'}
              aria-expanded={expanded}
              onClick={() => setExpanded(!expanded)}
            >
              <ChevronDown size={18} className={expanded ? 'rotate-180' : undefined} />
            </IconButton>
          </div>
          {expanded && (
            <div className="flex flex-wrap items-center gap-2">
              <Button
                size="2"
                variant={zoom ? 'solid' : 'soft'}
                aria-pressed={zoom}
                onClick={() => setZoom(!zoom)}
              >
                {zoom ? <ZoomOut size={16} /> : <ZoomIn size={16} />}
                {zoom ? '还原' : '放大'}
              </Button>
              <Button
                size="2"
                disabled={art}
                variant={slow ? 'solid' : 'soft'}
                aria-pressed={slow}
                onClick={() => setSlow(!slow)}
              >
                {slow ? '半速中' : '半速'}
              </Button>
              <div className="ml-auto flex items-center gap-2">
                <IconButton
                  aria-label="上一帧"
                  disabled={!canSeek || frame === 0}
                  variant="soft"
                  onClick={() => seek(frame - 1)}
                >
                  −1
                </IconButton>
                <span className="text-text-secondary text-xs font-bold tabular-nums">
                  {frames ? `${frame + 1} / ${frames} 帧` : '加载中'}
                </span>
                <IconButton
                  aria-label="下一帧"
                  disabled={!canSeek || frame >= frames - 1}
                  variant="soft"
                  onClick={() => seek(frame + 1)}
                >
                  +1
                </IconButton>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
