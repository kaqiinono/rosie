'use client'

import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import type { ChineseLessonMeta, ChineseUnitEntry } from '../utils/g1b/types'
import type { ChineseLessonRow, LessonCharGroup } from '../types/chineseCharData'
import { getLessonGroup, findLessonRow } from '../utils/chinese-helpers'
import { chineseRoute } from '../utils/chinese-routes'
import { getLessonPassage } from '../utils/chinese-lesson-passage-helpers'
import { textbookLessonKey } from '../utils/chinese-lesson-display'
import { useChineseContext } from '../context/ChineseContext'
import LessonPassageView from './units/LessonPassageView'
import UnitSummary from './units/UnitSummary'
import { StickerCard } from '@rosie/ui'
import { Badge, Button } from '@rosie/ui/themes'

function resolveLessonRow(
  lessons: ChineseLessonRow[],
  key: string,
  bookSlug: string,
): ChineseLessonRow | undefined {
  return findLessonRow(lessons, key, bookSlug)
}

type LessonCardProps = {
  unit: ChineseUnitEntry
  lesson: ChineseLessonMeta
  lessonGroups: LessonCharGroup[]
  lessons: ChineseLessonRow[]
}

function LessonCard({ unit, lesson, lessonGroups, lessons }: LessonCardProps) {
  const { bookSlug } = useChineseContext()
  const key = textbookLessonKey(unit.unit, lesson)
  const group = getLessonGroup(lessonGroups, key, bookSlug)
  const row = resolveLessonRow(lessons, key, bookSlug)
  const passage = getLessonPassage(key, bookSlug)
  const isGarden = lesson.kind === 'garden'
  const isHappyReading = lesson.kind === 'happy_reading'

  return (
    <StickerCard as="article" elevation="sm" radius="md">
      <header className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="font-extrabold text-text-primary">{lesson.title}</h3>
          {lesson.requiresRecite && (
            <span className="text-xs font-semibold text-violet-700">
              需背诵{lesson.reciteParagraphs ? '第' + lesson.reciteParagraphs.join('、') + '自然段' : ''}
            </span>
          )}
        </div>
        {!isHappyReading && (
          <div className="flex flex-wrap gap-1.5">
            {isGarden ? (
              <Button asChild variant="solid" color="green" size="1" className="text-[10px]">
                <Link href={`${chineseRoute(bookSlug, 'garden')}?lesson=${key}`}>识字加油站</Link>
              </Button>
            ) : (
              <>
                <Button asChild variant="soft" color="sky" size="1" className="text-[10px]">
                  <Link href={`${chineseRoute(bookSlug, 'chars')}?lesson=${key}`}>生字</Link>
                </Button>
                {passage?.paragraphs.length ? (
                  <Button asChild variant="soft" color="orange" size="1" className="text-[10px]">
                    <Link href={chineseRoute(bookSlug, 'reading', key)}>阅读</Link>
                  </Button>
                ) : null}
              </>
            )}
          </div>
        )}
      </header>

      {group && (group.recognize.length > 0 || group.write.length > 0) && (
        <section className="mt-3">
          {group.recognize.length > 0 && (
            <div className="mb-2">
              <p className="text-[10px] font-bold text-sky-700">会认（{group.recognize.length}）</p>
              <div className="mt-1 flex flex-wrap gap-1">
                {group.recognize.map((ch, i) => (
                  <Badge
                    key={`r-${ch}-${i}`}
                    variant="soft"
                    radius="small"
                    color="sky"
                    className="min-w-8 flex-col px-1.5 py-0.5 text-sm font-bold"
                  >
                    {ch}
                    <span className="text-[9px] font-normal">{group.recognizePinyin[i]}</span>
                  </Badge>
                ))}
              </div>
            </div>
          )}
          {group.write.length > 0 && (
            <div>
              <p className="text-[10px] font-bold text-rose-700">会写（{group.write.length}）</p>
              <div className="mt-1 flex flex-wrap gap-1">
                {group.write.map((ch, i) => (
                  <Badge
                    key={`w-${ch}-${i}`}
                    variant="soft"
                    radius="small"
                    color="ruby"
                    className="min-w-8 flex-col px-1.5 py-0.5 text-sm font-bold"
                  >
                    {ch}
                    <span className="text-[9px] font-normal">{group.writePinyin[i]}</span>
                  </Badge>
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      {row && row.recallPhrases.length > 0 && (
        <StickerCard as="section" variant="soft" tone="warning" size="sm" radius="md" className="mt-3">
          <p className="text-[10px] font-bold text-amber-800">读一读，记一记</p>
          <p className="mt-1 text-xs leading-relaxed text-amber-900">
            {row.recallPhrases.join(' · ')}
          </p>
        </StickerCard>
      )}

      {!isGarden && !isHappyReading && (
        <section className="border-kid-line mt-4 border-t pt-3">
          <p className="mb-2 text-[10px] font-bold tracking-wide text-text-muted">课文</p>
          <LessonPassageView lessonKey={key} group={group} />
          {passage?.paragraphs.length ? null : (
            <p className="mt-1 text-[10px] text-text-muted">生字表与词语练习已可用；正文录入中。</p>
          )}
        </section>
      )}

      {isGarden && group && group.recognize.length > 0 && (
        <p className="mt-3 text-xs text-emerald-700">园地扩展认读：{group.recognize.join(' ')}</p>
      )}
    </StickerCard>
  )
}

type Props = {
  unit: ChineseUnitEntry
  lessonGroups: LessonCharGroup[]
  lessons: ChineseLessonRow[]
  isLoading?: boolean
}

export default function ChineseUnitPage({ unit, lessonGroups, lessons, isLoading }: Props) {
  const { bookSlug, user } = useChineseContext()
  const view = useSearchParams().get('view')
  if (view === 'summary') {
    return <UnitSummary key={`${bookSlug}-${unit.unit}-${user?.id}`} unit={unit} />
  }
  if (isLoading) {
    return <p className="p-6 text-center text-sm text-text-secondary">加载中…</p>
  }

  return (
    <div className="mx-auto max-w-2xl px-4 py-6">
      <header>
        <Button asChild color="orange" className="float-right">
          <Link href={chineseRoute(bookSlug, 'units', String(unit.unit)) + '?view=summary'}>单元总结</Link>
        </Button>
        <h1 className="text-xl font-extrabold text-text-primary">{unit.title}</h1>
        <p className="mt-1 text-sm text-text-secondary">
          {unit.unitType === 'literacy' ? '识字单元' : '阅读单元'} · {unit.lessons.length} 篇
        </p>
      </header>

      <div className="mt-6 space-y-4">
        {unit.lessons.map((lesson) => (
          <LessonCard
            key={`${unit.unit}-${lesson.lesson}-${lesson.title}`}
            unit={unit}
            lesson={lesson}
            lessonGroups={lessonGroups}
            lessons={lessons}
          />
        ))}
      </div>

      <StickerCard asChild interactive size="sm" radius="md" tone="mint" className="mt-8 block text-center text-sm font-bold text-emerald-900 no-underline">
        <Link href={`${chineseRoute(bookSlug, 'accumulation')}?unit=${unit.unit}`}>
          第 {unit.unit} 单元 · 日积月累 →
        </Link>
      </StickerCard>
    </div>
  )
}
