'use client'

import { useEffect, useRef } from 'react'
import { subtitleTimestamp } from '@/lib/theater/subtitle-timeline'
import {
  theaterLanguageLabel,
  theaterSubtitleLanguages,
  type TheaterCue,
  type TheaterLanguage,
} from '@/lib/theater/types'

const captionModes = ['both', ...theaterSubtitleLanguages] as const
type TrackMode = (typeof captionModes)[number]
type Captions = Partial<Record<TrackMode, string>>
export type CaptionMode = TrackMode | 'off'
export const captionLabels = { both: '双语', ...theaterLanguageLabel, off: '关闭' }

export function captionOptions(languages: readonly TheaterLanguage[]): CaptionMode[] {
  return [
    ...captionModes.filter(mode => mode === 'both' ? languages.length === 2 : languages.includes(mode)),
    'off',
  ]
}

function vttLine(text: string) {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/\n{2,}/g, '\n')
}

export function buildCaptionVtt(cues: readonly TheaterCue[], showBoth: boolean) {
  const captions: Captions = {}
  for (const mode of captionModes) {
    if (mode === 'both' && !showBoth) continue
    const lines = cues.flatMap((cue) => {
      const text = mode === 'both' ? [cue.en, cue.zh].filter(Boolean).join('\n') : cue[mode]
      return text
        ? [
            subtitleTimestamp(cue.startMs) +
              ' --> ' +
              subtitleTimestamp(cue.endMs) +
              '\n' +
              vttLine(text),
          ]
        : []
    })
    if (lines.length) captions[mode] = 'WEBVTT\n\n' + lines.join('\n\n')
  }
  return captions
}

function CaptionTrack({
  vtt,
  mode,
  active,
  onLoad,
}: {
  vtt: string
  mode: TrackMode
  active: boolean
  onLoad: () => void
}) {
  const track = useRef<HTMLTrackElement>(null)
  // The track load event doesn't bubble to React's delegated listener.
  useEffect(() => {
    const element = track.current
    if (!element) return
    element.addEventListener('load', onLoad)
    return () => element.removeEventListener('load', onLoad)
  }, [onLoad])
  useEffect(() => {
    if (!track.current) return
    const url = URL.createObjectURL(new Blob([vtt], { type: 'text/vtt' }))
    track.current.src = url
    return () => URL.revokeObjectURL(url)
  }, [vtt])
  return (
    <track
      ref={track}
      kind="subtitles"
      srcLang={mode === 'en' ? 'en' : 'zh'}
      label={captionLabels[mode]}
      default={active}
    />
  )
}

export default function TheaterCaptionTracks({
  captions,
  caption,
  onLoad,
}: {
  captions: Captions
  caption: CaptionMode
  onLoad: () => void
}) {
  return captionModes.map(mode => {
    const vtt = captions[mode]
    return vtt ? (
      <CaptionTrack key={mode} vtt={vtt} mode={mode} active={caption === mode} onLoad={onLoad} />
    ) : null
  })
}
