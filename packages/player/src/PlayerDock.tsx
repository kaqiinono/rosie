'use client'

import { useId, useState, type ReactNode } from 'react'
import Link from 'next/link'
import clsx from 'clsx'
import type { PlaylistPlayer } from './usePlaylistPlayer'
import type { LoopMode } from './audio-manager-types'
import type { PlaybackProgramController } from './usePlaybackProgram'

const LOOP_MODE_LABEL: Record<LoopMode, string> = { order: '顺序', one: '单曲', all: '列表' }

type Props = {
  player?: PlaylistPlayer
  /** A finite assessment program exposes status only; transport commands stay in the engine. */
  program?: PlaybackProgramController
  /** 当前曲是否已在「我的最爱」。省略则不渲染收藏桃心（例如 reading 自管队列、无收藏夹）。 */
  isFavorite?: boolean
  /** 由调用方接 collections.toggleFavorite(player.current)。省略则隐藏桃心。 */
  onToggleFavorite?: () => void
  theme?: 'dark' | 'light'
  /** Opt in to a seek bar without changing existing dock layouts. */
  showProgress?: boolean
  /** Source times for a bounded segment in the ordinary seek bar. */
  progressRange?: { start: number; end: number }
  /** Quiet playback removes decorative highlights, glow and repeated animation. */
  appearance?: 'default' | 'quiet'
  /** Inline playback stays in document flow, including its queue and video. */
  placement?: 'floating' | 'inline'
  density?: 'normal' | 'compact' | 'toolbar'
  showSingleTrackControls?: boolean
  playLoading?: boolean
  onTogglePlayback?: () => void
  fallbackLabel?: string
  onClose?: () => void
  /** Optional caller action next to the seek slider in the toolbar. */
  primaryControls?: ReactNode
  /** Optional feature-specific actions for the ordinary transport row. */
  extraControls?: ReactNode
  /** Optional actions beside the stop button. */
  trailingControls?: ReactNode
}

/**
 * 全站唯一的播放器视图。它渲染唯一的媒体元素（用 <video> 同时兼容纯音频与视频，
 * 纯音频时隐藏画面、视频时弹出浮层），并把 player.audioRef 绑上去。
 * 视觉：暖橙拟物条，两种主题共用同一橙色外观，仅外发光略有差异。
 */
export default function PlayerDock({
  player,
  program,
  isFavorite,
  onToggleFavorite,
  showProgress = false,
  progressRange,
  appearance = 'default',
  placement = 'floating',
  density = 'normal',
  showSingleTrackControls = false,
  playLoading = false,
  onTogglePlayback,
  fallbackLabel,
  onClose,
  primaryControls,
  extraControls,
  trailingControls,
}: Props) {
  const [videoMinimized, setVideoMinimized] = useState(false)
  const [showQueue, setShowQueue] = useState(false)
  const [position, setPosition] = useState(0)
  const [duration, setDuration] = useState(0)
  const [toolbarExpanded, setToolbarExpanded] = useState(false)
  const toolbarDetailsId = useId()

  if (program) {
    const { audioRef, status, label } = program
    return <section aria-label="听力播放" className="flex flex-col gap-2">
      <video ref={audioRef} hidden playsInline preload="none" />
      <p className="text-sm" role="status" aria-live="polite">{status === 'playing' ? '正在播放' : status === 'waiting' ? '作答等待' : status === 'ended' ? '播放完成，请手动提交' : status === 'failed' ? '播放中断，请申请恢复' : '等待播放'} · {label}</p>
    </section>
  }
  if (!player) return null

  // Destructure so render only reads state/callbacks, not the ref-bearing player object.
  const {
    audioRef,
    queue,
    index,
    current,
    isPlaying,
    isPaused,
    loopMode,
    loopCount,
    togglePause,
    prev,
    next,
    jumpTo,
    removeAt,
    cycleLoopMode,
    cycleLoopCount,
    stop,
    onEnded,
    notifyPlay,
    notifyPause,
  } = player

  const isVideo = current?.mediaType === 'video'
  const showVideoOverlay = isVideo && !videoMinimized
  const live = isPlaying && !isPaused
  const loopActive = loopMode !== 'order'

  const total = queue.length
  const quiet = appearance === 'quiet'
  const inline = placement === 'inline'
  const toolbar = density === 'toolbar'
  const showQueueControls = !toolbar || total > 1 || showSingleTrackControls
  const comfortable = quiet || inline
  const touchTarget = toolbar
    ? 'min-h-9 min-w-9 [@media(pointer:coarse)]:min-h-11 [@media(pointer:coarse)]:min-w-11'
    : comfortable ? 'min-h-11 min-w-11' : undefined

  const progressStart = progressRange?.start ?? 0
  const progressDuration = Math.max(0, Math.min(duration, progressRange?.end ?? duration) - progressStart)
  const progressPosition = Math.max(0, Math.min(position - progressStart, progressDuration))
  const elapsedLabel = formatPlaybackTime(progressPosition)
  const durationLabel = formatPlaybackTime(progressDuration)
  const timeLabel = `${elapsedLabel} / ${durationLabel}`
  const canPause = onTogglePlayback ? live : !isPaused
  const playButton = (
    <PrimaryDial label={canPause ? '暂停' : '继续播放'} onClick={onTogglePlayback ?? togglePause}
      loading={toolbar && playLoading} pulse={live && !quiet} touchTarget={touchTarget} lowProfile={toolbar}>
      {canPause ? <PauseIcon /> : <PlayIcon />}
    </PrimaryDial>
  )
  const progressSlider = showProgress && (
    <input // native-ok: 该包不能依赖 @rosie/ui
      type="range"
      min={0}
      max={progressDuration || 1}
      step={0.1}
      value={progressPosition}
      disabled={!progressDuration}
      aria-label="播放进度"
      aria-valuetext={timeLabel}
      onChange={(event) => {
        const element = audioRef.current
        if (!element || !progressDuration) return
        const target = progressStart + Math.min(progressDuration, Math.max(0, Number(event.currentTarget.value)))
        seekMedia(element, target)
        setPosition(target)
      }}
      className={clsx('flex-1 cursor-pointer accent-orange-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-950 disabled:cursor-wait',
        toolbar ? 'h-9 min-w-0 [@media(pointer:coarse)]:h-11' : comfortable ? 'h-11 min-w-11' : 'h-6 min-w-0')}
    />
  )

  const queuePanel = showQueue && (
    <div className={clsx('pointer-events-auto mx-auto mb-2 overflow-hidden rounded-2xl bg-[#1b1410] ring-1 ring-white/10', !toolbar && 'max-w-2xl')}>
      <div className="flex items-center justify-between border-b border-white/10 px-4 py-2">
        <span className="text-[12px] font-bold text-white/85">播放列表 · {total}</span>
        {/* native-ok: 该包不能依赖 @rosie/ui */}
        <button
          type="button"
          onClick={() => setShowQueue(false)}
          aria-label="收起播放列表"
          title="收起播放列表"
          className={clsx('rounded-full px-2 py-0.5 font-bold text-white/55 transition hover:bg-white/10 hover:text-white', touchTarget, comfortable ? 'text-xs' : 'text-[11px]')}
        >
          {toolbar ? <CloseIcon /> : '收起'}
        </button>
      </div>
      <ul className={clsx('overflow-y-auto p-1.5', toolbar ? 'max-h-[min(14dvh,7rem)]' : 'max-h-[44vh]')}>
        {queue.map((t, i) => {
          const playing = i === index
          return (
            <li key={`${t.url}-${i}`} className="flex items-center gap-1">
              {/* native-ok: 该包不能依赖 @rosie/ui */}
              <button
                type="button"
                onClick={() => jumpTo(i)}
                className={clsx(
                  'flex min-w-0 flex-1 items-center gap-2 rounded-lg px-2.5 py-2 text-left transition',
                  comfortable && 'min-h-11',
                  playing ? 'bg-orange-400/15' : 'hover:bg-white/5',
                )}
              >
                <span
                  className={clsx(
                    'w-5 shrink-0 text-center font-mono',
                    comfortable ? 'text-xs' : 'text-[11px]',
                    playing ? 'text-orange-300' : 'text-white/35',
                  )}
                >
                  {playing ? '♪' : i + 1}
                </span>
                <span
                  className={clsx(
                    'truncate text-[13px]',
                    playing ? 'font-bold text-orange-200' : 'text-white/80',
                  )}
                >
                  {t.label}
                </span>
              </button>
              {/* native-ok: 该包不能依赖 @rosie/ui */}
              <button
                type="button"
                onClick={() => removeAt(i)}
                aria-label="从播放列表移除"
                title="移除"
                className={clsx('flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[12px] text-white/40 transition hover:bg-red-500/20 hover:text-red-300', touchTarget)}
              >
                <CloseIcon />
              </button>
            </li>
          )
        })}
      </ul>
    </div>
  )

  return (
    <>
      {/* 媒体元素始终挂载；inline 视频留在文档流，纯音频仅隐藏画面。 */}
      <div
        inert={!showVideoOverlay}
        className={inline
          ? clsx('relative mx-auto w-full max-w-2xl overflow-hidden rounded-2xl bg-black', !showVideoOverlay && 'hidden')
          : 'fixed z-40 overflow-hidden rounded-2xl bg-black transition-all duration-300'}
        style={
          inline ? undefined : showVideoOverlay
            ? {
                bottom: '88px',
                right: '16px',
                width: '280px',
                boxShadow: '0 3px 0 rgba(0,0,0,0.45)',
                opacity: 1,
              }
            : { bottom: '-400px', right: '16px', width: '280px', opacity: 0, pointerEvents: 'none' }
        }
      >
        <video
          ref={audioRef}
          className="block max-h-[200px] w-full object-contain"
          preload="none"
          playsInline
          onEnded={onEnded}
          onPlay={notifyPlay}
          onPause={notifyPause}
          onLoadStart={() => {
            if (!showProgress) return
            setPosition(0)
            setDuration(0)
          }}
          onTimeUpdate={(event) => {
            if (showProgress) setPosition(event.currentTarget.currentTime)
          }}
          onDurationChange={(event) => {
            if (!showProgress) return
            const value = event.currentTarget.duration
            setDuration(Number.isFinite(value) && value > 0 ? value : 0)
          }}
        />
        <div className="flex items-center justify-between bg-black/60 px-3 py-1.5">
          <span className={clsx('truncate font-bold text-white/80', comfortable ? 'text-xs' : 'text-[11px]')}>{current?.label}</span>
          {/* native-ok: 该包不能依赖 @rosie/ui */}
          <button
            type="button"
            onClick={() => setVideoMinimized(true)}
            className={clsx('ml-2 shrink-0 rounded px-1.5 py-0.5 font-bold text-white/60 transition hover:bg-white/10 hover:text-white', touchTarget, comfortable ? 'text-xs' : 'text-[10px]')}
          >
            收起
          </button>
        </div>
      </div>

      {/* 底部停靠条（队列空时不显示；上面的媒体元素始终挂载，保证首次播放可控制） */}
      {density === 'compact' && <section aria-label="媒体播放器" className="w-full rounded-2xl border-2 border-amber-700 bg-amber-100 px-3 py-2 text-amber-950">
        <div className="flex items-center justify-between gap-2">
          <span className="min-w-0 truncate text-sm font-bold">{current?.label ?? fallbackLabel ?? '正在准备播放…'}</span>
          {/* native-ok: player cannot depend on ui */}
          <button type="button" aria-label="关闭播放器" className="min-h-11 min-w-11 rounded-full text-xl" onClick={() => { stop(); onClose?.() }}>×</button>
        </div>
        <div className="flex items-center gap-2">
          {/* native-ok: player cannot depend on ui */}
          <button type="button" aria-label={playLoading ? '媒体加载中' : live ? '暂停' : '播放'}
            aria-busy={playLoading || undefined} disabled={!current || playLoading} onClick={onTogglePlayback ?? togglePause}
            className="grid min-h-11 min-w-11 place-items-center rounded-full bg-amber-300">
            {playLoading ? <span aria-hidden="true" className="size-4 rounded-full border-2 border-current border-r-transparent motion-safe:animate-spin" /> : live ? 'Ⅱ' : '▶'}
          </button>
          {/* native-ok: player cannot depend on ui */}
          <input type="range" aria-label="播放进度" className="min-w-0 flex-1 accent-amber-700" min={0} max={duration || 1} step={0.1} value={Math.min(position, duration || 1)} disabled={!duration} onChange={event => { if (audioRef.current) seekMedia(audioRef.current, Number(event.target.value)) }} />
          <span className="text-xs tabular-nums">{formatPlaybackTime(position)} / {formatPlaybackTime(duration)}</span>
        </div>
      </section>}
      {total > 0 && density !== 'compact' && (
        <div className={inline ? 'relative w-full' : 'pointer-events-none fixed inset-x-0 bottom-0 z-50 px-3 pb-3'}>
          {!toolbar && queuePanel}

          <div
            className={clsx(
              'pointer-events-auto relative isolate mx-auto flex overflow-hidden ring-1 ring-orange-600/40',
              toolbar ? 'max-h-[var(--player-toolbar-max-height,none)] flex-col-reverse rounded-2xl'
                : 'max-w-2xl flex-col gap-2 rounded-[1.6rem] px-2.5 py-2.5',
              !toolbar && !inline && 'sm:flex-row sm:items-center sm:gap-2 sm:py-2',
            )}
            style={{
              background: '#f59e0b',
              boxShadow: '0 4px 0 #b45309',
              animation: live && !quiet ? 'var(--animate-player-glow)' : undefined,
            }}
          >
            {!quiet && <span
              aria-hidden
              className={clsx(
                'pointer-events-none absolute inset-x-4 top-0 h-px',
                live ? 'bg-white' : 'bg-white/40',
              )}
            />}

            {toolbar && <div className="relative flex shrink-0 items-center gap-2 px-2 py-1">
              {playButton}
              {progressSlider}
              {primaryControls}
              <button // native-ok: 该包不能依赖 @rosie/ui
                type="button"
                aria-controls={toolbarDetailsId}
                aria-expanded={toolbarExpanded}
                aria-label={toolbarExpanded ? '收起播放选项' : '展开播放选项'}
                title={toolbarExpanded ? '收起播放选项' : '展开播放选项'}
                className={clsx('grid shrink-0 place-items-center rounded-full bg-white text-orange-950', touchTarget)}
                onClick={() => setToolbarExpanded((expanded) => !expanded)}>
                <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"
                  strokeLinecap="round" strokeLinejoin="round" className={toolbarExpanded ? 'rotate-180' : undefined}>
                  <path d="m6 15 6-6 6 6" />
                </svg>
              </button>
            </div>}

            <div id={toolbar ? toolbarDetailsId : undefined} hidden={toolbar && !toolbarExpanded}
              className={toolbar ? 'min-h-0 overflow-y-auto overscroll-contain border-b border-orange-900/20 px-2 py-1' : 'contents'}>
              {toolbar && queuePanel}
              {/* 信息行：均衡器 + 曲目（小屏单独占一行） */}
              <div className={clsx('flex min-w-0 items-center gap-2', toolbar ? 'py-1' : 'sm:flex-1')}>
                {/* 均衡器 */}
                {!toolbar && <Equalizer live={live} quiet={quiet} />}

                {/* 曲目信息 */}
                <div className={clsx('relative min-w-0 flex-1 leading-tight', toolbar && 'flex items-center gap-1.5')}>
                  <div className={clsx('flex items-center gap-1.5', toolbar && 'min-w-0 flex-1')}>
                    <span title={toolbar ? current?.label : undefined}
                      className={clsx('truncate text-[13px] font-extrabold', toolbar ? 'text-orange-950' : 'text-white drop-shadow-[0_1px_0_rgba(0,0,0,0.12)]')}>
                      {current?.label ?? '—'}
                    </span>
                    {current?.refLink && (
                      <Link
                        href={current.refLink}
                        title="跳转"
                        aria-label="跳转到内容"
                        className={clsx('flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-white/70 transition hover:bg-white/20 hover:text-white', touchTarget, comfortable ? 'text-xs' : 'text-[11px]')}
                      >
                        →
                      </Link>
                    )}
                  </div>
                  <div className={clsx('flex items-center gap-2', toolbar && 'shrink-0')}>
                    {/* native-ok: 该包不能依赖 @rosie/ui */}
                    {showQueueControls && <button
                      type="button"
                      onClick={() => setShowQueue((s) => !s)}
                      aria-label="播放列表"
                      title={toolbar ? `播放列表 · ${index + 1} / ${total}` : '查看播放列表'}
                      aria-expanded={showQueue}
                      className={clsx(
                        'flex items-center gap-1 rounded-full px-1.5 font-mono tracking-wide transition',
                        toolbar && 'justify-center',
                        touchTarget,
                        comfortable ? 'text-xs' : 'text-[10px]',
                        showQueue
                          ? 'bg-white/25 text-white'
                          : 'text-white/70 hover:bg-white/15 hover:text-white',
                      )}
                    >
                      <ListIcon />
                      {!toolbar && <>{index + 1} / {total}</>}
                    </button>}
                    {isVideo && videoMinimized && (
                      <button // native-ok: 该包不能依赖 @rosie/ui
                        type="button"
                        onClick={() => setVideoMinimized(false)}
                        aria-label="展开视频"
                        title="展开视频"
                        className={clsx('rounded-full bg-white/20 px-1.5 py-0.5 font-bold text-white transition hover:bg-white/30', touchTarget, comfortable ? 'text-xs' : 'text-[10px]')}
                      >
                        {toolbar ? <PlayIcon /> : '展开视频'}
                      </button>
                    )}
                  </div>
                  {showProgress && (toolbar ? (
                    <span className="shrink-0 text-xs font-bold tabular-nums text-orange-950">{timeLabel}</span>
                  ) : (
                    <div className={clsx('mt-1 flex items-center gap-2 font-bold tabular-nums text-orange-950', comfortable ? 'text-xs' : 'text-[10px]')}>
                      <span>{elapsedLabel}</span>
                      {progressSlider}
                      <span>{durationLabel}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* 控件行：小屏换到第二行、可自动换行避免压缩 */}
              <div className={clsx('flex flex-wrap items-center', toolbar ? 'ml-auto max-w-full justify-end gap-1' : 'w-full justify-center gap-1.5', !toolbar && !inline && 'sm:w-auto sm:flex-nowrap')}>
                {showQueueControls && <GhostButton label="上一首" onClick={prev} touchTarget={touchTarget}>
                  <PrevIcon />
                </GhostButton>}
                {!toolbar && playButton}
                {showQueueControls && <GhostButton label="下一首" onClick={next} touchTarget={touchTarget}>
                  <NextIcon />
                </GhostButton>}

                {/* 循环模式 */}
                {/* native-ok: 该包不能依赖 @rosie/ui */}
                <button
                  type="button"
                  onClick={cycleLoopMode}
                  title={`${LOOP_MODE_LABEL[loopMode]}播放（点击切换）`}
                  aria-label={`循环模式：${LOOP_MODE_LABEL[loopMode]}`}
                  className={clsx(
                    'group relative flex h-8 shrink-0 items-center justify-center gap-1 rounded-full px-2 font-bold transition active:scale-95',
                    touchTarget,
                    comfortable ? 'text-xs' : 'text-[11px]',
                    loopActive
                      ? 'bg-white text-orange-600 shadow-[0_2px_0_rgba(0,0,0,0.25)] ring-1 ring-orange-200/70'
                      : 'bg-black/15 text-white/90 ring-1 ring-black/10 hover:bg-black/25',
                  )}
                >
                  <span className="transition-transform group-active:rotate-180">
                    <LoopIcon single={toolbar && loopMode === 'one'} />
                  </span>
                  <span className="tabular-nums">{LOOP_MODE_LABEL[loopMode]}</span>
                </button>

                {/* 循环次数 */}
                {/* native-ok: 该包不能依赖 @rosie/ui */}
                <button
                  type="button"
                  onClick={cycleLoopCount}
                  title={`循环次数：${loopCount === Infinity ? '无限' : loopCount}（点击切换）`}
                  aria-label={`循环次数：${loopCount === Infinity ? '无限' : loopCount}`}
                  className={clsx('flex h-8 shrink-0 items-center justify-center rounded-full bg-black/15 px-2 font-mono text-[12px] font-bold text-white tabular-nums ring-1 ring-black/10 transition hover:bg-black/25 active:scale-95', touchTarget)}
                >
                  {loopCount === Infinity ? '∞' : `×${loopCount}`}
                </button>

                {/* 桃心收藏（仅在调用方提供 onToggleFavorite 时渲染） */}
                {onToggleFavorite && (
                  <button // native-ok: 该包不能依赖 @rosie/ui
                    type="button"
                    onClick={onToggleFavorite}
                    aria-label={isFavorite ? '从我的最爱移除' : '加入我的最爱'}
                    title={isFavorite ? '从我的最爱移除' : '加入我的最爱'}
                    className={clsx(
                      'flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition active:scale-90',
                      touchTarget,
                      isFavorite
                        ? 'bg-white text-pink-500 shadow-[0_2px_0_rgba(0,0,0,0.25)] ring-1 ring-pink-200'
                        : 'bg-black/15 text-white/85 ring-1 ring-black/10 hover:bg-black/25 hover:text-white',
                    )}
                  >
                    <HeartIcon filled={!!isFavorite} />
                  </button>
                )}

                {extraControls}

                <div className="flex shrink-0 items-center gap-1">
                  {/* native-ok: 该包不能依赖 @rosie/ui */}
                  <button
                    type="button"
                    onClick={toolbar ? () => { stop(); setToolbarExpanded(false); setShowQueue(false) } : stop}
                    aria-label="停止播放"
                    title="停止播放"
                    className={clsx('flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-black/15 text-[12px] text-white/85 ring-1 ring-black/10 transition hover:bg-red-500 hover:text-white', touchTarget)}
                  >
                    <CloseIcon />
                  </button>
                  {trailingControls}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  )
}

function seekMedia(element: HTMLMediaElement, target: number) {
  element.currentTime = target
}

function formatPlaybackTime(value: number): string {
  const seconds = Number.isFinite(value) && value > 0 ? Math.floor(value) : 0
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
}

function Equalizer({ live, quiet }: { live: boolean; quiet: boolean }) {
  const bars = [{ delay: '0ms' }, { delay: '180ms' }, { delay: '90ms' }, { delay: '260ms' }]
  return (
    <div
      aria-hidden
      className="relative flex h-9 w-9 shrink-0 items-end justify-center gap-[3px] rounded-2xl bg-white/15 px-1.5 py-2 ring-1 ring-white/25"
    >
      {bars.map((b, i) => (
        <span
          key={i}
          className={clsx(
            'block w-[3px] origin-bottom rounded-full bg-white',
            !quiet && 'shadow-[0_0_4px_rgba(255,255,255,0.6)]',
            live ? 'h-5' : 'h-1.5',
          )}
          style={live && !quiet ? { animation: 'var(--animate-eq)', animationDelay: b.delay } : undefined}
        />
      ))}
    </div>
  )
}

function PrimaryDial({
  label,
  children,
  onClick,
  pulse,
  touchTarget,
  lowProfile,
  loading,
}: {
  label: string
  children: React.ReactNode
  onClick: () => void
  pulse?: boolean
  touchTarget?: string
  lowProfile?: boolean
  loading?: boolean
}) {
  return (
    <button // native-ok: 该包不能依赖 @rosie/ui
      type="button"
      onClick={onClick}
      disabled={loading}
      aria-busy={loading || undefined}
      aria-label={label}
      title={label}
      className={clsx(
        'relative flex shrink-0 items-center justify-center rounded-full bg-white text-orange-600',
        lowProfile ? 'h-8 w-8' : 'h-10 w-10 shadow-[0_3px_0_rgba(0,0,0,0.3)]',
        'ring-1 ring-orange-200/70 transition-transform active:scale-90',
        touchTarget,
      )}
    >
      {pulse && (
        <span
          aria-hidden
          className="absolute inset-0 animate-ping rounded-full bg-white/40"
          style={{ animationDuration: '1.6s' }}
        />
      )}
      <span className="relative">{children}</span>
    </button>
  )
}

function GhostButton({
  label,
  children,
  onClick,
  touchTarget,
}: {
  label: string
  children: React.ReactNode
  onClick: () => void
  touchTarget?: string
}) {
  return (
    <button // native-ok: 该包不能依赖 @rosie/ui
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className={clsx('flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-white/90 transition hover:bg-white/20 hover:text-white active:scale-90', touchTarget)}
    >
      {children}
    </button>
  )
}

function PlayIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
      <path d="M8 5.14v13.72a1 1 0 0 0 1.54.84l10.4-6.86a1 1 0 0 0 0-1.68L9.54 4.3A1 1 0 0 0 8 5.14Z" />
    </svg>
  )
}

function PauseIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
      <rect x="6.5" y="5" width="4" height="14" rx="1.2" />
      <rect x="13.5" y="5" width="4" height="14" rx="1.2" />
    </svg>
  )
}

function PrevIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
      <rect x="5" y="5" width="2.5" height="14" rx="0.6" />
      <path d="M19 5.6v12.8a.8.8 0 0 1-1.26.65L8.5 12.65a.8.8 0 0 1 0-1.3l9.24-6.4A.8.8 0 0 1 19 5.6Z" />
    </svg>
  )
}

function NextIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
      <path d="M5 5.6v12.8a.8.8 0 0 0 1.26.65L15.5 12.65a.8.8 0 0 0 0-1.3L6.26 4.95A.8.8 0 0 0 5 5.6Z" />
      <rect x="16.5" y="5" width="2.5" height="14" rx="0.6" />
    </svg>
  )
}

function LoopIcon({ single }: { single?: boolean }) {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M17 2.5L20.5 6 17 9.5" />
      <path d="M3.5 11V9a3 3 0 0 1 3-3H20" />
      <path d="M7 21.5L3.5 18 7 14.5" />
      <path d="M20.5 13v2a3 3 0 0 1-3 3H4" />
      {single && <path d="M10 10l2-1.5V15" />}
    </svg>
  )
}

function HeartIcon({ filled }: { filled: boolean }) {
  return (
    <svg
      width="17"
      height="17"
      viewBox="0 0 24 24"
      fill={filled ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z" />
    </svg>
  )
}

function ListIcon() {
  return (
    <svg
      width="13"
      height="13"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
    >
      <path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01" />
    </svg>
  )
}

function CloseIcon() {
  return (
    <svg
      width="12"
      height="12"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.5"
      strokeLinecap="round"
    >
      <path d="M6 6l12 12M18 6L6 18" />
    </svg>
  )
}
