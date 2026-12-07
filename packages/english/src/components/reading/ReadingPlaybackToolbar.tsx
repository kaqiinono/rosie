'use client'

import { useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { PlayerDock, type PlaylistPlayer } from '@rosie/player'
import { ChevronDown, Pause, Play, RotateCw, StickerCard, Target } from '@rosie/ui'
import { Button, IconButton, Select } from '@rosie/ui/themes'

const controlSize = 'min-h-9 min-w-9 [@media(pointer:coarse)]:min-h-11 [@media(pointer:coarse)]:min-w-11'
const playbackRates = ['0.75', '1', '1.25', '1.5', '2']

type Props = {
  player: PlaylistPlayer
  hidden: boolean
  loading: boolean
  minimized: boolean
  onMinimizedChange: (value: boolean) => void
  onTogglePlayback: () => void
  onRestart: () => void
  onPlayFromSentence?: () => void
  listening?: { label: string; actionLabel: string; open: () => void }
  progressRange?: { start: number; end: number }
  showSingleTrackControls?: boolean
  extraControls?: ReactNode
  message?: string
}

export default function ReadingPlaybackToolbar({
  player, hidden, loading, minimized, onMinimizedChange, onTogglePlayback, onRestart,
  onPlayFromSentence, listening, progressRange, showSingleTrackControls, extraControls, message,
}: Props) {
  const { audioRef, isPlaying, isPaused } = player
  const playing = isPlaying && !isPaused
  const controlsId = useId()
  const [playbackRate, setPlaybackRate] = useState('1')
  const minimizeButton = useRef<HTMLButtonElement>(null)
  const expandButton = useRef<HTMLButtonElement>(null)
  const restoreFocus = useRef(false)

  useLayoutEffect(() => {
    const media = audioRef.current
    if (!media) return
    media.defaultPlaybackRate = Number(playbackRate)
    media.playbackRate = Number(playbackRate)
  }, [audioRef, playbackRate])

  useLayoutEffect(() => {
    if (!restoreFocus.current) return
    restoreFocus.current = false
    const button = minimized ? expandButton.current : minimizeButton.current
    button?.focus({ preventScroll: true })
  }, [minimized])

  function changeSize(next: boolean) {
    restoreFocus.current = true
    onMinimizedChange(next)
  }

  return (
    <div data-reading-playback-toolbar data-minimized={minimized ? '' : undefined}
      role="region" aria-label="媒体播放器" hidden={hidden}>
      <div id={controlsId} hidden={minimized}>
        <PlayerDock player={player} theme="light" appearance="quiet" placement="inline" density="toolbar" showProgress
          progressRange={progressRange} showSingleTrackControls={showSingleTrackControls}
          playLoading={loading} onTogglePlayback={onTogglePlayback}
          primaryControls={listening && <Button type="button" size="2" variant="surface" color="gray" className={`shrink-0 ${controlSize}`}
            aria-label={listening.actionLabel} onClick={listening.open}>{listening.label}</Button>}
          extraControls={<>
            <Select.Root value={playbackRate} onValueChange={setPlaybackRate} size="2">
              <Select.Trigger aria-label="播放倍速" className={controlSize} />
              <Select.Content>{playbackRates.map(rate => <Select.Item key={rate} value={rate}>{rate}×</Select.Item>)}</Select.Content>
            </Select.Root>
            <IconButton type="button" size="2" variant="surface" color="gray" className={controlSize}
              aria-label="从头播放" title="从头播放" disabled={loading} onClick={onRestart}>
              <RotateCw aria-hidden size={16} />
            </IconButton>
            {onPlayFromSentence && <IconButton type="button" size="2" variant="surface" color="gray" className={controlSize}
              aria-label="从当句播放" title="从当句播放" disabled={loading} onClick={onPlayFromSentence}>
              <Target aria-hidden size={16} />
            </IconButton>}
            {extraControls}
            {message && <p role="status" className="basis-full text-sm font-bold text-orange-950">{message}</p>}
          </>}
          trailingControls={<IconButton ref={minimizeButton} type="button" size="2" variant="solid" color="amber" highContrast className={controlSize}
            aria-label="收起播放器" title="收起播放器" aria-controls={controlsId} aria-expanded onClick={() => changeSize(true)}>
            <ChevronDown aria-hidden size={20} strokeWidth={2.5} />
          </IconButton>}
        />
      </div>
      {minimized && <StickerCard tone="paper" elevation="sm" size="none" className="pointer-events-auto ml-auto flex w-fit items-center gap-1 px-1.5 py-1">
        <IconButton type="button" size="2" variant="soft" color="orange" className="min-h-11 min-w-11"
          aria-label={playing ? '暂停播放器' : '继续播放'} title={playing ? '暂停播放器' : '继续播放'} disabled={loading} onClick={onTogglePlayback}>
          {playing ? <Pause aria-hidden size={16} /> : <Play aria-hidden size={16} />}
        </IconButton>
        <IconButton ref={expandButton} type="button" size="2" variant="solid" color="amber" highContrast className="min-h-11 min-w-11"
          aria-label="展开播放器" title="展开播放器" aria-controls={controlsId} aria-expanded={false} onClick={() => changeSize(false)}>
          <ChevronDown aria-hidden size={20} strokeWidth={2.5} className="rotate-180" />
        </IconButton>
      </StickerCard>}
    </div>
  )
}
