'use client'

import Link from 'next/link'
import { PageShell } from '@rosie/ui'
import { Button } from '@rosie/ui/themes'
import { DailyChallengeCard } from '@/components/spirit-pets/PixiuPanel'
import TodayDashboard from '@/components/today/TodayDashboard'
import TodayProgressBackup from '@/components/today/TodayProgressBackup'
import { useTodayLabel } from '@/components/today/useTodayLabel'

export default function TodayPage() {
  const label = useTodayLabel()

  return (
    <PageShell
      tone="mint"
      width="default"
      padded={false}
      backHref="/"
      icon="🗓️"
      title="今日计划"
      subtitle={label}
      actions={
        <>
          <Button asChild size="1" variant="soft" color="sky" radius="full">
            <Link href="/today/calendar">🗓️ 日历</Link>
          </Button>
          <Button asChild size="1" variant="soft" color="amber" radius="full">
            <Link href="/today/records">📈 记录</Link>
          </Button>
          <Button asChild size="1" variant="soft" color="green" radius="full">
            <Link href="/today/report">📊 报告</Link>
          </Button>
        </>
      }
    >
      <div className="pt-5">
        <TodayProgressBackup />
        <div className="mx-auto mb-4 max-w-3xl px-4"><DailyChallengeCard /></div>
        <TodayDashboard />
      </div>
    </PageShell>
  )
}
