'use client'

import { AdaptivePlanEditor, WordsProvider, useWordsContext } from '@rosie/english'
import EnglishPlanSettingsShell from '@/components/settings/EnglishPlanSettingsShell'

function EnglishAdaptivePlanEditorBody() {
  const { vocab } = useWordsContext()
  return <AdaptivePlanEditor vocab={vocab} />
}

export default function AdminNewEnglishAdaptivePlanPage() {
  return (
    <WordsProvider>
      <EnglishPlanSettingsShell
        title="新建英语自适应计划"
        backHref="/setting/plans/english"
        backLabel="返回英语计划"
        wide
      >
        <EnglishAdaptivePlanEditorBody />
      </EnglishPlanSettingsShell>
    </WordsProvider>
  )
}
