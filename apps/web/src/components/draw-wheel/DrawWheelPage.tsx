'use client'

import { useEffect, useState } from 'react'
import { useImmersive } from '@rosie/core'
import { LoadingOverlay } from '@rosie/ui'
import { Button } from '@rosie/ui/themes'
import DrawWheel, { type DrawWheelCommand, type DrawWheelResponse } from './DrawWheel'
import { useWheelConfirmation } from './useWheelConfirmation'

type Props = {
  request: (command: DrawWheelCommand) => Promise<DrawWheelResponse>
  onBack: () => void
  preview?: boolean
}

export default function DrawWheelPage({ request, onBack, preview = false }: Props) {
  const { setIsImmersive } = useImmersive()
  const { confirmAction, dialog } = useWheelConfirmation(preview)
  const [ready, setReady] = useState(false)
  const [problem, setProblem] = useState('')
  const [generation, setGeneration] = useState(0)
  const [retrying, setRetrying] = useState(false)

  useEffect(() => {
    setIsImmersive(true)
    return () => setIsImmersive(false)
  }, [setIsImmersive])

  async function retry() {
    if (retrying) return
    setRetrying(true)
    try {
      await request({ action: 'read', refresh: true })
      setProblem('')
      setReady(false)
      setGeneration(value => value + 1)
    } catch (cause) {
      setProblem(cause instanceof Error ? cause.message : '读取失败，请重试。')
    } finally {
      setRetrying(false)
    }
  }

  return (
    <main className="relative h-dvh overflow-hidden">
      <div className={`h-full overflow-y-auto ${ready ? '' : 'invisible'}`}>
        <DrawWheel key={generation} variant="workshop" request={request} confirmAction={confirmAction}
          onHome={onBack} onReady={() => { setReady(true); setProblem('') }}
          onError={message => { setReady(false); setProblem(message) }} />
      </div>
      {!ready && !problem && <LoadingOverlay visible placement="content" />}
      {!ready && problem && (
        <div role="alert" className="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-kid-paper px-6 text-center">
          <p>{problem}</p>
          <div className="flex gap-3">
            <Button variant="soft" onClick={onBack}>{preview ? '返回 Demo 总入口' : '返回首页'}</Button>
            <Button loading={retrying} onClick={() => void retry()}>重新读取</Button>
          </div>
        </div>
      )}
      {dialog}
    </main>
  )
}
