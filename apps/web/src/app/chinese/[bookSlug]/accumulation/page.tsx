'use client'

import { ChineseAccumulationPage } from '@rosie/chinese'
import { useChineseStudyHelp } from '@/components/ChineseStudyHelp'

export default function ChineseBookAccumulationRoute() {
  const { onExplain, dialog } = useChineseStudyHelp()
  return (
    <>
      <ChineseAccumulationPage onExplain={onExplain} />
      {dialog}
    </>
  )
}
