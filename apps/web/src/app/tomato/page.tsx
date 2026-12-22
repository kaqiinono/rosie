'use client'

import { useAuth } from '@rosie/core'
import dynamic from 'next/dynamic'
import TomatoTimer from '@/components/tomato/TomatoTimer'
import { useTomatoHomework } from '@/components/tomato/useTomatoHomework'
import { useTomatoSession } from '@/components/tomato/useTomatoSession'
import { useFlowerRewardToast } from '@/components/time-tree/useFlowerRewardToast'

const StepPanel = dynamic(() => import('@/components/time-tree/StepPanel').then(module => module.StepPanel))

export default function TomatoPage() {
  const { user } = useAuth()
  return user && <Timer key={user.id} userId={user.id} />
}

function Timer({ userId }: { userId: string }) {
  const { session, error, onSave } = useTomatoSession(userId)
  const homework = useTomatoHomework()
  const reward = useFlowerRewardToast('top')

  return <>
    {error && <p role="alert">{error}</p>}
    {session && <TomatoTimer initialState={session.initialState} onSave={onSave} homework={homework} />}
    {homework.detail && <StepPanel key={homework.detail.id} api={homework.api} step={homework.detail}
      {...homework.detailProps} select={homework.select} close={() => homework.select(null)}
      onFinished={reward.showReward} />}
    {reward.toast}
  </>
}
