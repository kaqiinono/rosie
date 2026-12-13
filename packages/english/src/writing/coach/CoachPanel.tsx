'use client'

import { LearningIcon, StickerCard } from '@rosie/ui'
import { Badge, Button } from '@rosie/ui/themes'
import type { ManuscriptPatch } from '../useManuscript'
import type { CourseProject, CourseJournal } from '../course/types'
import { dayAt, projectKey, years } from '../course/catalog'
import { containsContact, localCoachHint, writingStats } from './analysis'
import { teachingPoint } from './material'
import { useCoach } from './useCoach'
import CoachResponse from './CoachResponse'

interface Props {
  owner: string
  project: CourseProject
  journal: CourseJournal
  text: string
  busy: boolean
  update: (change: ManuscriptPatch) => void
}

export default function CoachPanel({ owner, project, journal, text, busy, update }: Props) {
  const position = journal.entries.length
  const { week, number, dayIndex, offset } = dayAt(project, position)
  const point = teachingPoint(project.grade, number, dayIndex, week)
  // Saved projects keep their earlier copy. The live endpoint can only resolve
  // today's catalog, so never ask it to judge a different prompt or source.
  const live = years[project.grade].find(item => item.firstWeek === project.firstWeek)?.weeks[offset]
  const matches = live && live.genre === week.genre &&
    JSON.stringify(teachingPoint(project.grade, number, dayIndex, live)) === JSON.stringify(point) &&
    (live.reading ? live.model : '') === (week.reading ? week.model : '')
  const note = point.kind === 'note' || point.kind === 'reflect'
  const { record, level, hint, pending, failure, review } = useCoach(
    owner, projectKey(project), position, text, busy, journal.coach?.[position],
    change => update(latest => {
      const log = latest.journal
      // A delayed response cannot undo typing, warm-up attempts, opened models
      // or the completion of a different day.
      if (!log || log.entries.length !== position || (note ? log.response : latest.body) !== text) return
      const next = change(log.coach?.[position] ?? { hints: 0, reviews: 0 })
      return { journal: { ...log, coach: { ...log.coach, [position]: next } } }
    }),
  )
  const stats = writingStats(text, point.title)
  const localHint = localCoachHint(text, week.genre, point)
  const personal = containsContact(text)
  const fresh = record.feedback && !record.changed
  const stop = fresh && record.feedback?.question === null
  return (
    <StickerCard tone="sky" as="section" className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 text-lg font-black text-sky-950">
          <LearningIcon name="focus" size={22} />写作教练
        </h3>
        {text.trim() && (
          <span className="text-text-secondary text-sm tabular-nums">
            {stats.wordCount} 个英文词{!note && week.genre !== 'creative' && ' · 约 ' + stats.sentences + ' 句'}
          </span>
        )}
      </div>
      <p className="text-sm leading-6"><strong>本周目标　</strong>{point.goal}</p>
      {(stats.used.length > 0 || stats.repeated.length > 0) && (
        <details className="text-sm">
          <summary className="cursor-pointer py-1 font-bold text-sky-900">看看我用了哪些词</summary>
          <div className="mt-2 flex flex-wrap gap-2">
            {stats.used.map(frame => <Badge key={frame} color="green" radius="full">用到了 {frame}</Badge>)}
            {stats.repeated.map(([word, count]) => (
              <Badge key={word} color="blue" radius="full" className="wrap-anywhere">{word} × {count}</Badge>
            ))}
          </div>
          {!!stats.repeated.length && <p className="mt-1">喜欢的词可以重复用，读起来顺口就好。</p>}
        </details>
      )}
      <div role="status" className="space-y-2">
        {failure && <p className="text-sm">{failure}</p>}
        {pending && <p>我在读你的文字。你可以继续写。</p>}
        {level > 0 && (
          <StickerCard variant="soft" radius="md" className="space-y-2">
            <Badge color="blue" radius="full">{level === 1 ? '本课提示' : '本周自查办法'}</Badge>
            <p className="leading-7">{level === 1 ? localHint : point.strategy}</p>
          </StickerCard>
        )}
        {!level && !pending && record.feedback && (
          record.changed ? (
            <details>
              <summary className="cursor-pointer py-1 font-semibold text-sky-900">文字改过了，回看上次反馈</summary>
              <CoachResponse feedback={record.feedback} changed />
            </details>
          ) : <CoachResponse feedback={record.feedback} />
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {!stop && (
          <Button color="blue" variant="soft" disabled={busy || pending}
            onClick={() => hint((level + 1) % 3)}>
            {level === 2 ? '收起提示' : level === 1 ? '看看自查办法' : '给我一个提示'}
          </Button>
        )}
        {!fresh && matches && (
          <Button color="violet" variant="soft" loading={pending}
            disabled={busy || pending || personal || !text.trim()} onClick={review}>
            {record.feedback ? '请 AI 再看看' : '请 AI 看看'}
          </Button>
        )}
        {level > 0 && level < 2 && (
          <Button variant="ghost" color="gray" onClick={() => hint(0)}>收起</Button>
        )}
      </div>
      {!fresh && (
        <p className="text-text-secondary text-xs leading-5">
          {!matches ? '这篇沿用原来的题目，可以用本课提示和自查办法。'
            : personal ? '文字里可能有联系方式或网址，请先去掉。你可以直接用本课提示。'
            : '点 AI 按钮会把当前' + (note ? '小纸条' : '正文') + '发给智谱。请用昵称，别写住址。不用 AI 也能完成本课。'}
        </p>
      )}
    </StickerCard>
  )
}
