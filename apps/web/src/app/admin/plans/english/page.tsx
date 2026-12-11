'use client'

import {
  AdaptivePlanManage,
  EnglishWeeklyPlanManage,
  WordsProvider,
  useWordsContext,
} from '@rosie/english'
import SettingsPageShell from '@/components/settings/SettingsPageShell'
import { Tabs } from '@rosie/ui/themes'

function EnglishPlanManageBody() {
  const { vocab } = useWordsContext()
  return (
    <Tabs.Root defaultValue="multi">
      <Tabs.List size="2" color="jade" aria-label="英语计划类型" className="mb-4">
        <Tabs.Trigger value="multi" className="max-sm:flex-1">单词计划</Tabs.Trigger>
        <Tabs.Trigger value="adaptive" className="max-sm:flex-1">自适应计划</Tabs.Trigger>
      </Tabs.List>
      <Tabs.Content value="multi">
        <EnglishWeeklyPlanManage vocab={vocab} />
      </Tabs.Content>
      <Tabs.Content value="adaptive">
        <AdaptivePlanManage />
      </Tabs.Content>
    </Tabs.Root>
  )
}

export default function AdminEnglishPlansPage() {
  return (
    <WordsProvider>
      <SettingsPageShell
        artwork="english"
        title="英语计划管理"
        backHref="/setting/plans"
        backLabel="返回计划中心"
      >
        <EnglishPlanManageBody />
      </SettingsPageShell>
    </WordsProvider>
  )
}
