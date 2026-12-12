'use client'

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type SyntheticEvent,
} from 'react'
import { resumeSeconds } from './playbackPosition'
import { watchVideoStall } from './watchVideoStall'
import type Hls from 'hls.js'
import { supabase, useAuth } from '@rosie/core'
import { usePlaylistPlayer } from '@rosie/player'
import {
  ArrowDownToLine,
  ArrowUpToLine,
  ChevronDown,
  Ellipsis,
  Eye,
  EyeOff,
  List,
  LoadingOverlay,
  PageBreadcrumb,
  PanelRightClose,
  PanelRightOpen,
  Pause,
  Pencil,
  Play,
  RotateCw,
  Scissors,
  Search,
  Star,
  StickerCard,
  Target,
  Trash2,
  Volume2,
} from '@rosie/ui'
import { Badge, Button, DropdownMenu, Flex, Heading, IconButton, Spinner, Text, TextField } from '@rosie/ui/themes'
import { requestTheater } from '@/lib/theater/client'
import {
  activeTheaterCue,
  canApplyTheaterCueAction,
  cueIndexAtOrBefore,
  mergeTheaterTracks,
  theaterTime,
} from '@/lib/theater/subtitle-timeline'
import {
  theaterInternalAudioUnavailable,
  theaterLanguageLabel,
  type TheaterCue,
  type TheaterPlaybackFilm,
  type TheaterStudyItem,
  type TheaterSubtitleSelection,
  type TheaterSubtitles,
} from '@/lib/theater/types'
import {
  isTheaterSubtitleNotice,
  matchesTheaterStudyCue,
  savedTheaterCueEnd,
  useTheaterLearning,
} from './TheaterLearningPanel'
import TheaterSubtitleEditor, { type SubtitleListEditing } from './TheaterSubtitleEditor'
import TheaterSubtitleTimeline, { type SubtitlePositionRequest } from './TheaterSubtitleTimeline'
import TheaterCaptionTracks, { buildCaptionVtt, captionLabels, type CaptionMode } from './TheaterCaptionTracks'
import TheaterPlaybackSettings, { type AudioMode } from './TheaterPlaybackSettings'
import { useTheaterProgress } from './useTheaterProgress'
import { useTheaterExternalAudio } from './useTheaterExternalAudio'
import styles from './TheaterPlayer.module.css'

type Loop = { startMs: number; endMs: number; cueId?: string }
type OpenFilm = TheaterSubtitles & { film: TheaterPlaybackFilm }
type PlaybackSource = 'original' | 'hls' | 'copy'
const subtitleActions = [
  { action: 'edit', label: '编辑台词', Icon: Pencil },
  { action: 'split', label: '拆成两句', Icon: Scissors },
  { action: 'previous', label: '与上一句合并', Icon: ArrowUpToLine },
  { action: 'next', label: '与下一句合并', Icon: ArrowDownToLine },
  { action: 'remove', label: '删除此句', Icon: Trash2 },
] as const
const dialogueWindowSize = 5

function CueActionStrip({
  label,
  children,
}: {
  label: string
  children: ReactNode
}) {
  return (
    <div role="group" aria-label={label} className={styles.cueActionStrip}>
      {children}
    </div>
  )
}

function continuesSubtitle(cue: TheaterCue, previous: TheaterCue | undefined) {
  if (!previous?.en || !cue.en) return false
  const gap = cue.startMs - previous.endMs
  return gap >= -250 && gap <= 1000 && /[,，;；:：—-]$/.test(previous.en.trimEnd())
}

export default function TheaterPlayer({
  filmId,
  initialPositionMs,
}: {
  filmId: string
  initialPositionMs?: number
}) {
  const { user } = useAuth()
  return user ? (
    <TheaterLoader
      key={user.id + ':' + filmId + ':' + (initialPositionMs ?? '')}
      filmId={filmId}
      userId={user.id}
      initialPositionMs={initialPositionMs}
    />
  ) : null
}

function TheaterLoader({
  filmId,
  userId,
  initialPositionMs,
}: {
  filmId: string
  userId: string
  initialPositionMs?: number
}) {
  const [resource, setResource] = useState<OpenFilm | null>(null)
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    async function open() {
      try {
        const [film, subtitles] = await Promise.all([
          requestTheater<TheaterPlaybackFilm>(userId, '/api/theater?filmId=' + filmId, { signal }),
          requestTheater<TheaterSubtitles>(userId, '/api/theater/' + filmId + '/subtitles', {
            signal,
          }),
        ])
        if (signal.aborted) return
        await requestTheater(userId, '/api/theater/session', { method: 'POST', signal })
        if (!signal.aborted) setResource({ film, ...subtitles })
      } catch (cause) {
        if (!signal.aborted) setError(cause instanceof Error ? cause.message : '暂时无法打开影片。')
      }
    }
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'TOKEN_REFRESHED' && session?.user.id === userId) {
        queueMicrotask(() => {
          if (!signal.aborted)
            void requestTheater(userId, '/api/theater/session', { method: 'POST', signal }).catch(
              () => {},
            )
        })
      }
    })
    void open()
    return () => {
      controller.abort()
      data.subscription.unsubscribe()
    }
  }, [attempt, filmId, userId])

  return (
    <main className={styles.cinema}>
      {!resource && (
        <>
          <PageBreadcrumb variant="inline" />
          <h1 className="sr-only">电影剧场</h1>
        </>
      )}
      {!resource && !error && (
        <div className="relative flex min-h-48 flex-1 flex-col">
          <LoadingOverlay visible placement="content" />
        </div>
      )}
      {error && (
        <StickerCard>
          <Flex gap="3" align="center" wrap="wrap">
            <Text role="alert">{error}</Text>
            <Button
              onClick={() => {
                setError('')
                setAttempt((value) => value + 1)
              }}
            >
              重试
            </Button>
          </Flex>
        </StickerCard>
      )}
      {resource && (
        <FilmWorkspace
          resource={resource}
          userId={userId}
          initialPositionMs={initialPositionMs}
          onTracksChange={(subtitles) =>
            setResource((previous) => previous && { ...previous, ...subtitles })
          }
          onReload={() => {
            setResource(null)
            setAttempt((value) => value + 1)
          }}
        />
      )}
    </main>
  )
}

function FilmWorkspace({
  resource,
  userId,
  initialPositionMs,
  onReload,
  onTracksChange,
}: {
  resource: OpenFilm
  userId: string
  initialPositionMs?: number
  onReload: () => void
  onTracksChange: (subtitles: TheaterSubtitles) => void
}) {
  const { film, tracks, canEdit, editor } = resource
  const cues = useMemo(() => mergeTheaterTracks(tracks), [tracks])
  const [editingCue, setEditingCue] = useState<TheaterSubtitleSelection | null>(null)
  const [translationCueId, setTranslationCueId] = useState<string | null>(null)
  const { audioRef, notifyPlay, notifyPause } = usePlaylistPlayer()
  const { resume, message, reading, reload, save } = useTheaterProgress(userId, film.id)
  const { recordsButton, records, feedback, cueText, cueDetails, favoriteButton } =
    useTheaterLearning({
      userId,
      filmId: film.id,
      onPause: () => audioRef.current?.pause(),
      onReview: review,
    })
  const [time, setTime] = useState(0)
  const [rate, setRate] = useState('1')
  const [caption, setCaption] = useState<CaptionMode>(
    film.languages.length === 2 ? 'both' : (film.languages[0] ?? 'off'),
  )
  const [playing, setPlaying] = useState(false)
  const [loop, setLoop] = useState<Loop | null>(null)
  const [markA, setMarkA] = useState<number | null>(null)
  const [query, setQuery] = useState('')
  const [listOpen, setListOpen] = useState(true)
  const workspaceRef = useRef<HTMLDivElement>(null)
  const screenRef = useRef<HTMLDivElement>(null)
  const dialogueList = useRef<HTMLUListElement>(null)
  const [subtitlePosition, setSubtitlePosition] = useState<SubtitlePositionRequest | null>(
    initialPositionMs === undefined ? null : { positionMs: initialPositionMs },
  )
  const [seekRevision, setSeekRevision] = useState(0)
  const [videoError, setVideoError] = useState(false)
  const [sourceIndex, setSourceIndex] = useState(0)
  const [audioMode, setAudioMode] = useState<AudioMode>('auto')
  const [unavailableAudio, setUnavailableAudio] = useState<PlaybackSource>()
  const [isBuffering, setIsBuffering] = useState(true)
  const [loopError, setLoopError] = useState('')
  const hasPlayback = useRef(false)
  const lastSaveAt = useRef(0)
  const animation = useRef<number>(0)
  const loopRef = useRef<Loop | null>(null)
  const previewEnd = useRef<number | null>(null)
  const restored = useRef<typeof resume>(null)
  const initialPosition = useRef(initialPositionMs)
  const switchPosition = useRef<number | null>(null)
  const sources = useMemo<PlaybackSource[]>(() => {
    const ordered: PlaybackSource[] = film.format === 'rmvb' ? ['hls'] : ['original']
    if (film.format === 'mkv') ordered.push('hls')
    if (film.hasPlaybackCopy) ordered.push('copy')
    return ordered
  }, [film.format, film.hasPlaybackCopy])
  const source = sources[sourceIndex]
  const mediaRoot = '/api/theater/' + film.id
  const audioRequested = Boolean(
    film.hasExternalAudio &&
    source &&
    !reading &&
    !videoError &&
    (audioMode === 'external' || (audioMode === 'auto' && unavailableAudio === source)),
  )
  const external = useTheaterExternalAudio(audioRef, audioRequested, source)
  const showBothCaptions = film.languages.length === 2
  const captions = useMemo(() => buildCaptionVtt(cues, showBothCaptions), [cues, showBothCaptions])
  const current = useMemo(() => activeTheaterCue(cues, time), [cues, time])
  const queryText = query.trim().toLowerCase()
  const filtered = useMemo(
    () =>
      queryText
        ? cues.filter((cue) =>
            [cue.en, cue.zh].some((value) => value?.toLowerCase().includes(queryText)),
          )
        : cues,
    [cues, queryText],
  )
  const atOrBefore = cueIndexAtOrBefore(cues, time)
  const dialogueCue = current ?? cues[atOrBefore]
  const dialogueIndex = dialogueCue === cues[atOrBefore] ? atOrBefore : cues.indexOf(dialogueCue)
  const dialogueNotice = dialogueCue && isTheaterSubtitleNotice(dialogueCue)
  const highlightedCueId = dialogueNotice ? undefined : dialogueCue?.id
  const dialogueStart = Math.max(
    0,
    Math.min(dialogueIndex - Math.floor(dialogueWindowSize / 2), cues.length - dialogueWindowSize),
  )
  const dialogueCues = dialogueCue
    ? cues.slice(dialogueStart, dialogueStart + dialogueWindowSize)
    : []
  const showTranslation = dialogueCue?.id === translationCueId
  const dialogueLooping = Boolean(dialogueCue && loop?.cueId === dialogueCue.id)
  const repeatCue = dialogueCue

  // 视频行高度由网格分配，只用它和片源比例计算所需宽度。
  useEffect(() => {
    const workspace = workspaceRef.current
    const screen = screenRef.current
    const video = audioRef.current
    if (!workspace || !screen || !video || reading || !listOpen) return

    let frame = 0
    const fitVideo = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        if (!video.videoWidth || !video.videoHeight) return
        const width = Math.ceil(screen.clientHeight * video.videoWidth / video.videoHeight)
        workspace.style.setProperty('--video-width', width + 'px')
      })
    }
    const observer = new ResizeObserver(fitVideo)
    observer.observe(screen)
    video.addEventListener('loadedmetadata', fitVideo)
    video.addEventListener('resize', fitVideo)
    return () => {
      observer.disconnect()
      video.removeEventListener('loadedmetadata', fitVideo)
      video.removeEventListener('resize', fitVideo)
      cancelAnimationFrame(frame)
      workspace.style.removeProperty('--video-width')
    }
  }, [audioRef, listOpen, reading, source])

  // 只移动台词区，切句时保持视频和页面的位置不变。
  useEffect(() => {
    const list = dialogueList.current
    if (!list || list.scrollHeight <= list.clientHeight) return
    const active = list.querySelector<HTMLElement>(':scope > [aria-current="true"]')
    if (active) {
      list.scrollTop = active.offsetTop - Math.max(0, (list.clientHeight - active.offsetHeight) / 2)
    }
  }, [dialogueCue?.id, listOpen])

  const setPlaybackLoop = useCallback((value: Loop | null) => {
    loopRef.current = value
    setLoop(value)
  }, [])

  const positionMs = (video: HTMLVideoElement) => Math.round(video.currentTime * 1000)
  function inspectInternalAudio(video: HTMLVideoElement) {
    if (!film.hasExternalAudio || !source) return
    const codecs =
      source === 'copy'
        ? film.playbackAudioCodecs
        : source === 'original'
          ? film.videoAudioCodecs
          : null
    const tracks = (video as HTMLVideoElement & { audioTracks?: { length: number } }).audioTracks
    const trackCount = video.readyState >= 2 ? tracks?.length : undefined
    const unavailable = theaterInternalAudioUnavailable(codecs, trackCount, (type) =>
      video.canPlayType(type),
    )
    setUnavailableAudio(unavailable ? source : undefined)
  }

  const failPlaybackSource = useCallback(() => {
    previewEnd.current = null
    setPlaying(false)
    if (sourceIndex + 1 >= sources.length) {
      setIsBuffering(false)
      setVideoError(true)
      return
    }
    const video = audioRef.current
    if (video && video.currentTime > 0) switchPosition.current = video.currentTime
    restored.current = null
    setIsBuffering(true)
    setVideoError(false)
    setSourceIndex(sourceIndex + 1)
  }, [audioRef, sourceIndex, sources.length])

  useEffect(() => {
    if (reading || source !== 'hls' || !audioRef.current) return
    const video = audioRef.current
    const src = mediaRoot + '/hls'
    if (video.canPlayType('application/vnd.apple.mpegurl')) {
      video.src = src
      return
    }
    let disposed = false
    let player: Hls | undefined
    void import('hls.js')
      .then(({ default: HlsPlayer }) => {
        if (disposed) return
        if (!HlsPlayer.isSupported()) {
          failPlaybackSource()
          return
        }
        player = new HlsPlayer({ enableWorker: true })
        player.on(HlsPlayer.Events.ERROR, (_event, data) => {
          if (!disposed && data.fatal) failPlaybackSource()
        })
        player.loadSource(src)
        player.attachMedia(video)
      })
      .catch(() => {
        if (!disposed) failPlaybackSource()
      })
    return () => {
      disposed = true
      player?.destroy()
    }
  }, [audioRef, failPlaybackSource, mediaRoot, reading, source])

  const flush = useCallback(() => {
    const video = audioRef.current
    if (!video || !hasPlayback.current || video.seeking || video.error) return
    if (video.ended && loopRef.current) return
    void save(video.ended ? 0 : positionMs(video))
  }, [audioRef, save])

  useEffect(() => {
    const video = audioRef.current
    if (!video || reading || videoError || source === 'hls') return
    return watchVideoStall(video, () => {
      if (video.currentTime > 0) flush()
      failPlaybackSource()
      // load() resets the clock. Don't persist its synthetic pause at zero.
      hasPlayback.current = false
      notifyPause()
      video.removeAttribute('src')
      video.load()
    })
  }, [audioRef, failPlaybackSource, flush, notifyPause, reading, source, videoError])

  useEffect(() => {
    function onVisibility() {
      if (document.visibilityState === 'hidden') flush()
    }
    document.addEventListener('visibilitychange', onVisibility)
    window.addEventListener('pagehide', flush)
    return () => {
      cancelAnimationFrame(animation.current)
      document.removeEventListener('visibilitychange', onVisibility)
      window.removeEventListener('pagehide', flush)
    }
  }, [flush])

  const applyResume = useCallback(() => {
    const video = audioRef.current
    if (!video || video.readyState < 1 || reading || !Number.isFinite(video.duration)) return
    const openingPosition = initialPosition.current
    if (openingPosition === undefined && (!resume || restored.current === resume)) return
    initialPosition.current = undefined
    restored.current = resume
    const position = resumeSeconds(resume?.position_ms ?? 0, video.duration, openingPosition)
    if (openingPosition !== undefined || position || hasPlayback.current)
      video.currentTime = position
    setTime(Math.round(position * 1000))
  }, [audioRef, reading, resume])
  useEffect(() => {
    applyResume()
  }, [applyResume])

  const applyCaptions = useCallback(() => {
    const video = audioRef.current
    if (!video) return
    for (const track of Array.from(video.textTracks)) {
      const mode = track.label === captionLabels[caption] ? 'showing' : 'disabled'
      if (track.mode !== mode) track.mode = mode
    }
  }, [audioRef, caption])
  useEffect(() => {
    applyCaptions()
  }, [applyCaptions, captions])

  function tick(video: HTMLVideoElement) {
    if (video.seeking) return
    const position = positionMs(video)
    const end = previewEnd.current
    if (!video.paused && end !== null && position >= end) {
      previewEnd.current = null
      video.pause()
      seek(end)
      return
    }
    const activeLoop = loopRef.current
    if (!video.paused && activeLoop && position >= activeLoop.endMs) {
      video.currentTime = activeLoop.startMs / 1000
      setTime(activeLoop.startMs)
      return
    }
    setTime((previous) => (Math.abs(previous - position) >= 80 ? position : previous))
    if (!video.paused && Date.now() - lastSaveAt.current >= 8000) {
      lastSaveAt.current = Date.now()
      flush()
    }
  }

  function play(event: SyntheticEvent<HTMLVideoElement>) {
    notifyPlay()
    const video = event.currentTarget
    if (video.paused) return
    setPlaying(true)
    hasPlayback.current = true
    lastSaveAt.current = Date.now()
    cancelAnimationFrame(animation.current)
    const update = () => {
      if (video.paused || video.ended || !video.isConnected) return
      tick(video)
      animation.current = requestAnimationFrame(update)
    }
    animation.current = requestAnimationFrame(update)
  }

  function pause() {
    setPlaying(false)
    cancelAnimationFrame(animation.current)
    notifyPause()
    flush()
  }

  function seek(ms: number) {
    const video = audioRef.current
    if (!video || video.readyState < 1) return
    video.currentTime = Math.max(0, Math.min(ms / 1000, video.duration))
    setTime(positionMs(video))
  }

  function chooseCue(cue: TheaterCue) {
    setPlaybackLoop(null)
    setMarkA(null)
    seek(cue.startMs)
  }

  function navigateCue(direction: -1 | 1) {
    const target = cues[Math.max(0, atOrBefore + direction)]
    if (target) chooseCue(target)
  }

  function loopCue(cue: TheaterCue) {
    loopRange(cue.startMs, cue.endMs, cue.id)
  }

  function loopRange(startMs: number, finishMs: number, cueId?: string) {
    const video = audioRef.current
    if (!video || video.readyState < 1 || !Number.isFinite(video.duration)) return
    const endMs = Math.min(finishMs, Math.round(video.duration * 1000))
    if (endMs <= startMs) {
      setLoopError('这句字幕超出影片时长。')
      return
    }
    setLoopError('')
    setMarkA(null)
    setPlaybackLoop({ startMs, endMs, cueId })
    seek(startMs)
    void video.play().catch(() => setLoopError('点击视频播放键开始复读。'))
  }

  function setB() {
    const video = audioRef.current
    if (markA === null || !video || video.readyState < 1) return
    const b = positionMs(video)
    if (b <= markA + 250) {
      setLoopError('B 点需比 A 点至少晚 0.25 秒。')
      return
    }
    setLoopError('')
    setPlaybackLoop({ startMs: markA, endMs: b })
    seek(markA)
    void video.play().catch(() => setLoopError('点击视频播放键开始复读。'))
  }

  function locateSubtitle(positionMs: number) {
    setQuery('')
    setSubtitlePosition({ positionMs })
  }

  function review(item: TheaterStudyItem) {
    const cue = cues.find((value) => matchesTheaterStudyCue(item, value))
    const end = savedTheaterCueEnd(item)
    locateSubtitle(cue?.startMs ?? item.position_ms)
    if (cue) loopCue(cue)
    else if (end !== undefined) loopRange(item.position_ms, end)
    else {
      setPlaybackLoop(null)
      seek(item.position_ms)
    }
  }

  function pausePreview() {
    previewEnd.current = null
    audioRef.current?.pause()
  }

  function openSubtitleEditor(selection: TheaterSubtitleSelection) {
    pausePreview()
    setPlaybackLoop(null)
    setMarkA(null)
    setEditingCue(selection)
  }

  async function previewSubtitle(startMs: number, endMs: number) {
    const video = audioRef.current
    if (!video || video.readyState < 1 || !Number.isFinite(video.duration)) return false
    const end = Math.min(endMs, Math.floor(video.duration * 1000))
    if (end <= startMs) return false
    previewEnd.current = end
    seek(startMs)
    try {
      await video.play()
      return true
    } catch {
      if (previewEnd.current === end) previewEnd.current = null
      return false
    }
  }

  const videoDuration = audioRef.current?.duration
  const durationMs =
    typeof videoDuration === 'number' && Number.isFinite(videoDuration)
      ? Math.floor(videoDuration * 1000)
      : null

  function changeRate(value: string) {
    if (audioRef.current) audioRef.current.playbackRate = Number(value)
    setRate(value)
  }

  function renderSubtitleList(editing?: SubtitleListEditing) {
    return (
      <>
        <TextField.Root
          size="3"
          radius="full"
          placeholder="搜索中英文字幕"
          aria-label="搜索中英文字幕"
          value={query}
          onChange={(event) => {
            setQuery(event.target.value)
            setSubtitlePosition(null)
          }}
        >
          <TextField.Slot><Search size={18} aria-hidden="true" /></TextField.Slot>
        </TextField.Root>
        {filtered.length ? (
          <TheaterSubtitleTimeline
            key={queryText}
            cues={filtered}
            positionRequest={subtitlePosition}
            playbackIndex={queryText || editingCue ? null : Math.max(0, dialogueIndex)}
            seekRevision={seekRevision}
          >
            {(cue, previous) => {
              const stamp = theaterTime(cue.startMs)
              const highlighted = highlightedCueId === cue.id
              const looping = loop?.cueId === cue.id
              const continuation = !queryText && continuesSubtitle(cue, previous)
              const language = cue.en ? 'en' : 'zh'
              const index = cue.sourceCues?.[language]?.[0]
              const step = editor?.precision[language]
              return (
                <li
                  key={cue.id}
                  aria-current={highlighted ? 'true' : undefined}
                  className={styles.subtitle}
                  data-continuation={continuation || undefined}
                >
                  <div className={styles.subtitleTools}>
                    <Button
                      type="button"
                      size={editing ? '1' : '2'}
                      variant="soft"
                      color={highlighted ? 'amber' : 'gray'}
                      data-soft-outline="none"
                      className="min-h-11 w-16 max-w-full min-w-0 rounded-sm px-0! whitespace-nowrap tabular-nums @[18rem]:w-24"
                      aria-label={'跳到 ' + stamp + '，' + (cue.en ?? cue.zh)}
                      onClick={() => chooseCue(cue)}
                    >
                      {highlighted && <Volume2 size={16} className="hidden @[18rem]:block" aria-hidden="true" />}
                      {stamp.padStart(5, '0')}
                    </Button>
                    <CueActionStrip label={stamp + ' 的字幕操作'}>
                      <span>
                        <IconButton
                          type="button"
                          size="1"
                          variant={looping ? 'soft' : 'ghost'}
                          color={looping ? undefined : 'gray'}
                          title="单句复读"
                          data-soft-outline="none"
                          aria-label={`复读 ${stamp} 的台词`}
                          aria-pressed={looping}
                          disabled={reading || videoError}
                          onClick={() => (looping ? setPlaybackLoop(null) : loopCue(cue))}
                        >
                          <RotateCw size={18} aria-hidden="true" />
                        </IconButton>
                      </span>
                      <span>{favoriteButton(cue)}</span>
                      {editing && (
                        <span>
                          <DropdownMenu.Root>
                            <DropdownMenu.Trigger>
                              <IconButton
                                type="button"
                                size="1"
                                variant="ghost"
                                color="gray"
                                className="rounded-sm"
                                data-soft-outline="none"
                                title="更多操作"
                                aria-label={stamp + ' · 更多操作'}
                                disabled={editing.locked}
                              >
                                <Ellipsis size={18} aria-hidden="true" />
                              </IconButton>
                            </DropdownMenu.Trigger>
                            <DropdownMenu.Content size="1" align="end">
                              {subtitleActions.map(({ action, label, Icon }) => (
                                <DropdownMenu.Item
                                  key={action}
                                  color={action === 'remove' ? 'red' : undefined}
                                  disabled={
                                    index === undefined ||
                                    !step ||
                                    !canApplyTheaterCueAction(tracks[language], index, step, action)
                                  }
                                  onSelect={() => {
                                    if (index === undefined) return
                                    if (action === 'edit') openSubtitleEditor(cue)
                                    else editing.applyShortcut(language, index, action)
                                  }}
                                >
                                  <Icon size={15} aria-hidden="true" />
                                  {action === 'edit'
                                    ? label
                                    : theaterLanguageLabel[language] + ' · ' + label}
                                </DropdownMenu.Item>
                              ))}
                            </DropdownMenu.Content>
                          </DropdownMenu.Root>
                        </span>
                      )}
                    </CueActionStrip>
                  </div>
                  <div className="mt-1 min-w-0 space-y-1 wrap-break-word whitespace-pre-wrap">
                    {cueText(cue, { highlighted })}
                  </div>
                  {cueDetails(cue)}
                </li>
              )
            }}
          </TheaterSubtitleTimeline>
        ) : (
          <Text size="2" color="gray">
            {queryText ? '没有匹配的字幕。' : '没有可显示的字幕。'}
          </Text>
        )}
      </>
    )
  }

  return (
    <Flex direction="column" gap="3" className="min-w-0 lg:min-h-0 lg:flex-1 lg:gap-2">
      <header className={styles.navigation}>
        <PageBreadcrumb variant="inline" />
        <h1 className={styles.title} title={film.title}>
          <Star size={17} fill="var(--cinema-gold)" aria-hidden="true" />
          <span className="truncate">{film.title}</span>
        </h1>
        {!reading && isBuffering && !videoError && (
          <span role="status" className="flex items-center gap-1">
            <Spinner size="2" />
            <span className="sr-only text-sm sm:not-sr-only">正在缓冲…</span>
          </span>
        )}
        {!listOpen && (
          <Button
            type="button"
            variant="soft"
            color="gray"
            className="min-h-11 min-w-11 shrink-0"
            aria-expanded={false}
            aria-label="展开字幕列表"
            title="展开字幕列表"
            onClick={() => setListOpen(true)}
          >
            <PanelRightOpen size={18} aria-hidden="true" />
            <span className="hidden sm:inline">字幕列表</span>
          </Button>
        )}
      </header>
      <div ref={workspaceRef} className={styles.workspace} data-list-open={listOpen}>
        <StickerCard
          as="section"
          aria-label="影片播放器"
          size="none"
          className="min-w-0 lg:col-start-1 lg:row-start-1 lg:flex lg:min-h-0 lg:flex-col lg:self-stretch lg:overflow-y-auto"
        >
          <div ref={screenRef} className={styles.screen}>
            {reading ? (
              <div className="bg-kid-paper flex aspect-video w-full">
                <LoadingOverlay visible placement="content" />
              </div>
            ) : (
              <video
                key={source}
                ref={audioRef}
                src={
                  source === 'hls'
                    ? undefined
                    : mediaRoot + '/video' + (source === 'copy' ? '?copy=1' : '')
                }
                controls
                playsInline
                preload="metadata"
                aria-label={film.title}
                className={styles.video}
                onPlay={play}
                onPause={pause}
                onWaiting={() => setIsBuffering(true)}
                onPlaying={(event) => {
                  setIsBuffering(false)
                  inspectInternalAudio(event.currentTarget)
                }}
                onLoadedData={(event) => inspectInternalAudio(event.currentTarget)}
                onTimeUpdate={(event) => tick(event.currentTarget)}
                onLoadedMetadata={(event) => {
                  setIsBuffering(false)
                  inspectInternalAudio(event.currentTarget)
                  event.currentTarget.playbackRate = Number(rate)
                  const previousPosition = switchPosition.current
                  if (
                    previousPosition !== null &&
                    Number.isFinite(event.currentTarget.duration)
                  ) {
                    switchPosition.current = null
                    restored.current = resume
                    event.currentTarget.currentTime = Math.min(
                      previousPosition,
                      Math.max(0, event.currentTarget.duration - 0.1),
                    )
                  } else applyResume()
                  applyCaptions()
                }}
                onSeeking={(event) => {
                  const position = positionMs(event.currentTarget)
                  const activeLoop = loopRef.current
                  if (
                    activeLoop &&
                    (position < activeLoop.startMs - 100 || position > activeLoop.endMs + 250)
                  )
                    setPlaybackLoop(null)
                }}
                onSeeked={(event) => {
                  setTime(positionMs(event.currentTarget))
                  setSeekRevision((revision) => revision + 1)
                  flush()
                }}
                onEnded={(event) => {
                  const activeLoop = loopRef.current
                  if (activeLoop) {
                    const video = event.currentTarget
                    video.currentTime = activeLoop.startMs / 1000
                    void video.play().catch(() => setLoopError('点击视频播放键继续复读。'))
                  } else pause()
                }}
                onError={failPlaybackSource}
              >
                <TheaterCaptionTracks captions={captions} caption={caption} onLoad={applyCaptions} />
              </video>
            )}
            {external.active && (
              <audio
                key={'external:' + source}
                ref={external.externalRef}
                src={mediaRoot + '/audio'}
                preload="metadata"
                onError={external.onError}
                onVolumeChange={(event) => external.onVolumeChange(event.currentTarget)}
              />
            )}
          </div>
          <Flex direction="column" gap="3" className="p-3 empty:hidden">
            {external.active && external.blocked && (
              <Button size="1" variant="soft" className="self-start" onClick={external.retry}>
                播放外部音轨
              </Button>
            )}
            {audioRequested && external.failed && (
              <Flex gap="2" wrap="wrap" align="center">
                <Text role="status" size="2">
                  外部音轨无法播放，已切回内置音轨。
                </Text>
                <Button size="1" variant="soft" onClick={external.retry}>
                  重试外部音轨
                </Button>
              </Flex>
            )}
            {videoError && (
              <Flex gap="2" align="center" wrap="wrap">
                <Text role="alert" size="2">
                  {film.format === 'mp4' || film.hasPlaybackCopy
                    ? '影片播放失败。若重试仍失败，请家长核对文件或网盘授权。'
                    : '当前无法播放这部影片，请家长检查网盘转码或关联 MP4 播放副本。'}
                </Text>
                <Button variant="soft" onClick={onReload}>
                  重新打开
                </Button>
              </Flex>
            )}
            {message && (
              <Flex gap="2" align="center" wrap="wrap">
                <Text role="status" size="2">
                  {message}
                </Text>
                <Button
                  variant="soft"
                  onClick={() => {
                    audioRef.current?.pause()
                    setPlaybackLoop(null)
                    void reload()
                  }}
                >
                  读取云端进度
                </Button>
                {message.startsWith('暂时无法保存') && (
                  <Button variant="soft" onClick={flush}>
                    重试保存
                  </Button>
                )}
              </Flex>
            )}
          </Flex>
        </StickerCard>

        <StickerCard
          as="section"
          aria-label="播放工具"
          size="none"
          className="@container sticky bottom-[calc(env(safe-area-inset-bottom)+0.5rem)] z-20 order-last min-w-0 p-2 lg:static lg:order-none lg:col-start-1 lg:row-start-2 lg:py-1.5"
        >
          <div className={styles.controls}>
            <IconButton
              type="button"
              size="2"
              variant="soft"
              color="gray"
              data-soft-outline="none"
              aria-label="上一句"
              title="上一句"
              disabled={!cues.length || reading || videoError}
              onClick={() => navigateCue(-1)}
            >
              <ChevronDown size={21} aria-hidden="true" className="rotate-90" />
            </IconButton>
            <Button
              type="button"
              size="2"
              aria-label={playing ? '暂停' : '播放'}
              disabled={reading || videoError}
              onClick={() => {
                const video = audioRef.current
                if (!video) return
                setLoopError('')
                if (video.paused)
                  void video.play().catch(() => setLoopError('请点击画面中的播放按钮。'))
                else video.pause()
              }}
            >
              {playing ? (
                <Pause size={19} fill="currentColor" aria-hidden="true" />
              ) : (
                <Play size={19} fill="currentColor" aria-hidden="true" />
              )}
              <span className={styles.wide}>{playing ? '暂停' : '播放'}</span>
            </Button>
            <IconButton
              type="button"
              size="2"
              variant="soft"
              color="gray"
              data-soft-outline="none"
              aria-label="下一句"
              title="下一句"
              disabled={atOrBefore >= cues.length - 1 || reading || videoError}
              onClick={() => navigateCue(1)}
            >
              <ChevronDown size={21} aria-hidden="true" className="-rotate-90" />
            </IconButton>
            <Button
              type="button"
              size="2"
              variant={loop?.cueId ? 'solid' : 'soft'}
              data-soft-outline="none"
              aria-label="单句复读"
              aria-pressed={Boolean(loop?.cueId)}
              disabled={!repeatCue || reading || videoError}
              onClick={() => {
                if (loop?.cueId) setPlaybackLoop(null)
                else if (repeatCue) loopCue(repeatCue)
              }}
            >
              <RotateCw size={17} aria-hidden="true" className={styles.wide} />
              <span>
                <span className={styles.wide}>单句</span>复读
              </span>
            </Button>
            <DropdownMenu.Root>
              <DropdownMenu.Trigger>
                <Button
                  type="button"
                  size="2"
                  variant={markA === null ? 'soft' : 'solid'}
                  color={markA === null ? 'gray' : 'amber'}
                  data-soft-outline="none"
                  aria-label="AB 复读"
                >
                  AB
                </Button>
              </DropdownMenu.Trigger>
              <DropdownMenu.Content size="1" align="end">
                <DropdownMenu.Item
                  disabled={reading || videoError}
                  onSelect={() => {
                    if (!audioRef.current) return
                    setPlaybackLoop(null)
                    setLoopError('')
                    setMarkA(positionMs(audioRef.current))
                  }}
                >
                  设置 A 点
                </DropdownMenu.Item>
                <DropdownMenu.Item
                  disabled={markA === null || reading || videoError}
                  onSelect={setB}
                >
                  设置 B 点
                </DropdownMenu.Item>
                {markA !== null && (
                  <DropdownMenu.Item
                    onSelect={() => {
                      setPlaybackLoop(null)
                      setMarkA(null)
                      setLoopError('')
                    }}
                  >
                    清除 AB
                  </DropdownMenu.Item>
                )}
              </DropdownMenu.Content>
            </DropdownMenu.Root>
            <TheaterPlaybackSettings
              languages={film.languages}
              caption={caption}
              onCaptionChange={setCaption}
              rate={rate}
              onRateChange={changeRate}
              hasExternalAudio={film.hasExternalAudio}
              audioMode={audioMode}
              onAudioModeChange={(value) => {
                setAudioMode(value)
                external.retry()
              }}
              externalMuted={external.active ? external.muted : null}
              onToggleExternalMute={external.toggleMute}
            />
          </div>
          {markA !== null && (
            <Text as="div" size="1" color="gray" className="mt-2 px-1 tabular-nums">
              A {theaterTime(markA)}
              {loop && !loop.cueId ? ' · B ' + theaterTime(loop.endMs) + ' · AB 复读' : ''}
            </Text>
          )}
          {loopError && (
            <Text as="div" role="alert" size="2" color="red" className="mt-2 px-1">
              {loopError}
            </Text>
          )}
        </StickerCard>

        <StickerCard
          as="section"
          aria-label="当前台词"
          size="sm"
          className={styles.dialoguePanel}
        >
          <Flex
            gap="1"
            align="center"
            justify="between"
            wrap="wrap"
            className="shrink-0 lg:flex-col lg:flex-nowrap lg:justify-center"
          >
            <Flex gap="2" align="center" className={listOpen ? 'lg:sr-only' : 'shrink-0 whitespace-nowrap'}>
              <Volume2
                size={20}
                aria-hidden="true"
                className={
                  playing && !isBuffering && current?.id === dialogueCue?.id && dialogueCue
                    ? styles.live
                    : 'text-text-muted'
                }
              />
              <Heading as="h2" size="4">
                当前台词
              </Heading>
            </Flex>
            {dialogueCue && (
              <CueActionStrip label="当前台词操作">
                <span>
                  {!dialogueNotice && dialogueCue.en && dialogueCue.zh && (
                    <IconButton
                      type="button"
                      size="1"
                      color="gray"
                      variant={showTranslation ? 'soft' : 'ghost'}
                      aria-pressed={showTranslation}
                      data-soft-outline="none"
                      title={showTranslation ? '隐藏译文' : '显示译文'}
                      aria-label="显示当前句译文"
                      onClick={() =>
                        setTranslationCueId(showTranslation ? null : dialogueCue.id)
                      }
                    >
                      {showTranslation ? (
                        <EyeOff size={18} aria-hidden="true" />
                      ) : (
                        <Eye size={18} aria-hidden="true" />
                      )}
                    </IconButton>
                  )}
                </span>
                <span>
                  {!dialogueNotice && (
                    <IconButton
                      type="button"
                      size="1"
                      variant={dialogueLooping ? 'soft' : 'ghost'}
                      color={dialogueLooping ? undefined : 'gray'}
                      title="单句复读"
                      data-soft-outline="none"
                      aria-label="复读当前台词"
                      aria-pressed={dialogueLooping}
                      disabled={reading || videoError}
                      onClick={() =>
                        dialogueLooping ? setPlaybackLoop(null) : loopCue(dialogueCue)
                      }
                    >
                      <RotateCw size={18} aria-hidden="true" />
                    </IconButton>
                  )}
                </span>
                <span>
                  <Button
                    type="button"
                    size="1"
                    variant="ghost"
                    color="gray"
                    title="切换倍速"
                    className="font-bold tabular-nums"
                    aria-label={`当前 ${rate} 倍，切换到 ${rate === '0.8' ? '1' : '0.8'} 倍`}
                    onClick={() => changeRate(rate === '0.8' ? '1' : '0.8')}
                  >
                    {rate === '1' ? '1.0' : rate}×
                  </Button>
                </span>
                <span>{favoriteButton(dialogueCue)}</span>
              </CueActionStrip>
            )}
          </Flex>
          {dialogueCue ? (
            <ul
              ref={dialogueList}
              className="relative mt-1 grid min-w-0 content-start gap-1 lg:min-h-0 lg:overflow-y-auto lg:overscroll-contain lg:[scrollbar-width:thin]"
            >
              {dialogueCues.map((cue) => {
                const isCurrent = cue.id === dialogueCue.id
                const highlighted = highlightedCueId === cue.id
                const stamp = theaterTime(cue.startMs)
                const details = cueDetails(cue, 'current')
                return (
                  <li
                    key={cue.id}
                    aria-current={isCurrent ? 'true' : undefined}
                    className={listOpen && !isCurrent ? `${styles.dialogue} lg:hidden` : styles.dialogue}
                    data-highlighted={highlighted || undefined}
                  >
                    <Flex align="start" gap="2">
                      <Button
                        type="button"
                        size="1"
                        variant={highlighted ? 'soft' : 'ghost'}
                        color={highlighted ? 'amber' : 'gray'}
                        data-soft-outline="none"
                        className="m-0! min-h-11 w-16 shrink-0 tabular-nums"
                        aria-label={`跳到 ${stamp} 的台词`}
                        disabled={reading || videoError}
                        onClick={() => chooseCue(cue)}
                      >
                        {stamp.padStart(5, '0')}
                      </Button>
                      <div className="min-w-0 flex-1 self-center space-y-1 py-1 wrap-break-word whitespace-pre-wrap">
                        {cueText(cue, {
                          surface: 'current',
                          highlighted,
                          showTranslation: highlighted && showTranslation,
                        })}
                      </div>
                    </Flex>
                    {details}
                  </li>
                )
              })}
            </ul>
          ) : (
            <Text as="div" size="2" color="gray" className="mt-2">
              当前播放位置暂无台词。
            </Text>
          )}
        </StickerCard>

        {listOpen && (
          <StickerCard
            as="section"
            aria-label="字幕列表"
            size="sm"
            className="@container min-w-0 lg:col-start-2 lg:row-span-3 lg:row-start-1 lg:min-h-0 lg:self-stretch lg:overflow-y-auto lg:overscroll-contain lg:[scrollbar-width:thin]"
          >
            <Flex direction="column" gap="3" className="lg:h-full lg:gap-2 lg:[&>*]:shrink-0">
              <Flex gap="2" align="center" justify="between">
                <Flex gap="2" align="center" wrap="wrap">
                  <List className={styles.live} size={20} aria-hidden="true" />
                  <Heading as="h2" size="4">字幕列表</Heading>
                  <Badge radius="full" color="amber">{filtered.length} 句</Badge>
                </Flex>
                <IconButton
                  type="button"
                  size="3"
                  variant="soft"
                  color="gray"
                  data-soft-outline="none"
                  className="min-h-11 min-w-11"
                  aria-expanded={true}
                  aria-label="收起字幕列表"
                  title="收起字幕列表"
                  onClick={() => {
                    pausePreview()
                    setEditingCue(null)
                    setListOpen(false)
                  }}
                >
                  <PanelRightClose size={19} aria-hidden="true" />
                </IconButton>
              </Flex>
              <Flex gap="2" wrap="wrap">
                {cues.length > 0 && (
                  <Button
                    type="button"
                    variant="soft"
                    color="gray"
                    data-soft-outline="none"
                    className="min-h-11 grow"
                    onClick={() => locateSubtitle((current ?? dialogueCue)?.startMs ?? time)}
                  >
                    <Target size={17} aria-hidden="true" />
                    <span>定位<span className="sr-only @[18rem]:not-sr-only">播放位置</span></span>
                  </Button>
                )}
                {recordsButton}
              </Flex>
              {feedback}
              {records}
              {canEdit && editor ? (
                <TheaterSubtitleEditor
                  filmId={film.id}
                  userId={userId}
                  tracks={tracks}
                  selection={editingCue}
                  editor={editor}
                  openInsert={() => openSubtitleEditor('insert')}
                  playback={{
                    time,
                    duration: durationMs,
                    position: () => (audioRef.current ? positionMs(audioRef.current) : time),
                    preview: previewSubtitle,
                    pause: pausePreview,
                    seek,
                  }}
                  closeEditor={() => {
                    pausePreview()
                    setEditingCue(null)
                  }}
                  onTracksChange={(subtitles) => {
                    if (loopRef.current?.cueId) setPlaybackLoop(null)
                    onTracksChange(subtitles)
                  }}
                  renderList={renderSubtitleList}
                />
              ) : (
                renderSubtitleList()
              )}
            </Flex>
          </StickerCard>
        )}
      </div>
    </Flex>
  )
}
