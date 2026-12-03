'use client'

import type { ProblemSet } from '@rosie/core'
import LessonSidebar from '@rosie/math-kit/components/shared/LessonSidebar'
import { useG2Lesson11 } from './G2Lesson11Provider'

const BASE = '/math/ny/2/11'
const CONFIG = {
  basePath: BASE,
  activeClass: 'bg-teal-50 font-bold text-teal-700',
  sections: [
    { key: 'pretest', path: `${BASE}/pretest`, icon: '📝', label: '课前测' },
    { key: 'lesson', path: `${BASE}/lesson`, icon: '📖', label: '课堂讲解' },
    { key: 'workbook', path: `${BASE}/workbook`, icon: '📚', label: '练习册' },
    { key: 'supplement', path: `${BASE}/supplement`, icon: '📒', label: '附加题' },
    { key: 'alltest', path: `${BASE}/alltest`, icon: '🎯', label: '综合题库' },
  ],
  extraLinks: [],
} as const
export default function Sidebar({ problems }: { problems: ProblemSet }) {
  return <LessonSidebar config={CONFIG} problems={problems} useLessonContext={useG2Lesson11} />
}
