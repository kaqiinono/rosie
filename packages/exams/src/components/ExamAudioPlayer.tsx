'use client'

import { useEffect, useRef, useState } from 'react'
import { PlayerDock, usePlaybackProgram, usePlaylistPlayer, type PlaybackProgramController, type PlaybackProgramStep } from '@rosie/player'
import { Button, Flex, Progress } from '@rosie/ui/themes'
import type { ExamAttemptView } from '../types/attempts'
import { examRequest } from '../client/examApi'
import { examMediaUrl } from './ExamMaterialBlocks'

type Props = {
  view: ExamAttemptView; userId: string; onFailure: () => void
  position: { current: (() => number) | null }
}

/** Read the program timeline (including waits) without exposing transport controls. */
function ListeningProgress({ program, durationMs }: { program: PlaybackProgramController; durationMs: number }) {
  const { positionMs, status } = program
  const [elapsed, setElapsed] = useState(0)
  useEffect(() => {
    if (status !== 'playing' && status !== 'waiting') return
    const update = () => setElapsed(positionMs())
    update()
    const timer = setInterval(update, 1000)
    return () => clearInterval(timer)
  }, [positionMs, status])
  return <Progress size="2" aria-label="听力播放进度" max={durationMs}
    value={status === 'ended' ? durationMs : Math.min(durationMs, elapsed)} />
}

export function ExamAudioPlayer({ view, userId, onFailure, position: positionRef }: Props) {
  const ordinary = usePlaylistPlayer()
  const program = usePlaybackProgram(onFailure)
  const [durationMs, setDurationMs] = useState(0)
  const failure = useRef(onFailure)
  useEffect(() => {
    failure.current = onFailure
  }, [onFailure])
  const start = program.start
  const dispose = program.dispose
  const programPosition = program.positionMs
  const section = view.state.sections.listening
  const activeProgram = view.state.mode === 'mock' && view.state.currentSectionId === 'listening' && section?.status === 'active'
  const attemptId = view.id
  // A resume changes interruptedAt/status and starts a newly authorized program.
  useEffect(() => {
    if (!activeProgram) { dispose(); positionRef.current = null; return }
    let cancelled = false
    const controller = new AbortController()
    positionRef.current = programPosition
    void examRequest<{ steps: PlaybackProgramStep[]; positionMs: number }>(userId, `/api/exams/attempts/${attemptId}/program`, { signal: controller.signal })
      .then(({ steps, positionMs }) => {
        if (cancelled) return
        setDurationMs(steps.reduce((total, step) => total + (step.endMs - step.startMs) * step.repeatCount + step.waitAfterMs, 0))
        return start(steps, positionMs)
      })
      .catch(() => { if (!cancelled) failure.current() })
    return () => { cancelled = true; controller.abort(); dispose(); positionRef.current = null }
  }, [activeProgram, attemptId, userId, start, dispose, programPosition, positionRef])

  if (view.state.mode === 'mock') return activeProgram ? <Flex align="center" gap="3" className="text-left">
    <div className="min-w-0 break-words"><PlayerDock appearance="quiet" placement="inline" program={program} /></div>
    <div className="min-w-16 flex-1">{durationMs > 0 && <ListeningProgress program={program} durationMs={durationMs} />}</div>
  </Flex> : null
  const groupId = view.state.currentGroupId
  const group = view.groups.find(item => item.id === groupId)
  const inlineIds = new Set([
    ...(group?.instructions ?? []),
    ...view.materials.filter(item => group?.materialIds.includes(item.id)).flatMap(item => item.blocks),
    ...(group?.questions.flatMap(question => [...question.prompt, ...(question.answerType === 'matching' ? question.items.flatMap(item => item.prompt) : [])]) ?? []),
  ].flatMap(block => block.kind === 'audio' ? [block.mediaSlotId] : []))
  const audio = view.mediaSlots.filter(slot => !inlineIds.has(slot.id) && ['training_audio', 'exam_listening'].includes(slot.purpose)
    && (slot.target.kind === 'content_set' || slot.target.id === groupId))
  if (!audio.length) return null
  return <Flex direction="column" gap="3"><Flex gap="2" wrap="wrap">{audio.map(slot => <Button key={slot.id} size="3" variant="soft" onClick={() => ordinary.play([{
    url: examMediaUrl(view.id, slot.id), label: slot.sourceTrackLabel ?? '练习音频', mediaType: 'audio', source: null, refLink: null,
  }])}>播放 {slot.sourceTrackLabel ?? '音频'}</Button>)}</Flex><PlayerDock appearance="quiet" placement="inline" player={ordinary} showProgress /></Flex>
}
