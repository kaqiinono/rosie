import type { Metadata } from 'next'
import { PageShell } from '@rosie/ui'
import { SpiritEntryPrototype } from '@/components/spirit-pets/SpiritEntryPrototype'

export const metadata: Metadata = {
  title: '灵宠入口卡原型 · Rosie',
  robots: { index: false, follow: false },
}

export default function SpiritEntryCardPreviewPage() {
  return (
    <PageShell
      title="灵宠入口卡原型"
      subtitle="与正式首页共用卡片视图，独立展示桌面和手机布局。"
      tone="mint"
      backHref="/demos"
    >
      <SpiritEntryPrototype />
    </PageShell>
  )
}
