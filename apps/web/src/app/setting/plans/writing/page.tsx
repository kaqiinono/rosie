'use client'

import { Suspense } from 'react'
import { useSearchParams } from 'next/navigation'
import { useAuth } from '@rosie/core'
import { grades } from '@rosie/english/writing/course/catalog'
import WritingPlanEditor from '@rosie/english/writing/planning/WritingPlanEditor'
import { LoadingOverlay } from '@rosie/ui'
import SettingsPageShell from '@/components/settings/SettingsPageShell'

function WritingPlanRoute() {
  const { user } = useAuth()
  const params = useSearchParams()
  const grade = grades.find(value => String(value) === params.get('grade')) ?? 1
  if (!user) return <LoadingOverlay visible placement="content" />
  return <WritingPlanEditor key={user.id} owner={user.id} initialGrade={grade} />
}

export default function WritingPlanPage() {
  return (
    <SettingsPageShell title="英语写作周计划" artwork="notes" width="narrow"
      backHref="/setting/plans" backLabel="返回计划中心">
      <Suspense fallback={<LoadingOverlay visible placement="content" />}>
        <WritingPlanRoute />
      </Suspense>
    </SettingsPageShell>
  )
}
