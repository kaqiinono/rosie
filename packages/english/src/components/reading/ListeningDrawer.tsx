'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { useBaiduMediaError } from '@rosie/core'
import { Button, Switch } from '@rosie/ui/themes'
import type { PlayableListeningClip } from '../../utils/listening-clips'
import ListeningClipPicker from './ListeningClipPicker'
import ListeningClipText from './ListeningClipText'

// Keep three seconds of the recorded writing pause after the first reading.
const SINGLE_READ_WAIT_SECONDS = 3
const CLIP_GAP_MS = 1000

type Props = {
  panelOpen?: boolean
  clips: PlayableListeningClip[]
  onMissingSource: (url: string) => void
  index: number
  replayRequest: number
  onLoadingClipChange: (index: number | null) => void
  select: (index: number) => void
  collapsed: boolean
  setCollapsed: (collapsed: boolean) => void
  paused: boolean
  setPaused: (paused: boolean) => void
  selected: number[]
  setSelected: (indices: number[]) => void
  largeText: boolean
  close: () => void
}

export default function ListeningDrawer({
  panelOpen = true,
  onMissingSource,
  clips,
  index,
  replayRequest,
  onLoadingClipChange,
  select,
  close,
  collapsed,
  setCollapsed,
  paused,
  setPaused,
  selected,
  setSelected,
  largeText,
}: Props) {
  const [choosing, setChoosing] = useState(false)
  const pickerButton = useRef<HTMLButtonElement>(null)
  const [single, setSingle] = useState(true)
  const playSingleRead = panelOpen && single
  const [loop, setLoop] = useState(false)
  const [translate, setTranslate] = useState(true)
  const [attempt, setAttempt] = useState(0)
  const [failedToken, setFailedToken] = useState('')
  const [finishedToken, setFinishedToken] = useState('')
  const audio = useRef<HTMLAudioElement>(null)
  const [loading, setLoading] = useState(false)
  const reportLoading = useCallback((pending: boolean) => {
    setLoading(pending)
    onLoadingClipChange(pending ? index : null)
  }, [index, onLoadingClipChange])
  const previousPlayback = useRef({ key: '', replayRequest })
  const clip = clips[index]
  const [startedClip, setStartedClip] = useState('')
  const start = clip.narrationRange?.[0] ?? (playSingleRead ? clip.singleRead[0] : 0)
  const end = clip.narrationRange?.[1] ?? (playSingleRead ? clip.singleRead[1] + SINGLE_READ_WAIT_SECONDS : Infinity)
  const currentKey = `${clip.target}|${clip.sourceUrl}|${start}|${end}`
  const missing = useCallback(() => onMissingSource(clip.sourceUrl), [onMissingSource, clip.sourceUrl])
  // Finished/failed markers are tokens of the playback inputs: any input change
  // invalidates them, replacing the reset-on-effect-change pattern.
  const playToken = `${currentKey}|${index}|${attempt}|${paused}|${replayRequest}`
  const mediaError = useBaiduMediaError(audio, currentKey, missing)
  const multiple = selected.length > 1
  const position = selected.indexOf(index)
  const nextIndex = multiple ? selected[(position + 1) % selected.length] : index + 1
  const previousIndex = multiple
    ? selected[(position + selected.length - 1) % selected.length]
    : index - 1

  useEffect(() => {
    if (paused || !multiple || finishedToken !== playToken) return
    const timer = window.setTimeout(() => select(nextIndex), CLIP_GAP_MS)
    return () => window.clearTimeout(timer)
  }, [paused, multiple, finishedToken, playToken, nextIndex, select])

  useEffect(() => {
    const el = audio.current
    if (!el) return
    const previous = previousPlayback.current
    const restart = previous.key !== currentKey || previous.replayRequest !== replayRequest
    previousPlayback.current = { key: currentKey, replayRequest }
    if (paused) {
      el.pause()
      if (restart) el.currentTime = start
      return
    }

    let active = true
    let finished = false
    let timer: number | undefined
    const clearTimer = () => window.clearTimeout(timer)
    const fail = () => {
      if (active && !finished) {
        setFailedToken(playToken)
        reportLoading(false)
      }
    }
    const play = () => { void el.play().catch(fail) }
    const finish = () => {
      if (finished || !active) return
      finished = true
      clearTimer()
      el.pause()
      el.currentTime = start
      if (multiple) setFinishedToken(playToken)
      else if (loop) {
        finished = false
        play()
      } else setPaused(true)
    }
    const scheduleEnd = () => {
      clearTimer()
      if (!active || finished || el.paused || el.seeking || !Number.isFinite(end)) return
      const remaining = (end - el.currentTime) / el.playbackRate
      if (remaining <= 0.01) finish()
      else timer = window.setTimeout(scheduleEnd, Math.max(10, remaining * 1000))
    }
    const seekStart = () => { el.currentTime = start }
    const waiting = () => { if (!finished && !el.paused && !el.error) reportLoading(true) }
    const playing = () => {
      reportLoading(false)
      scheduleEnd()
    }
    el.addEventListener('loadedmetadata', seekStart)
    el.addEventListener('waiting', waiting)
    el.addEventListener('playing', playing)
    el.addEventListener('seeked', scheduleEnd)
    el.addEventListener('timeupdate', scheduleEnd)
    el.addEventListener('pause', clearTimer)
    el.addEventListener('ended', finish)
    el.addEventListener('error', fail)
    if (el.error) el.load()
    if (restart || el.ended || el.currentTime < start || el.currentTime >= end) seekStart()
    play()
    return () => {
      active = false
      clearTimer()
      el.removeEventListener('loadedmetadata', seekStart)
      el.removeEventListener('waiting', waiting)
      el.removeEventListener('playing', playing)
      el.removeEventListener('seeked', scheduleEnd)
      el.removeEventListener('timeupdate', scheduleEnd)
      el.removeEventListener('pause', clearTimer)
      el.removeEventListener('ended', finish)
      el.removeEventListener('error', fail)
      reportLoading(false)
      el.pause()
    }
  }, [currentKey, paused, replayRequest, playToken, start, end, multiple, loop, setPaused, reportLoading])

  function navigateClip(button: 'previous' | 'next') {
    audio.current?.pause()
    setPaused(true)
    select(button === 'previous' ? previousIndex : nextIndex)
  }

  function changeRange(next: number[]) {
    const media = audio.current
    if (media) {
      media.pause()
      media.currentTime = start
    }
    setPaused(true)
    setSelected(next)
    if (next.length) select(next[0])
  }

  const failed = failedToken === playToken
  const errorMessage = mediaError || '这段音频暂时无法播放，请重试。'
  function togglePlayback() {
    if (paused || failed) {
      setPaused(false)
      setAttempt((value) => value + 1)
    } else {
      audio.current?.pause()
      setPaused(true)
    }
  }

  const [settingsOpen, setSettingsOpen] = useState(false)
  const settingRow = `flex min-h-11 items-center justify-start gap-2 ${largeText ? 'text-base' : 'text-sm'} text-slate-700`

  const panel = panelOpen && (
    <section
      id="reading-listening-drawer"
      aria-label="听记练习"
      className={`border-kid-line shadow-sticker-lg fixed inset-x-3 bottom-[calc(env(safe-area-inset-bottom,0px)_+_0.75rem)] z-50 mx-auto flex max-h-[52dvh] max-w-2xl overflow-y-auto rounded-3xl border-2 bg-stone-50 px-4 text-slate-900 sm:px-6 ${collapsed ? 'flex-wrap items-center gap-3 py-2' : 'flex-col py-4'}`}
    >
      <header
        className={
          collapsed
            ? 'order-1 ml-auto'
            : 'flex shrink-0 flex-wrap items-center justify-between gap-3'
        }
      >
        {!collapsed && (
        <div className={`flex items-center gap-3 font-bold text-slate-900 ${largeText ? 'text-lg' : ''}`}>
            <span>🎧 听记</span>
            <Button
              ref={pickerButton}
              type="button"
              aria-label={`选择听记片段，当前第 ${index + 1} 段`}
              aria-expanded={choosing}
              aria-controls={choosing ? 'listening-clip-options' : undefined}
              variant="ghost"
              color="gray"
              size="2"
              className={`tabular-nums ${largeText ? 'text-lg' : ''}`}
              onClick={() => setChoosing(!choosing)}
            >
              第 {String(index + 1).padStart(2, '0')} / {clips.length} 段
              {multiple && ' · 已选 ' + selected.length}
              <svg
                aria-hidden="true"
                viewBox="0 0 12 8"
                className={`w-3 transition-transform ${choosing ? 'rotate-180' : ''}`}
              >
                <path d="m1 1 5 5 5-5" stroke="currentColor" fill="none" strokeWidth="1.5" />
              </svg>
            </Button>
          </div>
        )}
        <div className={`ml-auto flex items-center gap-3 font-bold text-slate-600 ${largeText ? 'text-base' : 'text-sm'}`}>
          <Button
            type="button"
            aria-expanded={!collapsed}
            aria-controls="listening-clip-text"
            mx="0"
            variant="ghost"
            color="gray"
            size="2"
            className={largeText ? 'text-base' : undefined}
            onClick={() => {
              setChoosing(false)
              setSettingsOpen(false)
              setCollapsed(!collapsed)
            }}
          >
            {collapsed ? '展开' : '收起'}
          </Button>
          <Button
            type="button"
            aria-label="关闭听记"
            mx="0"
            variant="ghost"
            color="gray"
            size="2"
            className={largeText ? 'text-base' : undefined}
            onClick={close}
          >
            关闭
          </Button>
        </div>
      </header>
      {!collapsed && choosing && (
        <ListeningClipPicker id="listening-clip-options" texts={clips.map(({ english }) => english)}
          currentIndex={index} selected={selected} onChange={changeRange} largeText={largeText}
          onDismiss={() => {
            setChoosing(false)
            pickerButton.current?.focus()
          }} />
      )}
      <div
        id="listening-clip-text"
        hidden={collapsed || choosing}
        className="min-h-16 overflow-y-auto py-3 sm:py-4"
      >
        <ListeningClipText english={clip.english} chinese={clip.chinese} showTranslation={translate} largeText={largeText} />
        {failed && <p role="alert">{errorMessage}</p>}
      </div>
      <div
        className={`flex flex-wrap items-center gap-3 ${largeText ? 'text-base' : 'text-sm'} ${collapsed ? 'grow' : 'shrink-0 pt-2'}`}
      >
        <Button
          type="button"
          variant="soft"
          color="gray"
          size="2"
          className={largeText ? 'text-base' : undefined}
          disabled={previousIndex < 0}
          onClick={() => navigateClip('previous')}
        >
          上一段
        </Button>
        <Button
          type="button"
          variant="solid"
          color="orange"
          size="2"
          className={`min-w-16 ${largeText ? 'text-base' : ''}`}
          loading={loading}
          onClick={togglePlayback}
        >
          {paused ? (selected.length ? '播放已选' : '播放') : failed ? '重试' : '暂停'}
        </Button>
        <Button
          type="button"
          variant="soft"
          color="gray"
          size="2"
          className={largeText ? 'text-base' : undefined}
          disabled={nextIndex >= clips.length}
          onClick={() => navigateClip('next')}
        >
          下一段
        </Button>
        <Button
          type="button"
          aria-expanded={settingsOpen}
          aria-controls="listening-settings"
          onClick={() => setSettingsOpen(!settingsOpen)}
          variant="soft"
          color="gray"
          size="2"
          className={`ml-auto ${largeText ? 'text-base' : ''}`}
        >
          设置 {settingsOpen ? '▴' : '▾'}
        </Button>
      </div>
      {settingsOpen && (
        <div
          id="listening-settings"
          role="group"
          aria-label="听记设置"
          className="order-last mt-3 grid w-full shrink-0 grid-cols-1 gap-x-6 rounded-2xl bg-stone-100 px-4 py-1 sm:grid-cols-3"
        >
          <label className={settingRow}>
            显示翻译
            <Switch color="orange" checked={translate} onCheckedChange={setTranslate} />
          </label>
          <label className={settingRow}>
            只听一遍
            <Switch
              color="orange"
              checked={single}
              onCheckedChange={setSingle}
            />
          </label>
          {multiple ? (
            <span className="self-center py-2 text-sm text-slate-600">已启用多段循环</span>
          ) : (
            <label className={settingRow}>
              单段循环
              <Switch color="orange" checked={loop} onCheckedChange={setLoop} />
            </label>
          )}
        </div>
      )}
    </section>
  )

  return (
    <>
      {[index, nextIndex]
        .filter((i, pos) => clips[i] && (pos === 0 || clips[i].sourceUrl !== clip.sourceUrl))
        .map((i) => {
          const active = i === index
          const shouldPreload = (active && panelOpen) || (!paused && (active || startedClip === currentKey))
          return (
            <audio
              key={clips[i].sourceUrl}
              ref={active ? audio : undefined}
              src={clips[i].sourceUrl}
              preload={shouldPreload ? 'auto' : 'none'}
              onPlaying={active ? () => setStartedClip(currentKey) : undefined}
            />
          )
        })}
      {panel}
      {!panelOpen && failed && <p role="alert">{errorMessage}</p>}
    </>
  )
}
