'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { compressAudioToMp3 } from '@rosie/player'
import { supabase } from '@rosie/core'
import { LearningIcon, StickerCard } from '@rosie/ui'
import { IconButton } from '@rosie/ui/themes'

type AiVoiceInputProps = {
  onTranscribed: (text: string) => void
  onBusyChange?: (busy: boolean) => void
  disabled?: boolean
  compact?: boolean
}

type Phase = 'idle' | 'requesting' | 'recording' | 'transcribing' | 'error'

const MAX_RECORD_MS = 60_000

class VoiceInputError extends Error {}

function preferredMimeType(): string | undefined {
  if (typeof MediaRecorder === 'undefined') return undefined
  if (MediaRecorder.isTypeSupported('audio/webm;codecs=opus')) return 'audio/webm;codecs=opus'
  if (MediaRecorder.isTypeSupported('audio/webm')) return 'audio/webm'
  if (MediaRecorder.isTypeSupported('audio/mp4')) return 'audio/mp4'
  return undefined
}

export default function AiVoiceInput({
  onTranscribed,
  onBusyChange,
  disabled,
  compact = false,
}: AiVoiceInputProps) {
  const [supported, setSupported] = useState(true)
  const [phase, setPhase] = useState<Phase>('idle')
  const [error, setError] = useState<string | null>(null)
  const operationRef = useRef<AbortController | null>(null)
  const recorderRef = useRef<MediaRecorder | null>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const stopTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const busy = phase !== 'idle' && phase !== 'error'

  useEffect(() => {
    setSupported(typeof MediaRecorder !== 'undefined')
  }, [])

  useEffect(() => {
    if (!busy) return
    onBusyChange?.(true)
    return () => onBusyChange?.(false)
  }, [busy, onBusyChange])

  const cleanup = useCallback(() => {
    if (stopTimerRef.current) {
      clearTimeout(stopTimerRef.current)
      stopTimerRef.current = null
    }
    const recorder = recorderRef.current
    if (recorder) {
      recorder.onstop = null
      recorder.ondataavailable = null
      recorder.onerror = null
      if (recorder.state !== 'inactive') recorder.stop()
    }
    streamRef.current?.getTracks().forEach((t) => t.stop())
    streamRef.current = null
    recorderRef.current = null
  }, [])

  useEffect(() => {
    return () => {
      operationRef.current?.abort()
      cleanup()
    }
  }, [cleanup])

  const uploadForStt = useCallback(
    async (blob: Blob, signal: AbortSignal) => {
      const filename = blob.type.startsWith('audio/mp4') ? 'voice.mp4' : 'voice.webm'
      const file = new File([blob], filename, { type: blob.type })
      const compressed = await compressAudioToMp3(file)
      if (signal.aborted) return
      const uploadFile =
        compressed.compressed && compressed.blob.size > 0
          ? new File([compressed.blob], compressed.filename, { type: compressed.contentType })
          : file

      const { data: sessionData } = await supabase.auth.getSession()
      const token = sessionData.session?.access_token
      if (!token) throw new VoiceInputError('请重新登录')

      const form = new FormData()
      form.append('audio', uploadFile)

      const res = await fetch('/api/ai/transcribe', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: form,
        signal,
      })

      if (!res.ok) {
        if (res.status === 422) throw new VoiceInputError('没听清，再说一次吧')
        if (res.status === 413) throw new VoiceInputError('录音太长了，试着说短一点吧')
        throw new VoiceInputError('暂时听不到声音，试试打字吧')
      }

      const json = (await res.json()) as { text?: string }
      if (signal.aborted) return
      if (!json.text?.trim()) throw new VoiceInputError('没听清，再说一次吧')
      onTranscribed(json.text.trim())
      setPhase('idle')
      setError(null)
    },
    [onTranscribed],
  )

  const stopRecording = useCallback(() => {
    const recorder = recorderRef.current
    if (!recorder || recorder.state === 'inactive') return
    setPhase('transcribing')
    recorder.stop()
  }, [])

  const startRecording = useCallback(async () => {
    if (disabled || operationRef.current) return
    const operation = new AbortController()
    operationRef.current = operation
    setPhase('requesting')
    setError(null)

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      if (operation.signal.aborted) {
        stream.getTracks().forEach((track) => track.stop())
        return
      }
      streamRef.current = stream
      const mimeType = preferredMimeType()
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream)
      recorderRef.current = recorder
      const chunks: Blob[] = []

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunks.push(e.data)
      }
      recorder.onerror = () => {
        cleanup()
        operationRef.current = null
        setPhase('error')
        setError('录音中断了，点麦克风再试一次')
      }
      recorder.onstop = async () => {
        cleanup()
        setPhase('transcribing')
        try {
          const blob = new Blob(chunks, { type: recorder.mimeType || 'audio/webm' })
          if (blob.size === 0) throw new VoiceInputError('录音太短了，再说一次吧')
          await uploadForStt(blob, operation.signal)
        } catch (err) {
          if (operation.signal.aborted) return
          setPhase('error')
          setError(err instanceof VoiceInputError ? err.message : '语音识别失败，请再试一次')
        } finally {
          operationRef.current = null
        }
      }

      // Ask the browser to flush audio regularly. Some WebKit implementations
      // can otherwise emit an empty final chunk when stop() is called.
      recorder.start(250)
      setPhase('recording')
      stopTimerRef.current = setTimeout(stopRecording, MAX_RECORD_MS)
    } catch {
      if (operation.signal.aborted) return
      operationRef.current = null
      setPhase('error')
      setError('请允许使用麦克风，或改用打字')
      cleanup()
    }
  }, [cleanup, disabled, stopRecording, uploadForStt])

  if (!supported) return null

  const recording = phase === 'recording'
  const waiting = phase === 'requesting' || phase === 'transcribing'
  const phaseLabel = {
    idle: '点击说话',
    requesting: '正在打开麦克风…',
    recording: '正在听，再点一下结束',
    transcribing: '正在识别…',
    error: '点击重试',
  }[phase]

  return (
    <div className={compact ? 'relative shrink-0' : 'flex flex-col items-center gap-1.5'}>
      <IconButton
        type="button"
        disabled={waiting || (disabled && !recording)}
        loading={waiting}
        onClick={recording ? stopRecording : startRecording}
        aria-label={waiting ? phaseLabel : recording ? '结束录音' : '开始录音'}
        aria-pressed={recording}
        title={phaseLabel}
        variant={recording ? 'solid' : 'soft'}
        color={recording ? 'ruby' : 'sky'}
        size="4"
      >
        {recording ? (
          <span aria-hidden className="size-4 rounded-sm bg-current" />
        ) : (
          <LearningIcon name="record" size={23} />
        )}
      </IconButton>
      {compact && phase !== 'idle' ? (
        <StickerCard
          role="status"
          tone={error ? 'danger' : 'info'}
          size="sm"
          elevation="sm"
          radius="md"
          className="absolute bottom-full left-0 z-10 mb-3 w-max max-w-56"
        >
          <p className={error ? 'text-sm font-bold text-rose-800' : 'text-sm font-bold text-sky-900'}>
            {error ?? phaseLabel}
          </p>
        </StickerCard>
      ) : !compact ? (
        <p role="status" className={error ? 'text-sm text-rose-800' : 'text-sm text-slate-700'}>
          {error ?? phaseLabel}
        </p>
      ) : null}
    </div>
  )
}
