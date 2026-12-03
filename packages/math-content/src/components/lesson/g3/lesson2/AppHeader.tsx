'use client'

import type { ProblemSet } from '@rosie/core'
import LessonAppHeader from '@rosie/math-kit/components/shared/LessonAppHeader'
import { useG3Lesson2 } from './G3Lesson2Provider'

const CONFIG = {
  basePath: '/math/ny/3/2',
  emoji: '✖️',
  titleShort: '乘除法巧算',
  titleFull: '数形结合学乘除法巧算',
  titleColor: 'text-teal-700',
  navActiveColor: 'text-teal-700',
  navActiveBorderColor: '#0f766e',
} as const
export default function AppHeader({ problems }: { problems: ProblemSet }) {
  return <LessonAppHeader config={CONFIG} problems={problems} useLessonContext={useG3Lesson2} />
}
