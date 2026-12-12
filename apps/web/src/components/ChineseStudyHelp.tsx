'use client'

import dynamic from 'next/dynamic'
import { useState } from 'react'
import type { ChineseStudyTarget } from '@rosie/chinese'
import { AppDialog } from '@rosie/ui'

const StudyChat = dynamic(() => import('@rosie/ai').then((mod) => mod.AiChatPanel), {
  ssr: false,
  loading: () => <p role="status" className="py-8 text-center">正在打开讲解…</p>,
})

export function useChineseStudyHelp() {
  const [target, setTarget] = useState<ChineseStudyTarget | null>(null)
  if (!target) return { onExplain: setTarget, dialog: null }

  const poem = target.kind === 'poem'
  const sourceRef = `chinese:${target.kind}:${target.bookSlug}:${target.id}`
  const dialog = (
    <AppDialog
      open
      onOpenChange={(open) => { if (!open) setTarget(null) }}
      title={poem ? `不不讲解《${target.title}》` : '不不讲解 · 日积月累'}
      description={poem ? undefined : target.title}
      size="form"
      contentLayout="fill"
      mobileFullscreen
    >
      <div className="h-[70dvh] min-h-0 flex-auto">
        <StudyChat
          key={sourceRef}
          mode="overlay"
          context={{ subject: 'chinese', chineseStudyRef: sourceRef }}
          initialQuestion={poem ? '这首诗讲了什么？' : '请讲讲这条日积月累。'}
        />
      </div>
    </AppDialog>
  )
  return { onExplain: setTarget, dialog }
}
