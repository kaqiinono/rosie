'use client'

import SettingsPageShell from '@/components/settings/SettingsPageShell'
import { ChineseRoadmapPlanEditor } from '@rosie/chinese'

export default function AdminNewChinesePlanPage() {
  return (
    <SettingsPageShell
      artwork="chinese"
      width="narrow"
      padded={false}
      backHref="/setting/plans/chinese"
      backLabel="返回语文计划"
      title="创建语文日常计划"
    >
      <ChineseRoadmapPlanEditor />
    </SettingsPageShell>
  )
}
