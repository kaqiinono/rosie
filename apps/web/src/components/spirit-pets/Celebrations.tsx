'use client'

import Link from 'next/link'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { refreshSessionStore, useAuth } from '@rosie/core'
import { SpiritEvolution, type PetId, type EvolutionEvent } from '@rosie/spirit-pets'
import { AppDialog } from '@rosie/ui'
import { Button } from '@rosie/ui/themes'
import { spiritRequest } from '@/lib/spirit-pets/request'
import { profileFor, type SpiritModel } from './personal'

export async function claimEvolution(owner: string, id: string) {
  const result = await spiritRequest<{ show: boolean; event: EvolutionEvent | null }>(
    owner,'celebration',{ kind:'claim',id })
  void refreshSessionStore('spirit_pets',owner).catch(() => undefined)
  return result.show ? result.event : null
}

export function EvolutionReceipt({ model, event, close, learning }: {
  model: SpiritModel; event: EvolutionEvent; close: () => void; learning?: boolean
}) {
  const { profile,nick } = profileFor(model.state,event.pet)
  const [message,setMessage] = useState('')
  const guardian = model.state?.guardian
  async function guard() {
    try {
      await model.mutate({ kind:'guardian',pet:event.pet,active:true })
      setMessage(nick + '开始守护生命树啦！')
    } catch { setMessage('守护位暂未同步，请稍后再试。') }
  }
  return <>
    <SpiritEvolution event={event} nick={nick} outfit={profile?.outfit} finish={close}
      reduce={model.state?.preferences.reduce || model.state?.preferences.evolution === false}
      finishText={learning ? '继续学习' : '完成'}
      guardian={guardian === event.pet ? <span>正在守护生命树</span> :
        <Button color="jade" disabled={model.busy} onClick={() => void guard()}>
          {guardian ? '替换' + profileFor(model.state,guardian).nick + '守护生命树' : '设为生命树守护'}
        </Button>}
      history={event.after === 700 && <Button asChild variant="soft">
        <Link href={'/spirit-pets?album=' + event.pet} onClick={close}>回顾成长</Link>
      </Button>} />
    {message && <p role="status">{message}</p>}
  </>
}

// Use the immutable movement UUID, never a difference between two arbitrary page loads.
// The RPC atomically claims a single presentation across concurrent tabs/devices.
export function PendingEvolution({ model, pet, children }: { model: SpiritModel; pet?: PetId; children?: ReactNode }) {
  const { user } = useAuth()
  const owner = user?.id
  const candidate = model.state?.pending.find(e => !pet || e.pet === pet)
  const [event,setEvent] = useState<EvolutionEvent>()
  const focus = useRef<HTMLElement>(null)
  const claimed = useRef('')
  const id = candidate?.id
  const close = () => setEvent(undefined)
  useEffect(() => {
    if (!owner || !id || event || claimed.current === id) return
    let alive = true
    let timer: ReturnType<typeof setTimeout>
    function present() {
      clearTimeout(timer)
      if (!owner || !id || document.hidden || claimed.current === id) return
      if (document.querySelector('[role="dialog"][data-state="open"]')) {
        timer = setTimeout(present,600)
        return
      }
      claimed.current = id
      focus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
      void claimEvolution(owner,id).then(receipt => {
        if (alive && receipt) setEvent(receipt)
      }).catch(() => { claimed.current = '' })
    }
    timer = setTimeout(present,160)
    window.addEventListener('online',present)
    document.addEventListener('visibilitychange',present)
    return () => {
      alive = false
      clearTimeout(timer)
      window.removeEventListener('online',present)
      document.removeEventListener('visibilitychange',present)
    }
  },[owner,id,event])
  return event ? <AppDialog presentation="bottom-drawer" size="form" compactBottomDrawer centerBottomDrawerOnDesktop open
    title={event.reason === 'restore' ? '伙伴恢复形态啦' : '伙伴进化啦'} returnFocusRef={focus} closeDisabled={model.busy}
    onOpenChange={v => { if (!v) close() }}>
    <EvolutionReceipt model={model} event={event} learning={!!pet} close={close} />
  </AppDialog> : id ? null : children ?? null
}
