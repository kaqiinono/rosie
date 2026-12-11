'use client'

import SettingsPageShell from '@/components/settings/SettingsPageShell'
import { ChineseRoadmapPlanManage } from '@rosie/chinese'

export default function AdminChinesePlansPage() {
  return (
    <SettingsPageShell
      artwork="chinese"
      width="wide"
      padded={false}
      backHref="/setting/plans"
      backLabel="返回计划中心"
      title="语文计划管理"
    >
      <ChineseRoadmapPlanManage />
    </SettingsPageShell>
  )
}
