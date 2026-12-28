'use client'

import { useParams } from 'next/navigation'
import { EnglishWeeklyPlanEditor, WordsProvider, useWordsContext } from '@rosie/english'
import EnglishPlanSettingsShell from '@/components/settings/EnglishPlanSettingsShell'
import { discardReplacedEnglishPack } from '@/lib/offline/englishAssignment'

function EnglishPlanEditorBody({ editPlanId }: { editPlanId: string }) {
  const { vocab } = useWordsContext()
  return <EnglishWeeklyPlanEditor vocab={vocab} editPlanId={editPlanId} onPlanSaved={discardReplacedEnglishPack} />
}

export default function AdminEditEnglishPlanPage() {
  const params = useParams()
  const planId = typeof params.planId === 'string' ? params.planId : ''

  return (
    <WordsProvider>
      <EnglishPlanSettingsShell
        title="编辑英语计划"
        backHref="/setting/plans/english"
        backLabel="返回英语计划"
      >
        <EnglishPlanEditorBody editPlanId={planId} />
      </EnglishPlanSettingsShell>
    </WordsProvider>
  )
}
