'use client'

import { useCallback } from 'react'
import { useRouter } from 'next/navigation'
import { useAuth } from '@rosie/core'
import { changeWorkshop, workshopStore } from '@rosie/rewards'
import { LoadingOverlay } from '@rosie/ui'
import type { DrawWheelCommand } from '@/components/draw-wheel/DrawWheel'
import DrawWheelPage from '@/components/draw-wheel/DrawWheelPage'

export default function DrawPage() {
  const { user } = useAuth()
  return user ? <Workshop key={user.id} userId={user.id} /> : <div className="relative h-dvh"><LoadingOverlay visible placement="content" /></div>
}

function Workshop({ userId }: { userId: string }) {
  const router = useRouter()
  const request = useCallback(async (command: DrawWheelCommand) => {
    if (command.action !== 'read') return changeWorkshop(userId, command)
    if (command.refresh) await workshopStore.refreshInBackground(userId)
    else await workshopStore.ensureLoaded(userId)
    const snapshot = workshopStore.getSessionData(userId)
    if (!snapshot) throw new Error('奖池暂时不可用。')
    return { snapshot, result: null }
  }, [userId])
  return <DrawWheelPage request={request} onBack={() => router.push('/')} />
}
