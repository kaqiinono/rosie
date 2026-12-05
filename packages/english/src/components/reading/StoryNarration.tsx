'use client'

import { useCallback, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import { PlayerDock, usePlaylistPlayer } from '@rosie/player'
import { ChevronDown, LearningIcon, ListMusic, Pause, Play, RotateCw, StickerCard, Target } from '@rosie/ui'
import { useAuth, useBaiduMediaError } from '@rosie/core'
import { Button, IconButton, Select } from '@rosie/ui/themes'
import { useBaiduReadingAudio } from '../../hooks/useBaiduReadingAudio'
import { audioAlignmentUrl, lessonAudioUrl } from '../../utils/reading-audio-types'
import type { StoryChapter, StoryVolume } from '../../utils/story-types'
import { storyNarrationTracks } from '../../utils/story-narration-tracks'

const toolbarButtonSize = 'min-h-9 min-w-9 [@media(pointer:coarse)]:min-h-11 [@media(pointer:coarse)]:min-w-11'
const playbackRates = ['0.75', '1', '1.25', '1.5', '2']

type NarrationActions = {
  onEnterListening?: () => void
  onToggleRecording: () => void
  recordingOpen: boolean
  recordingBusy: boolean
  resumeRef: RefObject<((startAt?: number) => void) | null>
}

function NarrationError({ host, message }: { host: HTMLDivElement | null; message: string }) {
  return host && createPortal(<p role="alert" className="text-sm font-bold text-rose-700">{message}</p>, host)
}

function NarrationTrack({ src, timeline, label, startTime, endTime, errorHost, playerHost, beforePlayback, listeningOpen,
  onActiveSentenceChange, getReadingSentenceId, onEnterListening, onToggleRecording, recordingOpen, recordingBusy, resumeRef }: {
  src: string; timeline: string; label: string; errorHost: HTMLDivElement | null; playerHost: HTMLDivElement
  startTime: number; endTime: number
  beforePlayback: () => void; listeningOpen: boolean
  onActiveSentenceChange: (id: string | null) => void
  getReadingSentenceId: () => string | null
} & NarrationActions) {
  const player = usePlaylistPlayer()
  const { audioRef, stop } = player
  const playRequest = useRef(0)
  const timingTrack = useRef<HTMLTrackElement | null>(null)
  const minimizeButton = useRef<HTMLButtonElement>(null)
  const expandButton = useRef<HTMLButtonElement>(null)
  const restorePlayerFocus = useRef(false)
  const playbackError = useBaiduMediaError(audioRef)
  const [loading, setLoading] = useState(false)
  const activeTrack = player.current?.url === src
  const playing = activeTrack && player.isPlaying && !player.isPaused
  const [noTiming, setNoTiming] = useState(false)
  const [failed, setFailed] = useState(false)
  const [minimized, setMinimized] = useState(false)
  const [playbackRate, setPlaybackRate] = useState('1')
  const [seekMessage, setSeekMessage] = useState('')

  useLayoutEffect(() => {
    const media = audioRef.current
    if (!media) return
    media.defaultPlaybackRate = Number(playbackRate)
    media.playbackRate = Number(playbackRate)
  }, [audioRef, playbackRate])

  const cancelPendingPlayback = useCallback(() => {
    playRequest.current += 1
    setLoading(false)
  }, [])

  useLayoutEffect(() => {
    if (!listeningOpen) return
    stop()
    cancelPendingPlayback()
  }, [cancelPendingPlayback, listeningOpen, stop])

  useLayoutEffect(() => {
    const media = audioRef.current
    return () => {
      playRequest.current += 1
      media?.pause()
      media?.removeAttribute('src')
    }
  }, [audioRef, playerHost])

  useEffect(() => {
    const media = audioRef.current
    if (!media || !activeTrack || listeningOpen) return
    const track = document.createElement('track')
    track.kind = 'metadata'
    track.src = timeline
    const cues = track.track
    let active: HTMLElement | null = null
    const sync = () => {
      if (media.paused || media.ended) return
      const cue = cues?.activeCues?.[0]
      const candidate = cue ? document.getElementById(cue.id) : null
      const next = candidate?.hasAttribute('data-story-sentence') ? candidate : null
      if (next === active) return
      active?.removeAttribute('data-story-speaking')
      active = next
      if (active) {
        onActiveSentenceChange(active.id)
        active.setAttribute('data-story-speaking', '')
      }
    }
    function clearHighlight() {
      active?.removeAttribute('data-story-speaking')
      active = null
      onActiveSentenceChange(null)
    }
    track.onload = () => {
      setNoTiming(false)
      sync()
    }
    track.onerror = () => setNoTiming(true)
    media.appendChild(track)
    timingTrack.current = track
    cues.mode = 'hidden'
    cues.addEventListener('cuechange', sync)
    media.addEventListener('play', sync)
    media.addEventListener('pause', clearHighlight)
    media.addEventListener('ended', clearHighlight)
    sync()
    return () => {
      cues.removeEventListener('cuechange', sync)
      media.removeEventListener('play', sync)
      media.removeEventListener('pause', clearHighlight)
      media.removeEventListener('ended', clearHighlight)
      timingTrack.current = null
      track.onload = null
      track.onerror = null
      track.remove()
      clearHighlight()
    }
  }, [activeTrack, audioRef, listeningOpen, onActiveSentenceChange, timeline])

  useLayoutEffect(() => {
    if (!restorePlayerFocus.current) return
    restorePlayerFocus.current = false
    const button = minimized ? expandButton.current : minimizeButton.current
    button?.focus({ preventScroll: true })
  }, [minimized])

  function changePlayerSize(next: boolean) {
    restorePlayerFocus.current = true
    setMinimized(next)
  }

  async function startPlayback(startAt?: number) {
    beforePlayback()
    const request = ++playRequest.current
    setLoading(true)
    setFailed(false)
    setSeekMessage('')
    try {
      await player.playWhenReady({ url: src, label, refLink: null, mediaType: 'audio', source: null }, startAt)
    } catch (error) {
      if (playRequest.current === request && !(error instanceof DOMException && error.name === 'AbortError')) {
        if (startAt === undefined || !activeTrack) setFailed(true)
        else setSeekMessage('朗读未能开始，请重试。')
      }
    } finally {
      if (playRequest.current === request) setLoading(false)
    }
  }

  useImperativeHandle(resumeRef, () => (startAt?: number) => {
    setMinimized(false)
    void startPlayback(startAt !== undefined && startAt >= startTime && startAt < endTime ? startAt : startTime)
  })

  function playFromSentence() {
    const id = getReadingSentenceId()
    if (!id) {
      setSeekMessage('请先滚动到想听的句子。')
      return
    }
    const track = timingTrack.current
    const cue = Array.from(track?.track.cues ?? []).find((item) =>
      item.id === id && item.endTime > startTime && item.startTime < endTime,
    )
    if (!cue) {
      setSeekMessage(track?.readyState === 1 ? '正在读取朗读时间点，请稍后再试。' : '这段录音没有当前句的时间点。')
      return
    }
    void startPlayback(Math.max(startTime, cue.startTime))
  }

  function togglePlayback() {
    if (activeTrack && player.isPlaying) {
      beforePlayback()
      player.togglePause()
    } else {
      void startPlayback()
    }
  }

  return <>
    <Button type="button" variant="soft" highContrast color="orange" data-soft-outline="none" className="story-toolbar-button"
      loading={loading} aria-pressed={playing} aria-label={playing ? '暂停朗读' : '播放朗读'}
      title={playing ? '暂停朗读' : '播放朗读'}
      onClick={togglePlayback}>
      <LearningIcon name={playing ? 'pause' : 'readAloud'} />
      <span className="story-toolbar-label">{playing ? '暂停朗读' : '朗读'}</span>
    </Button>
    {createPortal(
      <div data-story-narration-player data-minimized={minimized ? '' : undefined}
        role="region" aria-label="媒体播放器" hidden={listeningOpen || !activeTrack}>
        <div id="story-narration-controls" hidden={minimized}>
          <PlayerDock player={player} theme="light" appearance="quiet" placement="inline" density="toolbar" showProgress
            progressRange={Number.isFinite(endTime) ? { start: startTime, end: endTime } : undefined}
            primaryControls={onEnterListening && <Button type="button" size="2" variant="surface" color="gray" className={`shrink-0 ${toolbarButtonSize}`}
              aria-label="切换到逐句模式" onClick={onEnterListening}>逐句</Button>}
            extraControls={<>
              <Select.Root value={playbackRate} onValueChange={setPlaybackRate} size="2">
                <Select.Trigger aria-label="播放倍速" className={toolbarButtonSize} />
                <Select.Content>{playbackRates.map((rate) => <Select.Item key={rate} value={rate}>{rate}×</Select.Item>)}</Select.Content>
              </Select.Root>
              <IconButton type="button" size="2" variant="surface" color="gray" className={toolbarButtonSize}
                aria-label="从头播放" title="从头播放" disabled={loading} onClick={() => void startPlayback(startTime)}>
                <RotateCw aria-hidden size={16} />
              </IconButton>
              <IconButton type="button" size="2" variant="surface" color="gray" className={toolbarButtonSize}
                aria-label="从当句播放" title="从当句播放" disabled={loading} onClick={playFromSentence}>
                <Target aria-hidden size={16} />
              </IconButton>
              <IconButton type="button" size="2" variant="surface" color="gray" className={toolbarButtonSize}
                aria-label="录制" title="录制" aria-expanded={recordingOpen} disabled={recordingBusy} onClick={onToggleRecording}>
                <LearningIcon name="record" size={16} />
              </IconButton>
              {seekMessage && <p role="status" className="basis-full text-sm font-bold text-orange-950">{seekMessage}</p>}
            </>}
            trailingControls={
            <IconButton ref={minimizeButton} type="button" size="2" variant="solid" color="amber" highContrast className={toolbarButtonSize}
              aria-label="收起播放器" title="收起播放器" aria-controls="story-narration-controls" aria-expanded onClick={() => changePlayerSize(true)}>
              <ChevronDown aria-hidden size={20} strokeWidth={2.5} />
            </IconButton>
            }
          />
        </div>
        {minimized && <StickerCard tone="paper" elevation="sm" size="none" className="ml-auto flex w-fit items-center gap-1 px-1.5 py-1">
          <IconButton type="button" size="2" variant="soft" color="orange" className="min-h-11 min-w-11"
            aria-label={playing ? '暂停播放器' : '继续播放'} title={playing ? '暂停播放器' : '继续播放'} disabled={loading} onClick={togglePlayback}>
            {playing ? <Pause aria-hidden size={16} /> : <Play aria-hidden size={16} />}
          </IconButton>
          <IconButton ref={expandButton} type="button" size="2" variant="solid" color="amber" highContrast className="min-h-11 min-w-11"
            aria-label="展开播放器" title="展开播放器" aria-controls="story-narration-controls" aria-expanded={false} onClick={() => changePlayerSize(false)}>
            <ChevronDown aria-hidden size={20} strokeWidth={2.5} className="rotate-180" />
          </IconButton>
        </StickerCard>}
      </div>,
      playerHost,
    )}
    {playbackError || failed ? <NarrationError host={errorHost} message={playbackError || '音频播放失败，请检查网盘绑定。'} />
      : noTiming && <span className="text-xs">此音频暂无逐句时间表</span>}
  </>
}

type TrackRange = { file: string; startMs: number; endMs: number; partial?: boolean }

export function useStoryNarration({ series, volume, chapters, full }: {
  series: string; volume: Pick<StoryVolume, 'slug' | 'originalAudioFiles'>; chapters: StoryChapter[]; full: boolean
}) {
  const { user } = useAuth()
  const { hasAudio, error, isLoading } = useBaiduReadingAudio(user)
  const key = `story:${series}:${volume.slug}`
  const base = `/story-timings/${series}/${volume.slug}`
  const chapter = !full && chapters.length === 1 ? chapters[0] : undefined
  const [index, setIndex] = useState<{ base: string; chapters: Record<string, TrackRange[]> } | null>(null)
  const needsIndex = Boolean(chapter && !chapter.fullNarrationRange && volume.originalAudioFiles?.some(
    filename => filename === `${volume.slug}.mp3` || filename.startsWith('part-'),
  ))
  useEffect(() => {
    if (!needsIndex) return
    const controller = new AbortController()
    void fetch(`${base}/track-index.json`, { signal: controller.signal }).then(async response => {
      if (!response.ok) return
      const body = await response.json()
      if (body?.chapters && !controller.signal.aborted) setIndex({ base, chapters: body.chapters })
    }).catch(() => {})
    return () => controller.abort()
  }, [base, needsIndex])
  const choices = useMemo(() => {
    const ranges = chapter && index?.base === base ? index.chapters[chapter.key] : undefined
    const tracks = storyNarrationTracks(volume, chapters)
    // A dedicated chapter recording is the first choice on a chapter page.
    if (chapter) tracks.sort((a, b) => Number(b.slot.startsWith('chapter:')) - Number(a.slot.startsWith('chapter:')))
    return tracks.flatMap(item => {
      if (!hasAudio(key + '#' + item.slot)) return []
      if (chapter && (item.file === 'title' || item.file === 'credits')) return []
      const indexed = ranges?.find(entry => entry.file === item.file)
      const range = indexed ?? (item.file === 'full' ? chapter?.fullNarrationRange : undefined)
      if (ranges?.length && item.file.startsWith('part-') && !range) return []
      const src = lessonAudioUrl(key, item.slot)
      const label = indexed?.partial ? `本章已定位片段 · ${item.label}`
        : range && item.file === 'full' ? '本章朗读（整本录音）' : item.label
      const boundedRange = range && range.endMs > range.startMs ? range : undefined
      return [{
        slot: item.slot,
        label,
        src,
        playbackUrl: boundedRange ? `${src}#t=${boundedRange.startMs / 1000},${boundedRange.endMs / 1000}` : src,
        startTime: boundedRange ? boundedRange.startMs / 1000 : 0,
        endTime: boundedRange ? boundedRange.endMs / 1000 : Infinity,
        timeline: item.file === 'title' || item.file === 'credits'
          ? `${base}/${item.file}.vtt` : audioAlignmentUrl(key, item.slot),
      }]
    })
  }, [base, chapter, chapters, hasAudio, index, key, volume])
  const [selected, setSelected] = useState('')
  const current = choices.find(item => item.slot === selected)
    ?? choices.find(item => item.slot !== 'track:title' && item.slot !== 'track:credits') ?? choices[0]
  const previewTracks = useMemo(() => {
    if (!current || current.slot === 'track:title' || current.slot === 'track:credits') return []
    if (current.slot.startsWith('track:part-')) return choices.filter(item => item.slot.startsWith('track:part-'))
    if (full && volume.originalAudioFiles && current.slot.startsWith('chapter:')) {
      return choices.filter(item => item.slot.startsWith('chapter:'))
    }
    return [current]
  }, [choices, current, full, volume.originalAudioFiles])
  return { choices, current, previewTracks, setSelected, isLoading, error }
}

export default function StoryNarration({ narration, errorHost, playerHost, compactToolbar, beforePlayback, beforeTrackChange,
  listeningOpen, onActiveSentenceChange, getReadingSentenceId, ...actions }: {
  narration: ReturnType<typeof useStoryNarration>; errorHost: HTMLDivElement | null; playerHost: HTMLDivElement | null
  compactToolbar: boolean
  beforePlayback: () => void; beforeTrackChange: () => void; listeningOpen: boolean
  onActiveSentenceChange: (id: string | null) => void
  getReadingSentenceId: () => string | null
} & NarrationActions) {
  const { choices, current, setSelected, isLoading, error } = narration
  if (!current) {
    if (!isLoading && error) return <NarrationError host={errorHost} message={error} />
    return <span role="status" className="text-sm">
      {isLoading ? '正在读取朗读音频…' : '暂无已绑定的朗读音频'}
    </span>
  }
  return <>
    {choices.length > 1 && <Select.Root value={current.slot} onValueChange={(slot) => {
      beforeTrackChange()
      setSelected(slot)
    }}>
      <Select.Trigger aria-label="选择朗读音频" title="选择朗读音频" className="story-toolbar-button">
        {compactToolbar ? <ListMusic aria-hidden size={18} /> : undefined}
      </Select.Trigger>
      <Select.Content>{choices.map(item =>
        <Select.Item key={item.slot} value={item.slot}>{item.label}</Select.Item>)}</Select.Content>
    </Select.Root>}
    {playerHost && <NarrationTrack key={current.playbackUrl} label={current.label} src={current.playbackUrl}
      timeline={current.timeline} errorHost={errorHost} playerHost={playerHost}
      startTime={current.startTime} endTime={current.endTime}
      beforePlayback={beforePlayback} listeningOpen={listeningOpen} onActiveSentenceChange={onActiveSentenceChange}
      getReadingSentenceId={getReadingSentenceId} {...actions} />}
  </>
}
