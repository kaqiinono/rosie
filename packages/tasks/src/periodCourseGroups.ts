import { bindEntry, practiceSelectionPath, type PracticeBinding, type PracticeEntry, type PracticeEntryRow } from './practiceEntries'

type Path = NonNullable<PracticeEntryRow['selectionPath']>
type Group = { id: string; label: string; rows: PracticeEntryRow[] }

function mathSection(row: PracticeEntryRow) {
  const { grade, seq, section } = row.values
  if (grade && seq && section) return section
  const path = row.selectionPath
  if (!path?.some(node => node.level === '课程')) return null
  return path.find(node => node.level === '题目类型')?.id ?? null
}

function course(row: PracticeEntryRow): { id: string; path: Path; recognized: boolean } {
  const v = row.values
  const path = practiceSelectionPath(row)
  const courseIndex = path.findIndex(node => node.level === '课程' || node.level === '课文')
  const throughCourse = path.slice(0, courseIndex + 1)
  const section = mathSection(row)
  if (section) {
    const gradeNode = path.find(node => node.level === '年级')
    const sectionNode = path.find(node => node.level === '题目类型')
    const grade = v.grade || gradeNode?.id
    const lesson = v.seq || path[courseIndex].id
    return {
      id: JSON.stringify(['math', grade, lesson, section]), recognized: true,
      path: [
        ...(grade ? [{ level: '年级', id: grade, label: gradeNode?.label ?? `${grade}年级` }] : []),
        { level: '课程', id: lesson, label: path[courseIndex]?.label ?? `第${lesson}讲` },
        { level: '题目类型', id: section, label: sectionNode?.label ?? section },
      ],
    }
  }

  let identity: string[] | undefined
  if (v.key && (v.sentenceId || v.stage || v.contentType?.startsWith('english-'))) identity = ['english-reading', v.key]
  else if (v.stage && v.unit && (v.lessonKey || v.lesson)) identity = ['english', v.stage, v.unit, v.lessonKey || v.lesson]
  else if (v.book && v.unitId) identity = ['grammar', v.book, v.unitId]
  else if (v.bookSlug && v.lessonKey) identity = ['chinese', v.bookSlug, v.lessonKey]
  else if (v.bookSlug && v.poemId) identity = ['poem', v.bookSlug, v.poemId]
  else if (courseIndex >= 0) identity = ['path', ...throughCourse.flatMap(node => [node.level, node.id])]
  const id = JSON.stringify(identity ?? ['row', row.id])
  const leafLevel = identity ? '课程' : '内容'
  const coursePath = courseIndex >= 0 ? throughCourse : [
    ...path, { level: leafLevel, id, label: v.sentenceId ? v.lesson || v.key : row.label },
  ]
  return { id, path: coursePath, recognized: !!identity }
}

/** The first occurrence of a course and the saved order of its rows determine display order. */
export function periodCourseGroups(rows: PracticeEntryRow[], startId?: string | null): Group[] {
  const start = startId ? rows.find(row => row.id === startId) : undefined
  const section = start && mathSection(start)
  const groups = new Map<string, Group>()
  for (const row of rows) {
    if (section && mathSection(row) !== section) continue
    const { id, path } = course(row)
    const existing = groups.get(id)
    if (existing) existing.rows.push(row)
    else {
      const label = path[path.length - 1].label === row.label ? row.label : path.map(node => node.label).join(' · ')
      groups.set(id, { id, label, rows: [row] })
    }
  }
  return [...groups.values()]
}

export function periodCoursePath(row: PracticeEntryRow): Path {
  return course(row).path
}

export function refreshPracticeBinding(value: PracticeBinding, entry: PracticeEntry, period: boolean): PracticeBinding {
  let startId: string | null = entry.rows.find(row => row.id === value.startId)?.id ?? entry.rows[0]?.id ?? null
  if (period) {
    const previous = periodCourseGroups(value.rows).find(group => group.rows.some(row => row.id === value.startId))
    const groups = periodCourseGroups(entry.rows)
    startId = (groups.find(group => group.id === previous?.id) ?? groups[0])?.rows[0].id ?? null
  } else {
    const selected = value.rows.find(row => row.id === value.startId)
    if (selected?.values.sentenceId) {
      const { key, sentenceId } = selected.values
      const matches = entry.rows.filter(row => row.values.sentenceId === sentenceId &&
        (key ? row.values.key === key : row.id === selected.id))
      startId = matches.find(row => row.id === selected.id)?.id ?? (matches.length === 1 ? matches[0].id : null)
    } else if (!value.startId && entry.rows.some(row => row.values.sentenceId)) {
      startId = null
    }
  }
  return { ...bindEntry(entry, startId ?? entry.rows[0]?.id ?? null), startId, progression: value.progression }
}

export function hasPeriodCourse(rows: PracticeEntryRow[]): boolean {
  return rows.some(row => course(row).recognized)
}
