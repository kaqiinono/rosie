'use client'

import { useAuth } from '@rosie/core'
import TomatoTimer from '@/components/tomato/TomatoTimer'
import { useTomatoSession } from '@/components/tomato/useTomatoSession'

export default function TomatoPage() {
  const { user } = useAuth()
  return user && <Timer key={user.id} userId={user.id} />
}

function Timer({ userId }: { userId: string }) {
  const { session, error, onSave } = useTomatoSession(userId)

  return <>
    {error && <p role="alert">{error}</p>}
    {session && <TomatoTimer initialState={session.initialState} onSave={onSave} />}
  </>
}
