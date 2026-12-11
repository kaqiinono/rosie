'use client'

import { useEffect, useState } from 'react'
import { supabase, useAuth } from '@rosie/core'
import { LoadingOverlay, PageShell, StickerCard } from '@rosie/ui'
import { Button, Spinner, Text } from '@rosie/ui/themes'
import { requestTheater } from '@/lib/theater/client'
import type { TheaterShelf } from '@/lib/theater/types'
import { TheaterHomeContent, type TheaterResume } from './TheaterHomeContent'

type ShelfProgress = {
  resume: TheaterResume | null
  positions: Record<string, number>
}

async function readShelfProgress(
  userId: string, shelf: TheaterShelf, signal: AbortSignal,
): Promise<ShelfProgress> {
  const films = new Map(shelf.films.map(film => [film.id, film]))
  const episodes = new Map(shelf.episodes.map(episode => [episode.id, episode]))
  const positions: Record<string, number> = {}
  let resume: TheaterResume | null = null
  const pageSize = 200

  for (let offset = 0; films.size > 0 || (!resume && episodes.size > 0); offset += pageSize) {
    const { data, error } = await supabase.from('theater_progress').select('film_id,position_ms')
      .eq('user_id', userId).gt('position_ms', 0)
      .order('updated_at', { ascending: false }).order('film_id')
      .range(offset, offset + pageSize - 1).abortSignal(signal)
    if (error) throw error

    for (const row of data) {
      const film = films.get(row.film_id)
      const episode = episodes.get(row.film_id)
      if (film) {
        positions[film.id] = row.position_ms
        films.delete(film.id)
      }
      if (!resume && episode) {
        resume = {
          id: episode.id, title: episode.collectionTitle, positionMs: row.position_ms,
          detail: `${episode.seasonTitle} · 第 ${episode.episodeNumber} 集`,
        }
      }
      if (!resume && film) resume = { id: film.id, title: film.title, positionMs: row.position_ms }
    }
    if (data.length < pageSize) break
  }

  return { resume, positions }
}

export default function TheaterHome() {
  const { user } = useAuth()
  return user ? <TheaterHomeForUser key={user.id} userId={user.id} /> : null
}

function TheaterHomeForUser({ userId }: { userId: string }) {
  const [shelf, setShelf] = useState<TheaterShelf | null>(null)
  const [shelfError, setShelfError] = useState('')
  const [shelfAttempt, setShelfAttempt] = useState(0)
  const [progress, setProgress] = useState<ShelfProgress | null>(null)
  const [progressError, setProgressError] = useState(false)
  const [progressAttempt, setProgressAttempt] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    void requestTheater<TheaterShelf>(userId, '/api/theater?shelf=1', { signal })
      .then(data => {
        if (!signal.aborted) setShelf(data)
      })
      .catch(error => {
        if (!signal.aborted) setShelfError(error instanceof Error ? error.message : '暂时无法打开片库。')
      })
    return () => controller.abort()
  }, [userId, shelfAttempt])

  useEffect(() => {
    if (!shelf || (!shelf.films.length && !shelf.collections.length)) return
    const controller = new AbortController()
    const { signal } = controller
    void readShelfProgress(userId, shelf, signal)
      .then(data => {
        if (!signal.aborted) setProgress(data)
      })
      .catch(() => {
        if (!signal.aborted) setProgressError(true)
      })
    return () => controller.abort()
  }, [userId, shelf, progressAttempt])

  return (
    <PageShell title="电影剧场" tone="paper" width="wide" fillContent>
      <TheaterHomeContent shelf={shelf} resume={progress?.resume} positions={progress?.positions}
        progressFeedback={
          shelf && (shelf.films.length > 0 || shelf.collections.length > 0) && !progress
            ? progressError
              ? <div className="flex flex-wrap items-center gap-3">
                  <Text role="status" size="2">暂时无法读取观看进度</Text>
                  <Button size="2" variant="soft"
                    onClick={() => { setProgressError(false); setProgressAttempt(value => value + 1) }}>重试</Button>
                </div>
              : <div role="status" className="flex items-center gap-2">
                  <Spinner size="2" /><Text size="2" color="gray">正在读取观看进度</Text>
                </div>
            : undefined
        }
      >
        {shelfError ? (
          <StickerCard className="flex flex-wrap items-center gap-3">
            <Text role="alert">{shelfError}</Text>
            <Button onClick={() => { setShelfError(''); setShelfAttempt(value => value + 1) }}>重新读取</Button>
          </StickerCard>
        ) : !shelf && (
          <div className="relative flex min-h-48 flex-1 flex-col">
            <LoadingOverlay visible placement="content" />
          </div>
        )}
      </TheaterHomeContent>
    </PageShell>
  )
}
