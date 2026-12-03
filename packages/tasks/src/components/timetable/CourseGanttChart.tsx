'use client'

import { createContext, useContext, useMemo } from 'react'
import { Locale } from '@svar-ui/react-core'
import { Gantt, Willow, type IColumnConfig, type ITask } from '@svar-ui/react-gantt'
import { Button, Flex, Text } from '@rosie/ui/themes'
import { courseColor } from '../../courseColors'
import { dateAfter } from '../../time'
import { DEFAULT_COURSE_PRIORITY, SUBJECTS, type TimetableCourse, type TimetableData } from '../../types'
import {
  buildCourseTimelines, calendarDay, calendarWeekStart, courseChartScale, timelineStatusLabels, type GanttScale,
} from './courseGanttTimeline'
import { useCourseGanttPinchZoom } from './useCourseGanttPinchZoom'
import '@svar-ui/react-gantt/all.css'

type CourseTimeline = ReturnType<typeof buildCourseTimelines>[number]
const TimelineContext = createContext<{
  timelines: ReadonlyMap<string, CourseTimeline>
  positionPercent: (date: string) => number
  onOpenCourse: (course: TimetableCourse, trigger: HTMLButtonElement) => void
} | null>(null)

// SVAR uses the device calendar. Construct local dates from the timetable's Shanghai date labels.
const chartDate = (date: string) => new Date(date + 'T00:00:00')
const zhWeek = { lang: 'zh-CN', calendar: { weekStart: 1 } }
const yearMonth = (date: Date) => `${date.getFullYear()}年${date.getMonth() + 1}月`
const monthDay = (date: Date) => `${date.getMonth() + 1}/${date.getDate()}`

function highlightWeekend(date: Date, unit: string) {
  const weekday = date.getDay()
  return unit === 'day' && (weekday === 0 || weekday === 6) ? 'tasks-course-gantt-weekend' : ''
}

function CourseCell({ row }: Parameters<NonNullable<IColumnConfig['cell']>>[0]) {
  const context = useContext(TimelineContext)
  const course = 'id' in row && typeof row.id === 'string' ? context?.timelines.get(row.id)?.course : undefined
  if (!course || !context) return null
  return (
    <Button type="button" size="1" variant="ghost" color="gray" title={course.name} aria-haspopup="dialog"
      className="m-0! h-auto! min-h-8 w-full min-w-0 justify-start! px-1! py-1! text-left"
      onClick={event => {
        event.stopPropagation()
        context.onOpenCourse(course, event.currentTarget)
      }}>
      <span className="min-w-0">
        <span className="block truncate text-sm font-semibold">{course.name}</span>
        <span className="block truncate text-xs font-normal text-[var(--gray-11)]">
          {course.priority ?? DEFAULT_COURSE_PRIORITY} · {SUBJECTS[course.subject]}{course.archived_at && ' · 已归档'}
        </span>
      </span>
    </Button>
  )
}

const columns: IColumnConfig[] = [{ id: 'text', header: '课程', width: 144, sort: false, cell: CourseCell }]

function CourseBar({ data }: { data: ITask }) {
  const context = useContext(TimelineContext)
  const timeline = context?.timelines.get(String(data.id))
  if (!timeline || !context) return null
  const { course, spans } = timeline
  const color = courseColor(course)
  return spans.map(span => {
    const start = context.positionPercent(span.from)
    const end = context.positionPercent(span.to)
    const last = dateAfter(span.to, -1)
    const dates = last === span.from ? span.from : `${span.from} 至 ${last}`
    const label = `${course.name}，${dates}，${timelineStatusLabels[span.status]}`
    return (
      <Button key={`${span.status}:${span.from}`} type="button" size="1" variant="ghost"
        className="tasks-course-gantt-span" data-status={span.status}
        aria-label={`查看课程详情，${label}`} aria-haspopup="dialog" title={label}
        style={{ left: `${start}%`, width: `${end - start}%`, color: span.status === 'cancelled' ? undefined : color.value }}
        onClick={event => {
          event.stopPropagation()
          context.onOpenCourse(course, event.currentTarget)
        }} />
    )
  })
}

export default function CourseGanttChart({
  courses, data, from, to, today, scale, showCancelled, hideEmptyCourses, onOpenCourse,
}: {
  courses: TimetableCourse[]
  data: Pick<TimetableData, 'rules' | 'exceptions'>
  from: string
  to: string
  today: string
  scale: GanttScale
  showCancelled: boolean
  hideEmptyCourses: boolean
  onOpenCourse: (course: TimetableCourse, trigger: HTMLButtonElement) => void
}) {
  const rows = useMemo(() => {
    const timelines = buildCourseTimelines(courses, data, from, to, showCancelled)
    return hideEmptyCourses ? timelines.filter(row => row.spans.length > 0) : timelines
  }, [courses, data, from, to, showCancelled, hideEmptyCourses])
  const timelines = useMemo(() => new Map(rows.map(row => [row.course.id, row])), [rows])
  const axis = useMemo(() => courseChartScale(scale, from, to), [scale, from, to])
  // One transparent SVAR task establishes the row and scale. The task template draws only scheduled date spans.
  const tasks = useMemo<ITask[]>(() => rows.map(({ course }) => ({
    id: course.id, text: course.name, start: chartDate(axis.start), end: chartDate(axis.end),
  })), [rows, axis])
  const scales = useMemo(() => {
    const todayPeriod = scale === 'month' ? today.slice(0, 7) + '-01'
      : scale === 'week' ? calendarWeekStart(today) : today
    const current = chartDate(todayPeriod).getTime()
    const firstDay = calendarDay(axis.start)
    const formatWeek = (date: Date) => {
      const startDay = Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86_400_000
      const week = Math.floor((startDay - firstDay) / 7) + 1
      const end = new Date(date.getTime())
      end.setDate(end.getDate() + 6)
      return `W${week}\n${monthDay(date)}–${monthDay(end)}`
    }
    const detail = {
      unit: scale,
      step: 1,
      format: scale === 'week' ? formatWeek : scale === 'month' ? yearMonth : monthDay,
      css: (date: Date) => date.getTime() === current ? 'tasks-course-gantt-current' : '',
    }
    return scale === 'day' ? [{ unit: 'month', step: 1, format: yearMonth }, detail] : [detail]
  }, [axis.start, scale, today])
  const range = useMemo(() => ({ start: chartDate(axis.start), end: chartDate(axis.end) }), [axis])
  const timelineWidth = axis.position(axis.end)
  const { chartRef, ganttRef } = useCourseGanttPinchZoom(axis.cellWidth, Math.round(timelineWidth / axis.cellWidth))
  const hasFlexible = rows.some(row => row.spans.some(span => span.status === 'flexible'))
  const hasCancelled = rows.some(row => row.spans.some(span => span.status === 'cancelled'))

  if (!rows.length) {
    return <Text as="p" size="2" color="gray" role="status">所选时间范围内没有符合筛选的排课。</Text>
  }

  // SVAR widens the full-range task to fill the chart. Position spans relative to that task.
  const positionPercent = (date: string) => axis.position(date) / timelineWidth * 100

  return (
    <TimelineContext.Provider value={{ timelines, positionPercent, onOpenCourse }}>
      <div key={`${scale}:${axis.start}:${axis.end}`} ref={chartRef} className="min-h-0 flex-1" data-scale={scale}>
        <Locale words={zhWeek}>
          <Willow fonts={false}>
            <Gantt ref={ganttRef} readonly autoScale={false}
              tasks={tasks} columns={columns} taskTemplate={CourseBar} scales={scales} lengthUnit={scale}
              highlightTime={scale === 'day' ? highlightWeekend : undefined}
              start={range.start} end={range.end} cellWidth={axis.cellWidth} cellHeight={52} scaleHeight={scale === 'week' ? 42 : 30} />
          </Willow>
        </Locale>
      </div>
      {(hasFlexible || hasCancelled) && (
        <Flex align="center" gap="3" px="2" py="1" className="tasks-course-gantt-legend">
          <Text size="1" color="gray">实条 · 排课</Text>
          {hasFlexible && <Text size="1" color="gray">细彩线 · 灵活排课</Text>}
          {hasCancelled && <Text size="1" color="gray">细灰线 · 停课</Text>}
        </Flex>
      )}
    </TimelineContext.Provider>
  )
}
