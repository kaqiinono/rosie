'use client'

import LessonBottomNav from '@rosie/math-kit/components/shared/LessonBottomNav'
import { useG2Lesson11 } from './G2Lesson11Provider'

export default function BottomNav() {
  return (
    <LessonBottomNav
      config={{
        basePath: '/math/ny/2/11',
        activeColor: 'text-teal-700',
        secondarySection: 'supplement',
      }}
      useLessonContext={useG2Lesson11}
    />
  )
}
