'use client'

import Link from 'next/link'
import { useMemo, useState } from 'react'
import { Check } from '@rosie/ui'
import { Badge, Button, Switch } from '@rosie/ui/themes'
import { useChineseContext } from '../context/ChineseContext'
import { StartPracticeButton } from '../special/SpecialScopeFields'
import type { SpecialScope } from '../special/selection'
import { getBookPoems } from '../utils/chinese-book-content'
import { localLessonKey } from '../utils/chinese-helpers'
import { buildReview } from './bank'
import { isPictureWriting, needsRetry, resultOf, sectionOf, sections, trainingGroups, type SectionKey } from './sections'
import type { ReviewItem } from './types'
import type { useFormalHistory } from './useFormalHistory'
import { useReviewProgress } from './useReviewProgress'
import { ExampleButton } from './PictureWriting'
import { PictureWorks } from './PictureWorks'
import { useTrainingRound } from './useTrainingRound'

type Props = {
  mode: 'training' | 'picture'
  userId: string
  dailyWords?: string[][]
  scope: SpecialScope
  selected: SectionKey[]
  history: ReturnType<typeof useFormalHistory>
  disabled: boolean
  autoAdvance?: boolean
  onSharedProgress?: () => void
}

// 诗歌在原题库中只带诗歌编号。筛选时按教材出处定位，不改动题目或题号。
const poemLessons = new Map(getBookPoems('g2a').map(poem => [
  'poem-' + poem.id, poem.source === 'garden' ? `u${poem.unit}-garden` : `u${poem.unit}-l${poem.lesson}`,
]))

export default function ReviewControls({ mode, userId, dailyWords, scope, selected, history, disabled, onSharedProgress, autoAdvance }: Props) {
  const picture = mode === 'picture'
  const { lessonGroups, chars, reviewHolds, isCharDataReady, charDataError } = useChineseContext()
  const [skip, setSkip] = useState(true)
  const [groupIds, setGroupIds] = useState<string[]>([])
  const progress = useReviewProgress(userId, picture, history.sharedIds)
  const items = useMemo(() => {
    if (!isCharDataReady) return []
    const bank = buildReview(lessonGroups, chars, reviewHolds, dailyWords ?? [])
    return picture ? bank.items.filter(isPictureWriting)
      : [...bank.items.filter(item => !isPictureWriting(item)), ...bank.words.optional]
  }, [isCharDataReady, lessonGroups, chars, reviewHolds, dailyWords, picture])
  // 续练读取完整索引，新练习才应用当前单元、课次和题型。
  const exercises = useMemo(() => picture ? items : [...items, ...history.mistakes, ...history.missed],
    [picture, items, history.mistakes, history.missed])
  const round = useTrainingRound(exercises, progress, !picture && !!(history.loading || history.error), onSharedProgress, { autoAdvance })
  const { units, lessonKeys } = scope
  function inScope(item: ReviewItem) {
    if (!selected.includes(sectionOf(item.topic)) || !units.includes(item.unit)) return false
    if (!lessonKeys) return true
    const lesson = item.lessonKey ? localLessonKey(item.lessonKey) : poemLessons.get(item.id)
    return !!lesson && lessonKeys.includes(lesson)
  }
  const scoped = picture ? items : items.filter(inScope)
  const categories = picture ? [] : selected.map(key => ({
    key,
    groups: trainingGroups(key, scoped.filter(item => sectionOf(item.topic) === key))
      .map(([name, rows]) => ({ id: key + ':' + name, section: key, name, rows })),
  })).filter(category => category.groups.length)
  const active = categories.flatMap(category => category.groups).filter(group => groupIds.includes(group.id))
  // “样题复现词”和来源题组可能包含同一题。取并集，按原题库顺序出题。
  const picked = new Set(active.flatMap(group => group.rows))
  const subgroup = active.length ? scoped.filter(item => picked.has(item)) : undefined
  const focused = active.length ? [...new Set(active.map(group => group.section))] : selected
  const single = focused.length === 1 ? focused[0] : undefined
  const range = subgroup ?? scoped
  const pool = skip ? range.filter(item => !resultOf(item.id, progress.results)) : range
  const weak = (subgroup ?? exercises).filter(item => (picture || inScope(item)) && needsRetry(item, progress.results))
  const blocked = disabled || round.disabled || !isCharDataReady
  const available = new Set(pool.map(item => sectionOf(item.topic)))
  const missing = selected.filter(key => !categories.some(category => category.key === key))
  function toggleGroup(id: string) {
    const current = active.map(group => group.id)
    setGroupIds(current.includes(id) ? current.filter(key => key !== id) : [...current, id])
  }
  function summary() {
    if (!isCharDataReady) return charDataError ?? '正在读取题目…'
    if (picture) {
      if (!items.length) return '暂时没有可练的题目'
      if (!progress.ready) return '正在读取进度…'
      return pool.length ? `按顺序练习 · ${pool.length} 题` : '已全部练完，可关闭“跳过已练”重练'
    }
    if (!selected.length) return '请选择自测内容'
    if (!units.length) return '请至少选一个单元'
    if (lessonKeys?.length === 0) return '请至少选一课'
    if (!range.length) return '这个范围暂无对应题目，请调整单元或课次'
    if (!progress.ready || history.loading) return '正在读取进度…'
    if (!pool.length) return '已全部练完，可关闭“跳过已练”重练'
    const name = single ? sections[single][0] : `综合练习 · ${available.size} 类`
    return `${name} · ${pool.length} 题`
  }

  function start() {
    if (picture) round.practiceInOrder(pool)
    else round.practice(pool, focused.length > 1, skip)
  }

  return <>
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 className="flex items-center gap-2 text-lg font-extrabold">
        {picture ? '看图写话' : '分项自测'}
        {!!categories.length && <Badge color="orange" radius="full">
          {active.length ? `已选 ${active.length} 组` : '题组可多选'}
        </Badge>}
      </h2>
      {picture && <><ExampleButton /><PictureWorks owner={userId} onUpdated={onSharedProgress} /></>}
      {!!categories.length && <Button type="button" color="orange" variant={active.length ? 'soft' : 'solid'}
        className="min-h-11" disabled={disabled} aria-pressed={!active.length} onClick={() => setGroupIds([])}>全部</Button>}
    </div>
    {!!categories.length && <section aria-label="选择自测题组"
      className="space-y-4 min-[900px]:max-h-[38dvh] min-[900px]:overflow-y-auto min-[900px]:p-1">
      {categories.map(({ key, groups }) => <fieldset key={key} className="min-w-0" aria-label={sections[key][0]}>
        <legend className="mb-2 text-sm font-bold text-text-secondary">{sections[key][0]}</legend>
        <div className="flex flex-wrap gap-2">
          {groups.map(({ id, name, rows }) => {
            const checked = groupIds.includes(id)
            const done = rows.filter(item => resultOf(item.id, progress.results)).length
            return <Button key={id} type="button" size="2" radius="large" aria-label={name}
              aria-pressed={checked} color={checked ? 'orange' : 'gray'} variant={checked ? 'soft' : 'surface'}
              disabled={disabled} className="h-auto! min-h-11 max-w-full gap-2! py-2! text-left whitespace-normal!"
              onClick={() => toggleGroup(id)}>
              <span>{name}</span>
              <span className="min-w-4 text-center text-xs tabular-nums">
                {done ? `已练 ${done}/${rows.length}` : rows.length}
              </span>
              {checked && <Check aria-hidden size={16} strokeWidth={3} className="shrink-0" />}
            </Button>
          })}
        </div>
      </fieldset>)}
    </section>}
    <label className="flex min-h-11 items-center justify-between gap-3 font-bold">
      <span>跳过已练
        {!picture && <span className="block text-sm font-normal text-text-secondary">手写和自测中相同的题只练一次。</span>}
      </span>
      <Switch aria-label="跳过已练" color="orange" checked={skip} disabled={disabled} onCheckedChange={setSkip} />
    </label>
    <div className="grid gap-3 border-t border-kid-line pt-4">
      <p className="text-center text-sm font-bold text-orange-800" role="status">{summary()}</p>
      {!!pool.length && !!missing.length && <p className="text-sm text-text-secondary">
        所选范围内没有{missing.map(key => sections[key][0]).join('、')}的题目。
      </p>}
      <StartPracticeButton disabled={blocked || !pool.length}
        loading={progress.saving} onClick={start} />
      {!!round.remaining && <div className="space-y-2 border-t border-kid-line pt-3 text-center">
        <p className="text-sm font-bold">上次{picture ? '写话' : '自测'} · {round.nextItem?.title}</p>
        <p className="text-sm text-text-secondary">本次已完成 {round.completed} / {round.total} 题</p>
        <Button color="orange" variant="soft" size="3" disabled={blocked} onClick={round.resume}>继续练习</Button>
      </div>}
      {!!weak.length && <Button color="teal" variant="soft" size="3" disabled={blocked}
        onClick={() => picture ? round.practiceInOrder(weak) : round.practice(weak, false, false)}>错题重练 {weak.length}</Button>}
      <Button variant="ghost" color="gray" className="min-h-11" asChild>
        <Link prefetch={false} href={picture ? '/chinese/g2a/special?topic=picture-writing' : '/chinese/g2a/special?view=training'}>
          {picture ? '选图与范文' : '全部题组与复习记录'}
        </Link>
      </Button>
    </div>
    {round.alert}
    {round.dialogs}
  </>
}
