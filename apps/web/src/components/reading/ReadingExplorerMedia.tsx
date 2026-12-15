'use client'

import { useEffect, useState } from 'react'
import Image from 'next/image'
import { Clapperboard, Expand } from 'lucide-react'
import { baiduResponseMessage, probeBaiduMedia, supabase, withAbortTimeout } from '@rosie/core'
import type { ReadingPassage } from '@rosie/english'
import { AppDialog, DarkScope, ImageZoomTarget, LearningIcon, StickerCard } from '@rosie/ui'
import { Button, Spinner } from '@rosie/ui/themes'

type Explorer = NonNullable<ReadingPassage['explorer']>

function useUnitVideo(src: string) {
  const [ready, setReady] = useState(false)
  const [error, setError] = useState('')
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    async function prepare() {
      if (failed) {
        const message = await probeBaiduMedia(src, signal)
        if (!signal.aborted) setError(message ?? '资源暂时无法打开，请重试。')
        return
      }
      const { data } = await supabase.auth.getSession()
      if (signal.aborted) return
      if (!data.session) {
        setError('登录已过期，请重新登录。')
        return
      }
      const token = data.session.access_token
      const response = await withAbortTimeout(signal, 60_000, requestSignal =>
        fetch('/api/baidu/video/session', {
          method: 'POST', credentials: 'same-origin', cache: 'no-store', signal: requestSignal,
          headers: { Authorization: `Bearer ${token}` },
        }),
      )
      if (!response.ok) {
        const message = await baiduResponseMessage(response, '无法连接网盘，请重试。')
        if (!signal.aborted) setError(message)
      } else if (!signal.aborted) setReady(true)
    }
    void prepare().catch(() => {
      if (!signal.aborted) setError('加载失败，请检查网络后重试。')
    })
    return () => controller.abort()
  }, [src, failed, attempt])

  function retry() {
    setReady(false)
    setError('')
    setFailed(false)
    setAttempt(n => n + 1)
  }
  return { ready, failed, error, retry, onError: () => setFailed(true) }
}

function UnitVideo({ explorer }: { explorer: Explorer }) {
  const base = `/api/baidu/video/reading/${encodeURIComponent(explorer.unitKey)}`
  const src = `${base}/video.mp4`
  const { ready, failed, error, retry, onError } = useUnitVideo(src)
  const [captionsFailed, setCaptionsFailed] = useState(false)
  if (error) return (
    <p role="alert" className="flex flex-wrap items-center justify-center gap-2 py-4">
      {error}
      <Button type="button" onClick={retry}>重试</Button>
    </p>
  )
  if (!ready || failed) return (
    <div role="status" className="flex items-center justify-center gap-2 py-4">
      <Spinner /> {failed ? '正在检查视频…' : '正在加载视频…'}
    </div>
  )
  return (
    <>
      <video
        controls playsInline preload="metadata" src={src} aria-label={explorer.videoTitle}
        className="max-h-[70dvh] w-full rounded-xl bg-black"
        onError={event => { if (event.target === event.currentTarget) onError() }}
      >
        <track kind="captions" src={`${base}/en.vtt`} srcLang="en" label="English"
          onLoad={() => setCaptionsFailed(false)} onError={() => setCaptionsFailed(true)} />
      </video>
      <p role="status" className="mt-2 text-sm text-text-secondary">
        {captionsFailed ? '英文字幕加载失败，仍可观看视频。' : '再看一遍时，可以在播放器里打开英文字幕。'}
      </p>
    </>
  )
}

export function ReadingExplorerVideo({ explorer, compact, onOpen }: {
  explorer: Explorer
  compact: boolean
  onOpen: () => void
}) {
  const [open, setOpen] = useState(false)
  return (
    <AppDialog title={explorer.videoTitle} description={`${explorer.theme} · 单元视频`}
      size="preview" mobileFullscreen open={open}
      onOpenChange={next => {
        if (next) onOpen()
        setOpen(next)
      }}
      trigger={
        <Button type="button" variant="outline" color="orange" size={compact ? '1' : '2'}
          aria-label={`单元视频 · ${explorer.videoTitle}`} className="shrink-0">
          <Clapperboard size={17} aria-hidden />
          <span className={compact ? 'hidden sm:inline' : undefined}>单元视频</span>
        </Button>
      }
    >
      {open && <UnitVideo explorer={explorer} />}
    </AppDialog>
  )
}

export function ReadingExplorerFigure({ figure, toolbar, onListen }: {
  figure: NonNullable<Explorer['figure']>
  toolbar?: '1' | '2'
  onListen?: (start: number) => void
}) {
  const [open, setOpen] = useState(false)
  const { src, width, height, alt, startSeconds } = figure
  const image = <Image unoptimized src={src} alt={alt} width={width} height={height}
    className="h-auto w-full" />
  const preview = (
    <AppDialog title="课文图表" open={open} onOpenChange={setOpen} size="preview" mobileFullscreen
      trigger={
        <Button type="button" variant={toolbar ? 'outline' : 'soft'} color="orange" size={toolbar}
          aria-label="查看图表" className="shrink-0">
          <Expand size={16} aria-hidden />
          <span className={toolbar === '1' ? 'hidden sm:inline' : undefined}>查看图表</span>
        </Button>
      }
    >
      <div className="max-h-[75dvh] overflow-auto">
        <div style={{ minWidth: width }}>{image}</div>
      </div>
    </AppDialog>
  )
  if (toolbar) return preview
  return (
    <DarkScope appearance="light">
      <StickerCard as="aside" size="sm" elevation="sm" className="my-4">
        <div className="flex flex-wrap items-center justify-center gap-2">
          {preview}
          {onListen && startSeconds != null && (
            <Button type="button" variant="outline" color="orange" onClick={() => onListen(startSeconds)}>
              <LearningIcon name="listen" />听图表朗读
            </Button>
          )}
        </div>
        <div className="mx-auto mt-3 max-w-2xl">
          <ImageZoomTarget label="放大课文图表" onOpen={() => setOpen(true)}>
            {image}
          </ImageZoomTarget>
        </div>
      </StickerCard>
    </DarkScope>
  )
}
