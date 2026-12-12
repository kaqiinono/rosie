'use client'

import { Suspense, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { useTodayStr } from '@rosie/core'
import { Button } from '@rosie/ui/themes'
import HomeworkJournal from '@/components/time-tree/HomeworkJournal'
import PlanCalendar from './PlanCalendar'
import TodayDashboard from './TodayDashboard'
import { dateLabel } from './useTodayLabel'

/** Plan calendar page body: month grid on top, selected day's full dashboard below. */
export default function PlanCalendarDashboard() {
  return (
    <Suspense>
      <PlanCalendarDashboardBody />
    </Suspense>
  )
}

function PlanCalendarDashboardBody() {
  const searchParams = useSearchParams()
  const today = useTodayStr()
  const [selection, setSelection] = useState<string | null>(null)
  const selected = selection ?? today
  const [homework, setHomework] = useState(() => searchParams.get('view') === 'homework')
  const isToday = selected === today

  return (
    <>
      <div className="mx-auto max-w-[640px] px-4">
        <div className="mb-3 flex gap-2">
          <Button variant={homework ? 'soft' : 'solid'} onClick={() => setHomework(false)}>
            学习计划
          </Button>
          <Button variant={homework ? 'solid' : 'soft'} onClick={() => setHomework(true)}>
            作业执行
          </Button>
        </div>
        {homework ? (
          <HomeworkJournal calendar />
        ) : (
          <>
            <PlanCalendar selectedDate={selected} onSelectDate={date => setSelection(date === today ? null : date)} />

            <div className="mt-6 mb-1 flex items-center justify-between">
              <div className="text-text-primary flex items-center gap-2 text-[15px] font-extrabold">
                <span>📋</span>
                <span>
                  {dateLabel(selected)}
                  {isToday ? '（今天）' : ''}
                </span>
              </div>
              {!isToday && (
                <Button
                  type="button"
                  onClick={() => setSelection(null)}
                  variant="soft"
                  color="orange"
                  radius="full"
                  size="1"
                >
                  回到今天 ↑
                </Button>
              )}
            </div>
          </>
        )}
      </div>

      {/* Same 640px column as TodayDashboard below so header/calendar/body
          share one aligned axis (previously the 960px dashboard looked skewed). */}
      {!homework && (
        <TodayDashboard date={selected} containerClassName="mx-auto max-w-[640px] px-4 pb-12" />
      )}
    </>
  )
}
