'use client'

import Link from 'next/link'
import { PageShell } from '@rosie/ui'
import { Button } from '@rosie/ui/themes'
import PlanCalendarDashboard from '@/components/today/PlanCalendarDashboard'
import { useTodayLabel } from '@/components/today/useTodayLabel'

export default function PlanCalendarPage() {
  const label = useTodayLabel()

  return (
    <PageShell
      tone="mint"
      width="default"
      padded={false}
      backHref="/today"
      icon="🗓️"
      title="计划日历"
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
        <PlanCalendarDashboard />
      </div>
    </PageShell>
  )
}
