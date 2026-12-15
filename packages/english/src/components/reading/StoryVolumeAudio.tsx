'use client'

import { useEffect, useRef, useState } from 'react'
import { useAuth, useBaiduMediaError } from '@rosie/core'
import { usePlaylistPlayer } from '@rosie/player'
import { LearningIcon } from '@rosie/ui'
import { Button, DropdownMenu } from '@rosie/ui/themes'
import { useBaiduReadingAudio } from '../../hooks/useBaiduReadingAudio'
import type { StoryReadingProgress } from '../../hooks/useStoryReadingProgress'
import { audioAlignmentUrl, lessonAudioUrl } from '../../utils/reading-audio-types'
import { readStoryCues } from '../../utils/story-timing'
import type { StoryVolumeContents } from '../../utils/story-types'
import ReadingPlaybackToolbar from './ReadingPlaybackToolbar'

export default function StoryVolumeAudio({ series, volume, progress }: {
  series: string
  volume: StoryVolumeContents
  progress: StoryReadingProgress | null
}) {
  const { user } = useAuth()
  const { hasAudio, isLoading, error } = useBaiduReadingAudio(user)
  const player = usePlaylistPlayer()
  const mediaError = useBaiduMediaError(player.audioRef)
  const pending = useRef<AbortController | null>(null)
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState('')
  const [minimized, setMinimized] = useState(false)
  const key = `story:${series}:${volume.slug}`
  const full = hasAudio(key + '#narration')
  const chaptersAvailable = volume.chapters.length > 0 &&
    volume.chapters.every(chapter => hasAudio(key + '#chapter:' + chapter.key))
  const available = full || chaptersAvailable

  useEffect(() => () => pending.current?.abort(), [])

  async function play(mark: StoryReadingProgress | null) {
    pending.current?.abort()
    const controller = new AbortController()
    pending.current = controller
    const { signal } = controller
    setLoading(true)
    setMessage('')
    setMinimized(false)
    player.stop()
    const index = mark ? volume.chapters.findIndex(chapter => chapter.key === mark.chapterKey) : 0
    const chapters = volume.chapters.slice(index).map(chapter => ({
      slot: 'chapter:' + chapter.key, label: chapter.title,
    }))
    let tracks = full ? [{ slot: 'narration', label: volume.title }] : chapters
    try {
      let startAt = 0
      if (mark) {
        const id = mark.chapterKey + '-s' + String(mark.startSentenceIndex).padStart(3, '0')
        async function findCue(slot: string) {
          const response = await fetch(audioAlignmentUrl(key, slot), { signal, cache: 'no-store' })
          if (response.status === 404) return undefined
          if (!response.ok) throw new Error('timing_unavailable')
          return readStoryCues(await response.text()).get(id)
        }
        let cue = await findCue(tracks[0].slot)
        if (!cue && full && chaptersAvailable) {
          tracks = chapters
          cue = await findCue(tracks[0].slot)
        }
        if (signal.aborted) return
        if (!cue) {
          setMessage('标记的句子暂无音频时间点，请从头播放。')
          return
        }
        startAt = cue.startMs / 1000
      }
      const queue = tracks.map(({ slot, label }) => ({
        url: lessonAudioUrl(key, slot), label, refLink: null, mediaType: 'audio' as const, source: null,
      }))
      const started = await player.playWhenReady(queue[0], startAt)
      if (started && !signal.aborted && queue.length > 1) player.enqueue(queue.slice(1))
    } catch {
      if (!signal.aborted) setMessage('未能开始播放，请重试。')
    } finally {
      if (!signal.aborted) setLoading(false)
    }
  }

  if (!available && !isLoading && !error) return null
  return <>
    <DropdownMenu.Root>
      <DropdownMenu.Trigger>
        <Button type="button" color="orange" variant="soft" radius="full" disabled={!available} loading={loading}>
          <LearningIcon name="listen" size={18} />
          {volume.kind === 'guide' ? '播放整册音频' : '播放整辑音频'}
          <DropdownMenu.TriggerIcon />
        </Button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Content align="start">
        <DropdownMenu.Item onSelect={() => void play(null)}>从头播放</DropdownMenu.Item>
        <DropdownMenu.Item disabled={!progress} onSelect={() => void play(progress)}>
          从标记位置播放{!progress && '（暂无标记）'}
        </DropdownMenu.Item>
      </DropdownMenu.Content>
    </DropdownMenu.Root>
    {(mediaError || message || error) && <span role="alert" className="order-last basis-full text-sm text-rose-700">
      {mediaError || message || error}
    </span>}
    <div className="order-last min-w-0 basis-full" hidden={!player.current}>
      <ReadingPlaybackToolbar player={player} hidden={!player.current} loading={loading}
        minimized={minimized} onMinimizedChange={setMinimized} onRestart={() => void play(null)}
        onTogglePlayback={player.togglePause} />
    </div>
  </>
}
