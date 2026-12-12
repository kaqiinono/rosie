'use client'

import type { ReactNode } from 'react'
import { PageShell } from '@rosie/ui'
import AiChatPanel from './AiChatPanel'

export default function AiAssistantPage({ chatPanel }: { chatPanel?: ReactNode }) {
  return (
    <PageShell
      title="问问不不"
      backHref="/"
      backLabel="返回炸弹乐园"
      width="narrow"
      padded={false}
      fillContent
    >
      <main className="relative mx-auto w-full max-w-[860px] flex-1">
        <div className="absolute inset-0">{chatPanel ?? <AiChatPanel />}</div>
      </main>
    </PageShell>
  )
}
