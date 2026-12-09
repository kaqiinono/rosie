'use client'

import Link from 'next/link'
import { Suspense } from 'react'
import { useSearchParams } from 'next/navigation'
import { EnglishWeeklyPlanEditor, WordsProvider, useWordsContext } from '@rosie/english'
import { DarkScope } from '@rosie/ui'

function EnglishPlanEditorBody() {
  const { vocab } = useWordsContext()
  const search = useSearchParams()
  const createDailyPlan = search.get('kind') === 'daily'
  const chooseDailyDate = createDailyPlan && search.get('date') === 'choose'
  return <EnglishWeeklyPlanEditor
    key={chooseDailyDate ? 'choose' : createDailyPlan ? 'daily' : 'multi'}
    vocab={vocab}
    createDailyPlan={createDailyPlan}
    chooseDailyDate={chooseDailyDate}
  />
}

export default function AdminNewEnglishPlanPage() {
  return (
    <WordsProvider>
      <DarkScope>
        <div
          className="font-nunito min-h-screen text-[15px]"
          style={{ background: 'var(--wm-bg)', color: 'var(--wm-text)' }}
        >
          <div
            className="sticky top-0 z-30 border-b border-[var(--wm-border)]"
            style={{ background: 'rgb(15,23,42)' }}
          >
            <div className="mx-auto flex h-14 max-w-[800px] items-center gap-3 px-4">
              <Link
                href="/setting/plans/english"
                className="flex h-9 w-9 items-center justify-center rounded-full text-[#93c5fd] no-underline"
                style={{
                  background: 'rgba(96,165,250,.12)',
                  border: '1.5px solid rgba(96,165,250,.3)',
                }}
              >
                <span className="text-[14px] font-bold">←</span>
              </Link>
              <span className="text-[17px] font-extrabold text-[#e2e8f0]">新建英语计划</span>
            </div>
          </div>
          <Suspense fallback={<div role="status" className="p-6 text-center">加载中…</div>}>
            <EnglishPlanEditorBody />
          </Suspense>
        </div>
      </DarkScope>
    </WordsProvider>
  )
}
