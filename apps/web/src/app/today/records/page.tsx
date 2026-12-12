'use client'

import Link from 'next/link'
import { PageShell } from '@rosie/ui'
import { Button } from '@rosie/ui/themes'
import TodayPracticeRecords from '@/components/today/TodayPracticeRecords'
import { useTodayLabel } from '@/components/today/useTodayLabel'

export default function TodayRecordsPage() {
  const label = useTodayLabel()

  return (
    <PageShell
      tone="mint"
      width="default"
      padded={false}
      backHref="/"
      icon="📋"
      title="今日练习记录"
      subtitle={label}
      actions={
        <>
          <Button asChild size="1" variant="soft" color="amber" radius="full">
            <Link href="/today">今日计划</Link>
          </Button>
        </>
      }
    >
      <div className="pt-5">
        <TodayPracticeRecords />
      </div>
    </PageShell>
  )
}
