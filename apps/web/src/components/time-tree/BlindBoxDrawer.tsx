'use client'

import Link from 'next/link'
import dynamic from 'next/dynamic'
import { useEffect, useRef, useState } from 'react'
import { supabase } from '@rosie/core'
import type { WorkshopSnapshot } from '@rosie/rewards'
import { AppDialog, Gift, LoadingOverlay, StickerCard } from '@rosie/ui'
import { Button, Flex, Text } from '@rosie/ui/themes'
import type { DrawWheelCommand, DrawWheelResponse } from '@/components/draw-wheel/DrawWheel'
import { blindBoxChances } from '@/lib/time-tree/rewards'
import type { BoxWheelItem, TreeData } from '@/lib/time-tree/types'
import type { TreeController } from './useTimeTree'

const DrawWheel = dynamic(() => import('@/components/draw-wheel/DrawWheel'), { ssr: false })
type Prize = NonNullable<TreeData['prize']>
export type BoxDraw = { kind: 'openBox' } | { kind: 'openTomatoBox'; tomatoPrice: number }
type WheelPayload = {
  entries: BoxWheelItem[]
  preferences: { soundOn?: boolean; voiceOn?: boolean; noRepeatMode?: boolean }
}

function wheelEntries(items: BoxWheelItem[]): WorkshopSnapshot['entries'] {
  return items.map((item, position) => ({ ...item, position, reserved: false, treeEligible: true }))
}

async function readWheel(owner: string): Promise<WorkshopSnapshot> {
  const { data: { session } } = await supabase.auth.getSession()
  if (!session || session.user.id !== owner) throw new Error('请重新登录。')
  const response = await fetch('/api/time-tree?box=wheel', {
    headers: { Authorization: 'Bearer ' + session.access_token },
    cache: 'no-store',
    signal: AbortSignal.timeout(15_000),
  })
  if (!response.ok) throw new Error('奖励转盘暂时无法读取。')
  const { entries, preferences } = await response.json() as WheelPayload
  return {
    revision: 0,
    entries: wheelEntries(entries),
    history: [],
    preferences: {
      mode: 'reward', mysteryMode: false,
      soundOn: preferences.soundOn ?? true,
      voiceOn: preferences.voiceOn ?? false,
      noRepeatMode: preferences.noRepeatMode ?? false,
    },
  }
}

function BoxWheel({ owner, startOnLoad, draw, onSpinEnd }: {
  owner: string; startOnLoad: boolean; draw: () => Promise<Prize>; onSpinEnd: () => void
}) {
  const snapshot = useRef<WorkshopSnapshot | null>(null)
  const mounted = useRef(false)
  const activeSpin = useRef<{ ticket: string; timeout: number } | null>(null)
  const drawing = useRef(false)
  const [ready, setReady] = useState(false)
  const [empty, setEmpty] = useState(false)
  const [error, setError] = useState('')
  const [generation, setGeneration] = useState(0)

  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
      if (activeSpin.current) window.clearTimeout(activeSpin.current.timeout)
      activeSpin.current = null
    }
  }, [])

  function finishSpin(ticket: string) {
    const spin = activeSpin.current
    if (spin?.ticket !== ticket) return
    window.clearTimeout(spin.timeout)
    activeSpin.current = null
    onSpinEnd()
  }

  async function request(command: DrawWheelCommand): Promise<DrawWheelResponse> {
    if (command.action === 'read') {
      const next = await readWheel(owner)
      snapshot.current = next
      return { snapshot: next, result: null, startSpin: startOnLoad && next.entries.length > 0 }
    }
    if (command.action !== 'draw') throw new Error('盲盒只支持抽取奖励。')
    if (drawing.current || activeSpin.current) throw new Error('本次抽奖尚未结束。')
    const current = snapshot.current
    if (!current?.entries.length) throw new Error('奖励池暂时没有可抽奖品。')
    drawing.current = true
    try {
      const prize = await draw()
      if (!mounted.current || !prize.wheel) throw new Error('奖品已保存，请在盲盒中领取。')
      const { ticket, name, wheel } = prize
      activeSpin.current = { ticket, timeout: window.setTimeout(() => finishSpin(ticket), 12_000) }
      return { snapshot: current, result: {
        ...wheel, id: ticket, text: name, mode: 'reward', done: false, createdAt: new Date().toISOString(),
        items: wheelEntries(wheel.items),
      } }
    } finally {
      drawing.current = false
    }
  }

  function retry() {
    setReady(false)
    setEmpty(false)
    setError('')
    setGeneration(current => current + 1)
  }

  const hasWheelSpace = !empty && !error
  const showWheel = ready && hasWheelSpace
  return (
    <div className={hasWheelSpace ? 'relative h-[min(55dvh,440px)]' : 'relative'}>
      <div className={hasWheelSpace ? `h-full w-full ${showWheel ? '' : 'invisible'}` : 'invisible pointer-events-none absolute size-px overflow-hidden'}
        aria-hidden={!showWheel}>
        <DrawWheel key={generation} variant="tree" request={request} onSpinFinished={finishSpin}
          onReady={next => { setEmpty(next.entries.length === 0); setReady(true); setError('') }}
          onError={message => {
            setError(message)
            const ticket = activeSpin.current?.ticket
            if (ticket) finishSpin(ticket)
          }} />
      </div>
      {!ready && hasWheelSpace && <LoadingOverlay visible placement="content" />}
      {(error || empty) && (
        <Flex direction="column" gap="3" align="center" py="3">
          <Text role={error ? 'alert' : 'status'}>{error || '奖励池暂时没有可抽奖品。'}</Text>
          <Flex gap="2" wrap="wrap" justify="center">
            {empty && <Button asChild variant="soft"><Link href="/setting/draw-pools">去奖惩管理</Link></Button>}
            <Button variant="soft" onClick={retry}>重新读取</Button>
          </Flex>
        </Flex>
      )}
    </div>
  )
}

export default function BlindBoxDrawer({ api, initialDraw, close }: {
  api: TreeController; initialDraw: BoxDraw | null; close: () => void
}) {
  const [requestedDraw, setRequestedDraw] = useState(initialDraw)
  const [spinning, setSpinning] = useState(false)
  const [received, setReceived] = useState(false)
  const tree = api.tree!
  const chances = blindBoxChances(tree)
  const prize = tree.prize

  async function draw() {
    if (prize) throw new Error('请先领取上一次抽中的奖励。')
    if (chances.total === 0) throw new Error('现在没有可用的抽奖机会。')
    const action: BoxDraw = requestedDraw ?? (chances.ordinary
      ? { kind: 'openBox' }
      : { kind: 'openTomatoBox', tomatoPrice: chances.price })
    setRequestedDraw(null)
    setReceived(false)
    setSpinning(true)
    try {
      const next = await api.run(action, api.revision)
      if (!next) throw new Error('抽奖暂时无法确认，请查看盲盒后重试。')
      if (!next.prize) throw new Error('奖励池暂时没有可抽奖品，本次未扣除机会。')
      if (!next.prize.wheel) setSpinning(false)
      return next.prize
    } catch (cause) {
      setSpinning(false)
      throw cause
    }
  }

  return (
    <AppDialog open title="盲盒" presentation="bottom-drawer" compactBottomDrawer closeDisabled={api.busy}
      onOpenChange={open => { if (!open) close() }}>
      <Flex direction="column" gap="3" pb="2">
        {prize && !spinning ? (
          <StickerCard tone="accent" size="md" className="text-center">
            <Flex direction="column" gap="3" align="center">
              <Text size="5" weight="bold">
                {prize.wheel?.emoji ?? <Gift aria-hidden="true" size={20} className="inline-block align-middle" />} {prize.name}
              </Text>
              <Button loading={api.busy} onClick={async () => {
                setRequestedDraw(null)
                if (await api.run({ kind: 'acceptBox', id: prize.ticket })) setReceived(true)
              }}>收下奖励</Button>
            </Flex>
          </StickerCard>
        ) : chances.total > 0 || spinning ? (
          <>
            <Text align="center" size="2" color="gray">
              {spinning ? '正在抽奖…' : `还能抽 ${chances.total} 次 · ${chances.ordinary ? '本次使用普通机会' : `本次消耗 ${chances.price} 颗番茄`}`}
            </Text>
            {api.user && <BoxWheel key={api.user.id} owner={api.user.id} startOnLoad={!!requestedDraw} draw={draw} onSpinEnd={() => setSpinning(false)} />}
          </>
        ) : (
          <Text size="2" color="gray">摘下彩虹果可获得普通机会，也可用 {chances.price} 颗番茄抽一次。</Text>
        )}
        {received && <Text align="center" size="2" role="status">已收下奖励</Text>}
        {api.message && <Text role="alert" color="red">{api.message}</Text>}
      </Flex>
    </AppDialog>
  )
}
