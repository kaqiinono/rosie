'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { usePlaybackProgram, type PlaybackProgramStep } from '@rosie/player'
import { readStoryCues } from '../utils/story-timing'

type Bounds = { startMs: number; endMs: number }
type Source = { src: string; timeline: string }
type LocatedCue = Bounds & { id: string; src: string }
type Timings = { sources: readonly Source[]; cues: Map<string, LocatedCue[]>; failed: boolean }
type Playback = { timings: Timings; firstId: string; labelPrefix: string; playing: boolean }

export function useStorySentencePreview(sources: readonly Source[] | undefined) {
  const [timings, setTimings] = useState<Timings | null>(null)
  const [playback, setPlayback] = useState<Playback | null>(null)
  const [playbackError, setPlaybackError] = useState('')
  const attempt = useRef(0)
  const running = useRef(false)
  const complete = useCallback(() => {
    running.current = false
    setPlayback((current) => current && { ...current, playing: false })
  }, [])
  const fail = useCallback(() => {
    complete()
    setPlaybackError('试听未能完成，请重试。')
  }, [complete])
  const { audioRef, start, dispose, label } = usePlaybackProgram(fail, complete, { reuseLoadedSource: true })

  useEffect(() => {
    if (!sources?.length) return
    const controller = new AbortController()
    void (async () => {
      const tracks = await Promise.allSettled(sources.map(async source => {
        const response = await fetch(source.timeline, { signal: controller.signal, cache: 'no-store' })
        if (response.status === 404) return []
        if (!response.ok) throw new Error('Story timing unavailable')
        return Array.from(readStoryCues(await response.text()), ([id, bounds]) => ({ ...bounds, id, src: source.src }))
      }))
      if (controller.signal.aborted) return
      const cues = new Map<string, LocatedCue[]>()
      for (const track of tracks) {
        if (track.status !== 'fulfilled') continue
        for (const cue of track.value) {
          const fragments = cues.get(cue.id)
          if (fragments) fragments.push(cue)
          else cues.set(cue.id, [cue])
        }
      }
      setTimings({ sources, cues, failed: tracks.some(track => track.status === 'rejected') })
    })()
    return () => controller.abort()
  }, [sources])

  useEffect(() => () => {
    attempt.current += 1
    running.current = false
    dispose()
  }, [sources, dispose])

  const stop = useCallback(() => {
    attempt.current += 1
    if (running.current) dispose()
    running.current = false
    setPlayback(null)
    setPlaybackError('')
  }, [dispose])

  const current = timings && timings.sources === sources ? timings : null
  const currentPlayback = playback && playback.timings === current ? playback : null
  const playing = currentPlayback?.playing ?? false
  const activeId = currentPlayback && (label.startsWith(currentPlayback.labelPrefix)
    ? label.slice(currentPlayback.labelPrefix.length)
    : currentPlayback.firstId)

  const preload = useCallback((id: string | undefined) => {
    const media = audioRef.current
    const cue = id ? current?.cues.get(id)?.[0] : undefined
    if (!media || !cue || playing || running.current) return

    if (media.getAttribute('src') !== cue.src) media.src = cue.src
    const seek = () => {
      const start = cue.startMs / 1000
      if (!running.current && media.getAttribute('src') === cue.src && Math.abs(media.currentTime - start) > 0.01) {
        media.currentTime = start
      }
    }
    if (media.readyState >= 1) seek()
    else media.addEventListener('loadedmetadata', seek, { once: true })
    return () => media.removeEventListener('loadedmetadata', seek)
  }, [audioRef, current, playing])

  const play = useCallback(async (sentenceIds: readonly string[], continuous = false) => {
    if (!current) return
    const cues = sentenceIds.flatMap(id => current.cues.get(id) ?? [])
    const first = cues[0]
    if (!first) return
    const request = ++attempt.current
    // The player retains its last label even when a new program fails to start.
    const labelPrefix = `${request}:`
    const steps: PlaybackProgramStep[] = []
    let previousCue: LocatedCue | undefined
    for (const cue of cues) {
      const label = `${labelPrefix}${cue.id}`
      const step = steps.at(-1)
      if (continuous && step?.url === cue.src && previousCue
        && cue.startMs >= previousCue.startMs && cue.endMs >= step.endMs) {
        step.endMs = cue.endMs
        if (cue.id !== previousCue.id) (step.markers ??= []).push({ atMs: cue.startMs, label })
      } else {
        steps.push({ id: cue.id, label, url: cue.src, startMs: cue.startMs, endMs: cue.endMs, repeatCount: 1, waitAfterMs: 0 })
      }
      previousCue = cue
    }
    running.current = true
    setPlaybackError('')
    setPlayback({ timings: current, firstId: first.id, labelPrefix, playing: true })
    try {
      await start(steps)
    } catch {
      if (attempt.current === request) fail()
    }
  }, [current, fail, start])

  return { audioRef, cues: current?.cues, loading: Boolean(sources?.length && !current),
    timingError: Boolean(current?.failed), playing, activeId: playing ? activeId : null,
    lastPlayedId: activeId, playbackError, play, preload, stop }
}
