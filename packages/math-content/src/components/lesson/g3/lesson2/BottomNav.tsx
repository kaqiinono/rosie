'use client'

import LessonBottomNav from '@rosie/math-kit/components/shared/LessonBottomNav'
import { useG3Lesson2 } from './G3Lesson2Provider'

export default function BottomNav() {
  return (
    <LessonBottomNav
      config={{
        basePath: '/math/ny/3/2',
        activeColor: 'text-teal-700',
        secondarySection: 'supplement',
      }}
      useLessonContext={useG3Lesson2}
    />
  )
}
