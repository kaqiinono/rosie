'use client'

import {
  AdaptivePlanManage,
  EnglishWeeklyPlanManage,
  WordsProvider,
  useWordsContext,
} from '@rosie/english'
import EnglishPlanSettingsShell from '@/components/settings/EnglishPlanSettingsShell'
import { Tabs } from '@rosie/ui/themes'

function EnglishPlanManageBody() {
  const { vocab } = useWordsContext()
  return (
    <Tabs.Root defaultValue="multi" className="mx-auto max-w-[800px] px-4 py-6">
      <div className="mb-4 rounded-2xl border border-violet-300/20 bg-[#1d1d39] px-2 sm:max-w-[420px]">
        <Tabs.List size="2" aria-label="英语计划类型">
          <Tabs.Trigger value="multi" className="flex-1">
            单词计划
          </Tabs.Trigger>
          <Tabs.Trigger value="adaptive" className="flex-1">
            自适应计划
          </Tabs.Trigger>
        </Tabs.List>
      </div>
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
      <EnglishPlanSettingsShell
        title="英语计划管理"
        backHref="/setting/plans"
        backLabel="返回计划中心"
      >
        <EnglishPlanManageBody />
      </EnglishPlanSettingsShell>
    </WordsProvider>
  )
}
