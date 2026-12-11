'use client'

import SettingsPageShell from '@/components/settings/SettingsPageShell'
import { useParams } from 'next/navigation'
import { ChineseRoadmapPlanEditor } from '@rosie/chinese'

export default function AdminEditChinesePlanPage() {
  const params = useParams()
  const planId = typeof params.planId === 'string' ? params.planId : ''

  return (
    <SettingsPageShell
      artwork="chinese"
      width="narrow"
      padded={false}
      backHref="/setting/plans/chinese"
      backLabel="返回语文计划"
      title="编辑语文计划"
    >
      <ChineseRoadmapPlanEditor editPlanId={planId} />
    </SettingsPageShell>
  )
}
