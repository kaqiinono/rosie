'use client'

import type { ProblemSet } from '@rosie/core'
import LessonAppHeader from '@rosie/math-kit/components/shared/LessonAppHeader'
import { useG1Lesson45 } from './G1Lesson45Provider'

const CONFIG = {
  basePath: '/math/ny/1/45',
  emoji: '🔥',
  titleShort: '火柴棒',
  titleFull: '变身',
  titleColor: 'text-teal-700',
  navActiveColor: 'text-teal-700',
  navActiveBorderColor: '#0f766e',
} as const
export default function AppHeader({ problems }: { problems: ProblemSet }) {
  return <LessonAppHeader config={CONFIG} problems={problems} useLessonContext={useG1Lesson45} />
}
