'use client'

import LessonBottomNav from '@rosie/math-kit/components/shared/LessonBottomNav'
import { useG1Lesson45 } from './G1Lesson45Provider'

export default function BottomNav() {
  return (
    <LessonBottomNav
      config={{
        basePath: '/math/ny/1/45',
        activeColor: 'text-teal-700',
        secondarySection: 'supplement',
      }}
      useLessonContext={useG1Lesson45}
    />
  )
}
