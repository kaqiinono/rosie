import type { CourseWeek } from './types'
import { year6a } from './year6a'
import { year6b } from './year6b'
import { year6c } from './year6c'
import { year6d } from './year6d'

// G6 教师版为 2012 年版，学生版为 2009 年版。按 TE-32–35 排周，教学页码取学生版印刷页。
// 年表第 36 周未列学生页码，作品集回顾参照学生版相应章节。
export const year6: CourseWeek[] = [...year6a, ...year6b, ...year6c, ...year6d]
