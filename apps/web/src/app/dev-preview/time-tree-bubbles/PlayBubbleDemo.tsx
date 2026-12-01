'use client'

import { useRef, useState } from 'react'
import { PlayBubbleDetails, PlayBubbleFace, usePlayClock, type PlayBubbleFaceProps } from '@/components/time-tree/PlayBubble'
import { playRewardMs, updatePlayWallet } from '@/lib/time-tree/playTime'
import type { PlayWallet, TreeAction } from '@/lib/time-tree/types'

const minute = 60_000
const tasks = [
  { id: 'math', name: '数学练习', estimate: 20, actual: 15 },
  { id: 'english', name: '英语练习', estimate: 30, actual: 20 },
  { id: 'reading', name: '阅读', estimate: 15, actual: 5 },
].map(task => ({
  ...task,
  earned: playRewardMs(task.estimate, task.actual * minute),
  forecast: playRewardMs(task.estimate, task.estimate * minute),
}))

export default function PlayBubbleDemo() {
  const [open, setOpen] = useState(false)
  const [state, setState] = useState<{ wallet: PlayWallet; completed: string[] }>({
    wallet: { earnedMs: 24 * minute + 30_000, spentMs: 0 },
    completed: ['math'],
  })
  const labelRef = useRef<HTMLButtonElement>(null)
  const view = usePlayClock(state.wallet)

  function act(kind: TreeAction['kind']) {
    if (kind === 'playAdd' || kind === 'playResume') view.activateSound()
    const at = Date.now()
    const action = { kind, playRoundId: view.roundId }
    setState(previous => ({
      ...previous,
      wallet: updatePlayWallet(previous.wallet, action, at) ?? previous.wallet,
    }))
  }

  function complete(id: string) {
    const task = tasks.find(candidate => candidate.id === id)
    if (!task) return
    setState(previous => previous.completed.includes(id) ? previous : {
      completed: [...previous.completed, id],
      wallet: { ...previous.wallet, earnedMs: previous.wallet.earnedMs + task.earned },
    })
  }

  const rows = tasks.map(task => {
    const received = state.completed.includes(task.id)
    return { id: task.id, name: task.name, received, milliseconds: received ? task.earned : task.forecast }
  })
  const face: PlayBubbleFaceProps = {
    ...view, ended: view.endedAt !== undefined, open, labelRef, availability: '1小时20分', floating: true,
    addTime: () => act('playAdd'), openDetails: () => setOpen(true),
  }

  return (
    <>
      <section aria-label="玩耍泡泡预览" className="grid min-h-72 place-items-center px-6 pb-12">
        <PlayBubbleFace {...face} />
      </section>
      <PlayBubbleDetails face={face} rows={rows} setOpen={setOpen} running={view.running}
        pause={() => act('playPause')} resume={() => act('playResume')} stop={() => act('playStop')} simulateCompletion={complete} />
    </>
  )
}
