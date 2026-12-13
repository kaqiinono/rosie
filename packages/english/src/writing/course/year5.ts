import type { CourseWeek } from './types'
import { year5a } from './year5a'
import { year5b } from './year5b'
import { year5c } from './year5c'
import { year5d } from './year5d'

// Write Source G5 (2012). One nine-week quarter per timetable page, TE-32 through TE-35.
export const year5: CourseWeek[] = [...year5a, ...year5b, ...year5c, ...year5d]
