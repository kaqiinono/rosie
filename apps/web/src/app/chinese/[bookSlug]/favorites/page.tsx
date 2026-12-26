'use client'

import dynamic from 'next/dynamic'
import { ChineseFavoritesPage } from '@rosie/chinese'

const WorkbookDrill = dynamic(() => import('@/components/workbook/WorkbookDrill'), {
  loading: () => <p role="status">正在打开练习册…</p>,
})

export default function Page() {
  return <ChineseFavoritesPage workbook={(item, finish, onBusy) =>
    <WorkbookDrill item={item} finish={finish} onBusy={onBusy} />} />
}
