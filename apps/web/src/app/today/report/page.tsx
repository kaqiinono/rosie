'use client'

import Link from 'next/link'
import { PageShell } from '@rosie/ui'
import { Button } from '@rosie/ui/themes'
import TodayReport from '@/components/today/TodayReport'
import { useTodayLabel } from '@/components/today/useTodayLabel'

export default function TodayReportPage() {
  const label = useTodayLabel()

  return (
    <PageShell
      tone="mint"
      width="default"
      padded={false}
      backHref="/today"
      icon="📊"
      title="今日练习报告"
      subtitle={label}
      actions={
        <>
          <Button asChild size="1" variant="soft" color="amber" radius="full">
            <Link href="/today/records">练习记录</Link>
          </Button>
        </>
      }
    >
      <div className="pt-2">
        <TodayReport />
      </div>
    </PageShell>
  )
}
