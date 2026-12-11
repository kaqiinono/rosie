'use client'

import { Suspense } from 'react'
import { useSearchParams } from 'next/navigation'
import { EnglishWeeklyPlanEditor, WordsProvider, useWordsContext } from '@rosie/english'
import EnglishPlanSettingsShell from '@/components/settings/EnglishPlanSettingsShell'

function EnglishPlanEditorBody() {
  const { vocab } = useWordsContext()
  const search = useSearchParams()
  const createDailyPlan = search.get('kind') === 'daily'
  const chooseDailyDate = createDailyPlan && search.get('date') === 'choose'
  return (
    <EnglishWeeklyPlanEditor
      key={chooseDailyDate ? 'choose' : createDailyPlan ? 'daily' : 'multi'}
      vocab={vocab}
      createDailyPlan={createDailyPlan}
      chooseDailyDate={chooseDailyDate}
    />
  )
}

export default function AdminNewEnglishPlanPage() {
  return (
    <WordsProvider>
      <EnglishPlanSettingsShell
        title="新建英语计划"
        backHref="/setting/plans/english"
        backLabel="返回英语计划"
      >
        <Suspense
          fallback={
            <div role="status" className="p-6 text-center">
              加载中…
            </div>
          }
        >
          <EnglishPlanEditorBody />
        </Suspense>
      </EnglishPlanSettingsShell>
    </WordsProvider>
  )
}
