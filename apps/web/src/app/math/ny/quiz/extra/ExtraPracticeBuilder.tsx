'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import { useAuth } from '@rosie/core'
import { StickerCard } from '@rosie/ui'
import { Button, Checkbox, RadioGroup, TextField } from '@rosie/ui/themes'
import { GRADE_LABEL } from '@rosie/math-kit/utils/lesson-grade'
import type { LessonEntry } from '@rosie/math-kit/utils/lesson-registry'
import { questionCount, type LessonMenu } from '@rosie/math-content/utils/g2/worksheets/model'
import { requestExtraPractice } from '@/lib/math-extra-practice/client'
import {
  EXTRA_PRACTICE_HISTORY_PAGE, EXTRA_PRACTICE_LIMIT, extraModeOptions, extraWorksheetSettings, isConfigurableExtraMode, standardModes,
  type ExtraGroupSelection, type ExtraMode, type ExtraPaper, type ExtraPaperSummary,
} from '@/lib/math-extra-practice/model'

const dateFormatter = new Intl.DateTimeFormat('zh-CN', { timeZone: 'Asia/Shanghai', dateStyle: 'medium' })
const base = '/math/ny/quiz/extra'

function ExtraPracticeHistory({ userId }: { userId: string }) {
  const [history, setHistory] = useState<ExtraPaperSummary[]>([])
  const [hasMore, setHasMore] = useState(false)
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState(false)
  const [request, setRequest] = useState({ offset: 0 })

  useEffect(() => {
    const controller = new AbortController()
    void requestExtraPractice<{ papers: ExtraPaperSummary[]; hasMore: boolean }>(userId, `?offset=${request.offset}`, { signal: controller.signal })
      .then(result => {
        if (controller.signal.aborted) return
        setHistory(previous => request.offset ? [...previous, ...result.papers.filter(paper => !previous.some(item => item.id === paper.id))] : result.papers)
        setHasMore(result.hasMore)
      }).catch(() => {
        if (!controller.signal.aborted) setFailed(true)
      }).finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => controller.abort()
  }, [request, userId])

  function load(offset: number) {
    setFailed(false)
    setLoading(true)
    setRequest({ offset })
  }

  return <section className="space-y-2" aria-labelledby="extra-history-heading">
    <h2 id="extra-history-heading" className="text-lg font-bold">课外题记录</h2>
    {!history.length && !failed && <p className="text-sm text-text-secondary">{loading ? '正在读取课外题记录…' : '暂无课外题记录。'}</p>}
    <ul className="space-y-2">
      {history.map(paper => <li key={paper.id}>
        <StickerCard asChild interactive size="sm">
          <Link className="block" href={`${base}/${paper.id}`}>
            <p className="font-bold">{paper.title}</p>
            <p className="mt-1 text-sm text-text-secondary">{paper.questionCount} 题 · {paper.submittedAt ? '已交卷' : '可继续作答'} · {dateFormatter.format(new Date(paper.createdAt))}</p>
          </Link>
        </StickerCard>
      </li>)}
    </ul>
    {failed ? <div role="alert" className="flex items-center gap-2 text-sm">课外题记录读取失败。<Button onClick={() => load(request.offset)} size="1" variant="soft">重试</Button></div>
      : hasMore && <Button onClick={() => load(request.offset + EXTRA_PRACTICE_HISTORY_PAGE)} disabled={loading} variant="soft">{loading ? '加载中…' : '加载更多'}</Button>}
  </section>
}

function menuKey(menu: LessonMenu) {
  return `${menu.grade ?? 2}-${menu.seq}`
}

function defaultGroups(menu: LessonMenu): ExtraGroupSelection {
  return Object.fromEntries(menu.groups.map(group => [group.id, { variants: group.variants.map(item => item.id), count: 1 }]))
}

export default function ExtraPracticeBuilder(props: { menus: LessonMenu[]; unsupported: LessonEntry[] }) {
  const { user } = useAuth()
  if (!user) return null
  return <AccountBuilder key={user.id} userId={user.id} {...props} />
}

function AccountBuilder({ userId, menus, unsupported }: { userId: string; menus: LessonMenu[]; unsupported: LessonEntry[] }) {
  const router = useRouter()
  const [selected, setSelected] = useState<string[]>([])
  const [mode, setMode] = useState<ExtraMode>('variants')
  const [groupSelections, setGroupSelections] = useState<Record<string, ExtraGroupSelection>>({})
  const [creating, setCreating] = useState(false)
  const [error, setError] = useState('')
  const pendingId = useRef<string | null>(null)
  const submitLock = useRef(false)
  const active = menus.filter(menu => selected.includes(menuKey(menu)))
  const modes = active.length ? extraModeOptions(active[0]).filter(item => active.every(menu => extraModeOptions(menu).some(option => option.value === item.value))) : standardModes
  const activeMode = modes.some(option => option.value === mode) ? mode : 'variants'
  const configurable = isConfigurableExtraMode(activeMode)
  const selections = active.map(menu => ({
    grade: menu.grade ?? 2,
    seq: menu.seq,
    groups: configurable ? Object.fromEntries(Object.entries(groupSelections[menuKey(menu)] ?? defaultGroups(menu))
      .filter(([, group]) => group.variants.length)
      .map(([id, group]) => [id, { ...group, count: activeMode === 'custom' ? group.count : 1 }])) : undefined,
  }))
  let validation = ''
  let total = 0
  try {
    for (const [index, menu] of active.entries()) {
      const count = questionCount(extraWorksheetSettings(menu, activeMode, selections[index].groups))
      if (count < 1 || count > 200) throw new Error(`第 ${menu.seq} 讲请选择 1～200 题。`)
      total += count
    }
    if (total > EXTRA_PRACTICE_LIMIT) validation = `每份课外题最多 ${EXTRA_PRACTICE_LIMIT} 题，可减少讲次或题量。`
  } catch (failure) {
    validation = failure instanceof Error ? failure.message : '请检查题量和变式。'
  }

  function configChanged() {
    setError('')
    pendingId.current = null
  }

  function selectLessons(next: string[]) {
    configChanged()
    if (!menus.filter(menu => next.includes(menuKey(menu))).every(menu => extraModeOptions(menu).some(option => option.value === activeMode))) setMode('variants')
    setSelected(next)
  }

  function setGroup(menu: LessonMenu, groupId: string, value: ExtraGroupSelection[string]) {
    configChanged()
    setGroupSelections(prev => ({ ...prev, [menuKey(menu)]: { ...(prev[menuKey(menu)] ?? defaultGroups(menu)), [groupId]: value } }))
  }

  async function create() {
    if (submitLock.current || !total || validation) return
    submitLock.current = true
    setCreating(true)
    setError('')
    try {
      const id = pendingId.current ?? crypto.randomUUID()
      pendingId.current = id
      const paper = await requestExtraPractice<ExtraPaper>(userId, '', {
        method: 'POST', body: JSON.stringify({ id, mode: activeMode, lessons: selections }),
      })
      router.push(`${base}/${paper.id}`)
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : '组卷失败，请重试。')
      submitLock.current = false
      setCreating(false)
    }
  }

  return <main className="mx-auto max-w-3xl space-y-5 px-4 py-6 text-text-primary">
    <Button asChild variant="ghost"><Link href="/math/ny/quiz">返回综合组卷</Link></Button>
    <h1 className="text-2xl font-bold">课外题</h1>
    <StickerCard size="md">
      <fieldset disabled={creating}>
        <legend className="mb-2 font-bold">选择讲次</legend>
        <div className="mb-3 flex flex-wrap gap-2">
          <Button size="1" variant="soft" onClick={() => selectLessons(menus.map(menuKey))}>全选支持的讲次</Button>
          <Button size="1" variant="soft" onClick={() => selectLessons([])}>清空</Button>
        </div>
        <div className="grid gap-x-4 sm:grid-cols-2">
          {menus.map(menu => <label key={menuKey(menu)} className="flex min-h-11 items-center gap-2 text-sm">
            <Checkbox checked={selected.includes(menuKey(menu))} onCheckedChange={checked => selectLessons(checked === true ? [...selected, menuKey(menu)] : selected.filter(key => key !== menuKey(menu)))} />
            {GRADE_LABEL[menu.grade ?? 2]}第 {menu.seq} 讲 · {menu.title}
          </label>)}
        </div>
        {unsupported.length > 0 && <details className="mt-2 text-sm text-text-secondary">
          <summary className="cursor-pointer py-2">暂未支持的讲次</summary>
          {[...new Set(unsupported.map(lesson => lesson.grade))].map(grade => <p key={grade} className="py-1">
            {grade === 1 ? '一年级' : grade === 2 ? '二年级' : `${grade} 年级`}第 {unsupported.filter(lesson => lesson.grade === grade).map(lesson => lesson.seq).join('、')} 讲
          </p>)}
        </details>}
      </fieldset>
    </StickerCard>
    <StickerCard size="md">
      <fieldset disabled={creating}>
        <legend id="extra-practice-mode" className="mb-2 font-bold">组卷方式</legend>
        <RadioGroup.Root aria-labelledby="extra-practice-mode" value={activeMode} disabled={creating}
          onValueChange={value => { configChanged(); setMode(value as ExtraMode) }}>
          {modes.map(option => <RadioGroup.Item key={option.value} value={option.value} className="min-h-11">
            <span>{option.label}<span className="ml-2 text-sm text-text-secondary">{option.description}</span></span>
          </RadioGroup.Item>)}
        </RadioGroup.Root>
      </fieldset>
    </StickerCard>
    {configurable && active.map(menu => {
      const groups = groupSelections[menuKey(menu)] ?? defaultGroups(menu)
      return <StickerCard key={menuKey(menu)} size="md">
        <details open={active.length === 1 ? true : undefined}>
          <summary className="cursor-pointer py-1 font-bold">{GRADE_LABEL[menu.grade ?? 2]}第 {menu.seq} 讲 · {menu.title}</summary>
          <fieldset disabled={creating}>
            <legend className="sr-only">第 {menu.seq} 讲的变式</legend>
            <div className="mt-2 flex gap-2">
              <Button size="1" variant="soft" onClick={() => { configChanged(); setGroupSelections(prev => ({ ...prev, [menuKey(menu)]: defaultGroups(menu) })) }}>全选变式</Button>
              <Button size="1" variant="soft" onClick={() => { configChanged(); setGroupSelections(prev => ({ ...prev, [menuKey(menu)]: {} })) }}>清空变式</Button>
            </div>
            {menu.groups.map(group => {
              const selection = groups[group.id] ?? { variants: [], count: 1 }
              const all = selection.variants.length === group.variants.length
              return <div key={group.id} className="mt-3 border-t border-kid-line pt-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="flex min-h-11 items-center gap-2 font-semibold">
                    <Checkbox checked={all ? true : selection.variants.length ? 'indeterminate' : false}
                      onCheckedChange={() => setGroup(menu, group.id, { ...selection, variants: all ? [] : group.variants.map(item => item.id) })} />
                    {group.label}
                  </label>
                  {activeMode === 'custom' && <label className="flex items-center gap-2 text-sm">题量
                    <TextField.Root className="w-20" type="number" min={1} max={200} disabled={!selection.variants.length}
                      aria-label={`${group.label}题量`} value={selection.count || ''}
                      onChange={event => setGroup(menu, group.id, { ...selection, count: Number(event.target.value) })} />
                  </label>}
                </div>
                <div className="flex flex-wrap gap-x-5">
                  {group.variants.map(variant => <label key={variant.id} className="flex min-h-11 items-center gap-2 text-sm">
                    <Checkbox checked={selection.variants.includes(variant.id)} onCheckedChange={checked => setGroup(menu, group.id, {
                      ...selection, variants: checked === true ? [...selection.variants, variant.id] : selection.variants.filter(id => id !== variant.id),
                    })} />{variant.label}
                  </label>)}
                </div>
              </div>
            })}
          </fieldset>
        </details>
      </StickerCard>
    })}
    <div className="sticky bottom-0 flex flex-wrap items-center justify-between gap-3 border-t-2 border-kid-line bg-kid-paper py-3">
      <span role="status">{validation || (active.length ? `共 ${total} 题` : '请选择讲次')}</span>
      <Button disabled={creating || !total || !!validation} onClick={() => void create()}>{creating ? '正在组卷…' : '生成并预览'}</Button>
      {error && <p role="alert" className="w-full text-sm text-red-800">{error}</p>}
    </div>
    <ExtraPracticeHistory userId={userId} />
  </main>
}
