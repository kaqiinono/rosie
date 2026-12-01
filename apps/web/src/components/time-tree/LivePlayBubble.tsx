'use client'

import { useMemo, useRef, useState } from 'react'
import { useTimetableData } from '@rosie/tasks'
import { playHomeworkRows } from '@/lib/time-tree/playTime'
import type { TreeAction, TreeData } from '@/lib/time-tree/types'
import { PlayBubbleDetails, PlayBubbleFace, usePlayClock, type PlayBubbleFaceProps } from './PlayBubble'
import { PlayAvailabilityCountdown } from './PlayAvailabilityCountdown'
import type { TreeController } from './useTimeTree'

export default function LivePlayBubble({ tree, clockOffsetMs, run }: {
  tree: TreeData
  clockOffsetMs: number
  run: TreeController['run']
}) {
  const [open, setOpen] = useState(false)
  const [error, setError] = useState('')
  const labelRef = useRef<HTMLButtonElement>(null)
  const timetable = useTimetableData()
  const view = usePlayClock(tree.playWallet, clockOffsetMs)
  const rows = useMemo(() => playHomeworkRows(tree), [tree])

  async function act(kind: TreeAction['kind']) {
    if (kind === 'playAdd' || kind === 'playResume') view.activateSound()
    setError('')
    if (!await run({ kind, playRoundId: view.roundId })) setError('玩耍时间暂时无法保存，请重试。')
  }

  const face: PlayBubbleFaceProps = {
    ...view, ended: view.endedAt !== undefined, open, labelRef, compact: true,
    availability: !timetable.isLoading && !timetable.error
      ? <PlayAvailabilityCountdown timetable={timetable.data} clockOffsetMs={clockOffsetMs} />
      : undefined,
    addTime: () => {
      if (!view.running || view.left !== view.balance) void act('playAdd')
    }, openDetails: () => {
      if (view.running) view.activateSound()
      setOpen(true)
    },
  }
  return (
    <>
      <PlayBubbleFace {...face} />
      <PlayBubbleDetails face={face} rows={rows} setOpen={setOpen} running={view.running}
        pause={() => void act('playPause')} resume={() => void act('playResume')} stop={() => void act('playStop')} error={error} />
    </>
  )
}
