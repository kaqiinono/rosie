'use client'

import type { ProblemSet } from '@rosie/core'
import LessonAppHeader from '@rosie/math-kit/components/shared/LessonAppHeader'
import { useG2Lesson16 } from './G2Lesson16Provider'

const CONFIG = {
  basePath: '/math/ny/2/16',
  emoji: '🧩',
  titleShort: '乘除法数字谜',
  titleFull: '乘除法数字谜',
  titleColor: 'text-teal-700',
  navActiveColor: 'text-teal-700',
  navActiveBorderColor: '#0f766e',
} as const
export default function AppHeader({ problems }: { problems: ProblemSet }) {
  return <LessonAppHeader config={CONFIG} problems={problems} useLessonContext={useG2Lesson16} />
}
