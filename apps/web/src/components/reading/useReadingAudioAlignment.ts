'use client'

import { useEffect, useMemo, useState } from 'react'
import { audioAlignmentUrl, lessonAudioUrl, readingSegments } from '@rosie/english'
import type { ReadingPassage } from '@rosie/english/utils/reading-data'
import type { AudioMarks } from '@/lib/audio-alignment-contract'

type Tracks = Record<string, AudioMarks>

export function useReadingAudioAlignment(key: string, userId: string | undefined, enabled: boolean, refresh = 0) {
  const [current, setCurrent] = useState<{ key: string; userId: string; refresh: number; tracks?: Tracks } | null>(null)

  useEffect(() => {
    if (!userId || !enabled) return
    const controller = new AbortController()
    void fetch(audioAlignmentUrl(key), { signal: controller.signal, cache: 'no-store' })
      .then(response => response.ok ? response.json() as Promise<Tracks> : null)
      .catch(() => null)
      .then(tracks => {
        if (!controller.signal.aborted) setCurrent({ key, userId, refresh, tracks: tracks ?? undefined })
      })
    return () => controller.abort()
  }, [key, userId, enabled, refresh])

  const matched = enabled && current?.key === key && current.userId === userId ? current : null
  return { tracks: matched?.tracks, isLoading: Boolean(enabled && userId && matched?.refresh !== refresh) }
}

export function useAlignedReadingPassage(passage: ReadingPassage | undefined, audioUrl: string | null | undefined, marks?: AudioMarks) {
  return useMemo(() => {
    if (!passage || !marks || audioUrl !== lessonAudioUrl(passage.key, 'narration')) return passage
    return {
      ...passage,
      narrationCues: passage.paragraphs.map((_, paragraph) => readingSegments(passage, paragraph).map((_, sentence): [number, number] => {
        const mark = marks[`${paragraph}-${sentence}`]
        return mark?.status === 'timed' ? [mark.startMs / 1000, mark.endMs / 1000] : [0, 0]
      })),
    }
  }, [passage, audioUrl, marks])
}
