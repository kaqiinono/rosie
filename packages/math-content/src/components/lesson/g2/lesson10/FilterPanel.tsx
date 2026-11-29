'use client'

import { createFilterPanel } from '@rosie/math-kit/components/shared/FilterPanel'
import { PROBLEM_TYPES, TAG_STYLE } from '@rosie/math-content/utils/g2/lesson10-data'
import ProblemDetail from './ProblemDetail'

export type {
  Filters,
  MasteryFilter,
  FilterPanelProps,
} from '@rosie/math-kit/components/shared/FilterPanel'
export default createFilterPanel(
  {
    base: '/math/ny/2/10',
    worksheetHref: '/math/ny/worksheets/g2-10',
    title: '🎯 综合题库 · 第10讲',
    theme: {
      btnOn: 'border-amber-600 bg-amber-600 text-white',
      btnOff: 'border-amber-300 bg-amber-50 text-amber-700',
      containerBorder: 'border-amber-200',
      containerGradient: 'bg-kid-paper',
      titleColor: 'text-text-primary',
      labelColor: 'text-text-secondary',
      toggleColor: 'text-amber-500 hover:text-amber-700',
      progressTrack: 'bg-amber-100',
      progressAttempted: 'bg-amber-600',
      progressMastered: 'bg-amber-900',
      dotColor: 'text-text-secondary',
      strongColor: 'text-text-primary',
      srcBadge: 'bg-amber-100 text-amber-800',
      accentClass: 'text-amber-700',
    },
    sourceBtns: [
      { key: 'pretest', label: '📝 课前测' },
      { key: 'lesson', label: '📖 课堂' },
      { key: 'homework', label: '✏️ 课后巩固' },
      { key: 'supplement', label: '📒 附加题' },
    ],
    typeBtns: PROBLEM_TYPES.map((type) => ({ key: type.tag, label: `${type.icon} ${type.label}` })),
    tagColors: TAG_STYLE,
  },
  ProblemDetail,
)
