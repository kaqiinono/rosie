'use client'

import type { ProblemSet } from '@rosie/core'
import LessonAppHeader from '@rosie/math-kit/components/shared/LessonAppHeader'
import { useG2Lesson11 } from './G2Lesson11Provider'

const CONFIG = {
  basePath: '/math/ny/2/11',
  emoji: '✍️',
  titleShort: '一笔画与火柴棍',
  titleFull: '一笔画与火柴棍问题',
  titleColor: 'text-teal-700',
  navActiveColor: 'text-teal-700',
  navActiveBorderColor: '#0f766e',
} as const
export default function AppHeader({ problems }: { problems: ProblemSet }) {
  return <LessonAppHeader config={CONFIG} problems={problems} useLessonContext={useG2Lesson11} />
}
