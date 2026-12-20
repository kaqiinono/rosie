'use client'

import dynamic from 'next/dynamic'
import { PageShell, Star } from '@rosie/ui'
import { Badge } from '@rosie/ui/themes'

const DragonStudio = dynamic(() => import('@/components/pets-preview/DragonStudio'), {
  ssr: false,
  loading: () => <p role="status" className="py-24 text-center">正在准备天空龙的展台…</p>,
})

export default function PetsPreviewPage() {
  return (
    <PageShell title="驯龙工坊" width="wide" backHref="/demos" backLabel="返回 Demo 总入口"
      icon={<Star fill="#FFD675" color="#925115" size={24} />}
      actions={<Badge size="2" color="blue">3D · 造型对比</Badge>}>
      <DragonStudio />
    </PageShell>
  )
}
