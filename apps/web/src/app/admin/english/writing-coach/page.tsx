'use client'

import { useAuth } from '@rosie/core'
import { LoadingOverlay } from '@rosie/ui'
import EvaluationWorkspace from '@rosie/english/writing/coach/evaluation/EvaluationWorkspace'

export default function WritingCoachAdminPage() {
  const { user } = useAuth()
  if (!user) return <LoadingOverlay visible placement="content" />
  return <EvaluationWorkspace key={user.id} owner={user.id} />
}
