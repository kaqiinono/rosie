'use client'

import { useMemo, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import Link from 'next/link'
import { FormSelect, PracticeCompanion } from '@rosie/ui'
import {
  CharQuizRunner,
  buildGardenQuizItems,
  getGardenLessonGroups,
  lessonKeysMatch,
  useChineseContext,
} from '@rosie/chinese'

export default function ChineseGardenQuizPage() {
  const searchParams = useSearchParams()
  const lessonParam = searchParams.get('lesson')
  const { lessonGroups, charByKey, recordBatch, rewardChars, isCharDataReady, bookSlug } = useChineseContext()

  const gardenGroups = useMemo(() => getGardenLessonGroups(lessonGroups), [lessonGroups])
  const defaultKey = gardenGroups[0]?.lessonKey ?? 'u1-garden'
  const [lessonKey, setLessonKey] = useState('')
  const resolvedKey = (lessonParam ?? lessonKey) || defaultKey

  const items = useMemo(
    () =>
      isCharDataReady ? buildGardenQuizItems(lessonGroups, charByKey, resolvedKey, bookSlug) : [],
    [lessonGroups, charByKey, resolvedKey, isCharDataReady, bookSlug],
  )

  const pinyinPool = useMemo(() => [...new Set(items.map((i) => i.pinyin))], [items])

  const group = gardenGroups.find((g) => lessonKeysMatch(g.lessonKey, resolvedKey, bookSlug))

  if (!isCharDataReady) {
    return <p className="p-6 text-center text-sm text-text-secondary">字库未就绪</p>
  }

  if (gardenGroups.length === 0) {
    return <p className="p-6 text-center text-sm text-text-secondary">暂无园地课文数据</p>
  }

  return (
    <div className="mx-auto max-w-lg px-4 py-6">
      <header className="text-center">
        <h1 className="text-xl font-extrabold text-text-primary">识字加油站</h1>
        <p className="mt-1 text-sm text-text-secondary">语文园地 · 扩展认读生字</p>
      </header>

      <label className="mt-4 block text-xs font-bold text-text-secondary">
        选择园地
        <FormSelect
          value={resolvedKey}
          onValueChange={setLessonKey}
          options={gardenGroups.map((g) => ({
            value: g.lessonKey,
            label: `第${g.unit}单元 · ${g.lessonTitle}`,
          }))}
          ariaLabel="选择园地"
          size="2"
          className="mt-1 w-full"
        />
      </label>

      {group && group.recognize.length > 0 && (
        <p className="mt-3 text-center text-xs text-emerald-700">
          本园 {group.recognize.length} 个扩展认读字：{group.recognize.join(' ')}
        </p>
      )}

      <div className="mt-6">
        {!!items.length && <PracticeCompanion key={resolvedKey} subject="chinese" track="characters" compact />}
        {items.length === 0 ? (
          <p className="text-center text-sm text-text-secondary">本园地暂无认读字测验</p>
        ) : (
          <CharQuizRunner
            key={resolvedKey}
            onAnswer={result => rewardChars([{ ...result, track:'recognize' }])}
            items={items}
            pinyinPool={pinyinPool}
            onComplete={(results) => {
              recordBatch(
                results.map((r) => ({
                  charKey: r.charKey,
                  track: 'recognize' as const,
                  correct: r.correct,
                  answeredAt: r.answeredAt,
                })), 'session',
              )
            }}
          />
        )}
      </div>

      <Link
        href="/chinese/accumulation"
        className="mt-8 block text-center text-xs font-semibold text-teal-700 no-underline"
      >
        ← 日积月累
      </Link>
    </div>
  )
}
