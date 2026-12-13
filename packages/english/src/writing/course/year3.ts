import type { CourseWeek } from './types'
import { year3a } from './year3a'
import { year3b } from './year3b'
import { year3c } from './year3c'
import { year3d } from './year3d'

// Write Source G3, Houghton Mifflin Harcourt © 2012. Yearlong Timetable TE-32–35.
export const year3: CourseWeek[] = [...year3a, ...year3b, ...year3c, ...year3d]
