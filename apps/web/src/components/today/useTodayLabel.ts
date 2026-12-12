'use client'

import { useTodayStr } from '@rosie/core'

const weekdays = ['周日', '周一', '周二', '周三', '周四', '周五', '周六']

export function dateLabel(day: string): string {
  const d = new Date(day + 'T00:00:00Z')
  return `${d.getUTCMonth() + 1}月${d.getUTCDate()}日 ${weekdays[d.getUTCDay()]}`
}

export function useTodayLabel(): string {
  return dateLabel(useTodayStr())
}
