'use client'

import { useCallback, useMemo, useRef, useState } from 'react'
import { useAuth } from '@rosie/core'
import { PageBreadcrumb, StickerCard } from '@rosie/ui'
import { ChinesePageHeader, ChinesePageShell } from '../ChinesePageLayout'
import { useChineseContext } from '../../context/ChineseContext'
import { useChineseReadingRecordings } from '../../hooks/useChineseReadingRecordings'
import type { ChineseReadingRecording } from '../../utils/chinese-reading-recording-helpers'
import { Badge, Button } from '@rosie/ui/themes'

function formatDuration(ms: number | null): string {
  if (ms == null || ms < 0) return '—'
  const totalSec = Math.floor(ms / 1000)
  const m = Math.floor(totalSec / 60)
  const s = totalSec % 60
  return `${m}:${s.toString().padStart(2, '0')}`
}

function formatCreatedAt(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  return d.toLocaleString('zh-CN')
}

function RecordingsSkeleton() {
  return (
    <div
      className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,20rem),1fr))] gap-4"
      aria-busy="true"
      aria-label="正在加载朗读录音"
    >
      {[0, 1, 2].map((index) => (
        <StickerCard key={index} elevation="sm" radius="md" className="animate-pulse">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              <div className="bg-kid-line h-5 w-2/5 rounded-md" />
              <div className="bg-kid-paper mt-2 h-3 w-1/3 rounded" />
            </div>
            <div className="bg-rose-100 h-7 w-14 rounded-full" />
          </div>
          <div className="bg-orange-100 mt-3 h-10 w-full rounded-xl" />
        </StickerCard>
      ))}
    </div>
  )
}

function RecordingRow({
  recording,
  signedUrl,
  active,
  onActivate,
  onPlay,
  onDelete,
}: {
  recording: ChineseReadingRecording
  signedUrl: string | undefined
  active: boolean
  onActivate: (recording: ChineseReadingRecording) => Promise<string | null>
  onPlay: (audio: HTMLAudioElement) => void
  onDelete: (id: string) => Promise<string | null>
}) {
  const [deleting, setDeleting] = useState(false)
  const [loadingAudio, setLoadingAudio] = useState(false)
  const [audioError, setAudioError] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const handleActivate = async () => {
    if (loadingAudio) return
    setLoadingAudio(true)
    setAudioError(false)
    const url = await onActivate(recording)
    if (!url) setAudioError(true)
    setLoadingAudio(false)
  }

  const handleDelete = async () => {
    setError(null)
    setDeleting(true)
    const err = await onDelete(recording.id)
    if (err) setError(err)
    setDeleting(false)
  }

  return (
    <StickerCard as="li" elevation="sm" radius="md" className="flex min-w-0 flex-col">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="truncate text-base font-extrabold text-text-primary">
            {recording.lessonTitle}
          </h2>
          <p className="mt-0.5 text-[12px] text-text-secondary">
            {formatCreatedAt(recording.createdAt)}
            <span className="mx-1.5 text-text-muted">·</span>
            {formatDuration(recording.durationMs)}
          </p>
        </div>
        <Button
          type="button"
          disabled={deleting}
          onClick={() => void handleDelete()}
          variant="soft"
          color="ruby"
          size="1"
          className="shrink-0"
        >
          {deleting ? '删除中…' : '删除'}
        </Button>
      </div>
      <div className="mt-auto pt-3">
        {active && signedUrl ? (
          <audio
            controls
            autoPlay
            src={signedUrl}
            className="w-full"
            preload="auto"
            onPlay={(event) => onPlay(event.currentTarget)}
            onError={() => setAudioError(true)}
          />
        ) : (
          <StickerCard asChild tone="paper" radius="lg" elevation="flat" className="h-10 w-full">
            {/* native-ok: 录音播放整行是 StickerCard asChild 容器按钮（图标 + 标题 + 时长多内容），Radix Button 会居中挤压内容 */}
            <button
              type="button"
              disabled={loadingAudio}
              onClick={() => void handleActivate()}
              className="flex h-full w-full cursor-pointer items-center gap-3 px-3 text-left text-text-primary disabled:cursor-wait"
              aria-label={`播放${recording.lessonTitle}`}
            >
              <span className="bg-text-primary grid size-7 shrink-0 place-items-center rounded-full text-xs text-white">
                {loadingAudio ? '…' : '▶'}
              </span>
              <span className="bg-kid-line h-1 flex-1 rounded-full" />
              <span className="shrink-0 text-[11px] font-semibold tabular-nums">
                0:00 / {formatDuration(recording.durationMs)}
              </span>
            </button>
          </StickerCard>
        )}
      </div>
      {audioError && (
        <p className="mt-2 text-[11px] font-semibold text-rose-600">音频加载失败，请重试</p>
      )}
      {error && <p className="mt-2 text-[11px] font-semibold text-rose-600">{error}</p>}
    </StickerCard>
  )
}

export default function ChineseReadingRecordingsPage() {
  const { bookSlug } = useChineseContext()
  const { user } = useAuth()
  const { recordings, isLoading, deleteRecording, getSignedPlaybackUrl } =
    useChineseReadingRecordings(user)

  const [signedUrls, setSignedUrls] = useState<Map<string, string>>(() => new Map())
  const signedUrlsRef = useRef<Map<string, string>>(new Map())
  const fetchingRef = useRef<Map<string, Promise<string | null>>>(new Map())
  const activeAudioRef = useRef<HTMLAudioElement | null>(null)
  const [activeStoragePath, setActiveStoragePath] = useState<string | null>(null)

  const bookRecordings = useMemo(
    () => recordings.filter((r) => r.bookSlug === bookSlug),
    [recordings, bookSlug],
  )

  const ensureSignedUrl = useCallback(
    (recording: ChineseReadingRecording): Promise<string | null> => {
      const path = recording.storagePath
      const cached = signedUrlsRef.current.get(path)
      if (cached) return Promise.resolve(cached)
      const pending = fetchingRef.current.get(path)
      if (pending) return pending

      const request = getSignedPlaybackUrl(path).then((url) => {
        fetchingRef.current.delete(path)
        if (!url) return null
        signedUrlsRef.current.set(path, url)
        setSignedUrls((prev) => {
          if (prev.get(path) === url) return prev
          const next = new Map(prev)
          next.set(path, url)
          return next
        })
        return url
      })
      fetchingRef.current.set(path, request)
      return request
    },
    [getSignedPlaybackUrl],
  )

  const handlePlay = useCallback((audio: HTMLAudioElement) => {
    if (activeAudioRef.current && activeAudioRef.current !== audio) {
      activeAudioRef.current.pause()
    }
    activeAudioRef.current = audio
  }, [])

  const activateRecording = useCallback(
    async (recording: ChineseReadingRecording): Promise<string | null> => {
      activeAudioRef.current?.pause()
      const url = await ensureSignedUrl(recording)
      if (url) setActiveStoragePath(recording.storagePath)
      return url
    },
    [ensureSignedUrl],
  )

  const handleDelete = useCallback(
    async (id: string): Promise<string | null> => {
      const recording = recordings.find((r) => r.id === id)
      const result = await deleteRecording(id)
      if (result.error) return result.error
      if (recording) {
        if (activeStoragePath === recording.storagePath) setActiveStoragePath(null)
        signedUrlsRef.current.delete(recording.storagePath)
        setSignedUrls((prev) => {
          if (!prev.has(recording.storagePath)) return prev
          const next = new Map(prev)
          next.delete(recording.storagePath)
          return next
        })
      }
      return null
    },
    [activeStoragePath, deleteRecording, recordings],
  )

  return (
    <ChinesePageShell
      width="wide"
      className="[padding-inline:0.75rem] pt-5 pb-24 sm:[padding-inline:1.5rem] sm:pt-7 lg:[padding-inline:2rem]"
    >
      <div className="mb-5 flex items-start sm:mb-6">
        <PageBreadcrumb variant="inline" />
      </div>
      <ChinesePageHeader
        className="mb-5 sm:mb-6"
        title={
          <span className="flex items-center gap-3">
            <StickerCard
              tone="peach"
              size="none"
              radius="md"
              elevation="sm"
              className="grid size-10 shrink-0 place-items-center text-xl sm:size-11"
              aria-hidden
            >
              🎙️
            </StickerCard>
            <span>我的朗读</span>
          </span>
        }
        description="集中回听本册课文朗读，记录每一次进步。"
        action={
          !isLoading && bookRecordings.length > 0 ? (
            <Badge variant="soft" radius="full" color="orange" className="px-3 py-1.5 text-xs font-extrabold">
              共 {bookRecordings.length} 条录音
            </Badge>
          ) : undefined
        }
      />

      {isLoading ? (
        <RecordingsSkeleton />
      ) : bookRecordings.length === 0 ? (
        <StickerCard size="lg" radius="md" className="text-center">
          <div className="mb-2 text-4xl">🎙️</div>
          <div className="font-bold text-text-primary">还没有朗读录音</div>
          <div className="mt-1 text-[12px] text-text-secondary">读课文时可以录一段，会保存在这里。</div>
        </StickerCard>
      ) : (
        <ul className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,20rem),1fr))] gap-4">
          {bookRecordings.map((r) => (
            <RecordingRow
              key={r.id}
              recording={r}
              signedUrl={
                activeStoragePath === r.storagePath ? signedUrls.get(r.storagePath) : undefined
              }
              active={activeStoragePath === r.storagePath}
              onActivate={activateRecording}
              onPlay={handlePlay}
              onDelete={handleDelete}
            />
          ))}
        </ul>
      )}
    </ChinesePageShell>
  )
}
