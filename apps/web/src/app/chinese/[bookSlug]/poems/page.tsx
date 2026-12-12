'use client'

import { ChinesePoemsPage } from '@rosie/chinese'
import { useChineseStudyHelp } from '@/components/ChineseStudyHelp'

export default function ChineseBookPoemsRoute() {
  const { onExplain, dialog } = useChineseStudyHelp()
  return (
    <>
      <ChinesePoemsPage onExplain={onExplain} />
      {dialog}
    </>
  )
}
