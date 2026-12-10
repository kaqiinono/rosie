'use client'

import LessonBottomNav from '@rosie/math-kit/components/shared/LessonBottomNav'
import { useG2Lesson16 } from './G2Lesson16Provider'

export default function BottomNav() {
  return (
    <LessonBottomNav
      config={{
        basePath: '/math/ny/2/16',
        activeColor: 'text-teal-700',
      }}
      useLessonContext={useG2Lesson16}
    />
  )
}
