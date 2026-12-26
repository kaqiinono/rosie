'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { Button } from '@rosie/ui/themes'

// Unlike the passage recorder, an answer has no upload, storage key or saved history.
type Take = { stream?: MediaStream; recorder?: MediaRecorder; timer?: number }

function release(take: Take) {
  window.clearInterval(take.timer)
  const recorder = take.recorder
  if (recorder) {
    recorder.onstop = null
    recorder.ondataavailable = null
    recorder.onerror = null
    if (recorder.state !== 'inactive') {
      try { recorder.stop() } catch { /* The input device may already be disconnected. */ }
    }
  }
  take.stream?.getTracks().forEach(track => track.stop())
}

export function ExerciseRecorder({ finished, onRecorded }: { finished: boolean; onRecorded?: (ready: boolean) => void }) {
  const current = useRef<Take | null>(null)
  const preview = useRef('')
  const player = useRef<HTMLAudioElement>(null)
  const [phase, setPhase] = useState<'idle' | 'starting' | 'recording'>('idle')
  const [seconds, setSeconds] = useState(0)
  const [url, setUrl] = useState('')
  const [error, setError] = useState('')

  // Once the answer is shown, only the media event should update the preview.
  const stopCapture = useCallback(() => {
    const take = current.current
    if (!take) return
    if (!take.recorder) {
      // Ignore the pending permission request and release its stream on arrival.
      current.current = null
      return 'cancelled'
    }
    if (take.recorder.state === 'inactive') return
    try {
      take.recorder.stop()
    } catch {
      current.current = null
      release(take)
      return 'failed'
    }
  }, [])

  const stop = useCallback(() => {
    const status = stopCapture()
    if (status) setPhase('idle')
    if (status === 'failed') setError('这次没有录好，可以再试一次。')
  }, [stopCapture])

  useEffect(() => {
    function discard() {
      if (current.current) release(current.current)
      current.current = null
      if (preview.current) URL.revokeObjectURL(preview.current)
      preview.current = ''
    }
    const hide = () => { if (document.hidden && current.current?.recorder) stop() }
    const leave = () => {
      discard()
      setUrl('')
      setPhase('idle')
    }
    document.addEventListener('visibilitychange', hide)
    window.addEventListener('pagehide', leave)
    return () => {
      document.removeEventListener('visibilitychange', hide)
      window.removeEventListener('pagehide', leave)
      discard()
    }
  }, [stop])
  useEffect(() => { if (finished) stopCapture() }, [finished, stopCapture])
  useEffect(() => {
    const audio = player.current
    if (!audio) return
    const pause = () => { if (!audio.paused) audio.pause() }
    window.addEventListener('pagehide', pause)
    return () => {
      window.removeEventListener('pagehide', pause)
      pause()
    }
  }, [url])

  async function start() {
    if (current.current || finished) return
    if (typeof MediaRecorder === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setError('这里暂时不能录音，直接说给家人听也可以。')
      return
    }
    const take: Take = {}
    current.current = take
    setPhase('starting')
    if (preview.current) URL.revokeObjectURL(preview.current)
    preview.current = ''
    setUrl('')
    onRecorded?.(false)
    setError('')
    setSeconds(0)
    function finish(message = '') {
      if (current.current !== take) return
      current.current = null
      release(take)
      setPhase('idle')
      setError(message)
    }
    try {
      take.stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      if (current.current !== take) return release(take)
      const recorder = new MediaRecorder(take.stream)
      take.recorder = recorder
      const chunks: Blob[] = []
      recorder.ondataavailable = e => { if (e.data.size) chunks.push(e.data) }
      recorder.onerror = () => finish('这次没有录好，可以直接说一说。')
      recorder.onstop = () => {
        if (current.current !== take) return
        if (!chunks.length) return finish('没录到声音，可以重新录一次。')
        const blob = new Blob(chunks, { type: recorder.mimeType || chunks[0].type })
        preview.current = URL.createObjectURL(blob)
        setUrl(preview.current)
        onRecorded?.(true)
        finish()
      }
      recorder.start()
      const since = Date.now()
      setPhase('recording')
      take.timer = window.setInterval(() => {
        const elapsed = Math.floor((Date.now() - since) / 1000)
        setSeconds(elapsed)
        if (elapsed >= 600) stop()
      }, 1000)
    } catch {
      finish('暂时用不了麦克风，直接说一说也可以。')
    }
  }

  if (finished && !url) return null
  return <div className="space-y-2">
    <div className="flex flex-wrap items-center gap-2">
      {!finished && (phase === 'idle'
        ? <Button type="button" variant="soft" onClick={() => void start()}>{url ? '重录' : '录音听一听'}</Button>
        : <Button type="button" color="red" onClick={stop}>
            {phase === 'starting' ? '取消录音' : `停止录音 · ${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`}
          </Button>)}
      <span className="text-sm text-text-secondary">只在本机回放，离开本题就清除。</span>
    </div>
    {url && <audio ref={player} aria-label="我的录音" src={url} controls className="w-full" preload="metadata"/>}
    {error && <p role="status" className="text-sm text-text-secondary">{error}</p>}
  </div>
}
