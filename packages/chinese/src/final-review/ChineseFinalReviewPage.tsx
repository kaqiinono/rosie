'use client'

import Link from 'next/link'
import { useMemo, useRef, useState } from 'react'
import { AppDialog, StickerCard } from '@rosie/ui'
import { Badge, Button, Checkbox, Select, TextField } from '@rosie/ui/themes'
import { ChinesePageHeader, ChinesePageShell } from '../components/ChinesePageLayout'
import { useChineseContext } from '../context/ChineseContext'
import { WritingOptionsButton } from '../writing-options'
import { buildReview } from './bank'
import { allUnits, topicKeys } from './guide'
import { ReviewDirectory, ReviewSources, UnitChecklist } from './ReviewDirectory'
import { ReviewPractice } from './ReviewPractice'
import { PictureWritingGroup } from './PictureWriting'
import { TopicSheet } from './TopicSheet'
import { WordAudit, covered } from './WordAudit'
import { topics, type ReviewItem, type ReviewTopic } from './types'
import { useReviewProgress, type Results } from './useReviewProgress'

const modes = {
  '全部内容': () => true,
  '基础必练': (item: ReviewItem) => item.priority !== 'extra',
  '先掌握': (item: ReviewItem) => item.priority === 'core',
  '样题复现词': (item: ReviewItem) => item.frequent,
  '只看课本词': (item: ReviewItem) => item.group === '课本词语表',
  '补字练习': (item: ReviewItem) => item.group === '补字练习' || item.group === '换个读音再写',
  '只写学过的字': (item: ReviewItem) => !!item.dailySyllables,
  '关联词': (item: ReviewItem) => item.group === '关联词',
  '口头闯关': (item: ReviewItem) => item.oral,
  '我的薄弱项': (item: ReviewItem, results: Results) => results[item.id] === 'weak',
  '还没练': (item: ReviewItem, results: Results) => !results[item.id],
  '选练': (item: ReviewItem) => item.priority === 'extra',
}
type Mode = keyof typeof modes
type View = 'overview' | 'all' | ReviewTopic
type ReviewBank = ReturnType<typeof buildReview>

function mixTopics(items: ReviewItem[], limit: number) {
  const sets = topicKeys.map(topic => items.filter(item => item.topic === topic)).filter(set => set.length)
  if (sets.length < 2) return items.slice(0, limit)
  const out: ReviewItem[] = []
  for (let i = 0; out.length < Math.min(items.length, limit); i++) {
    for (const set of sets) if (set[i] && out.length < limit) out.push(set[i])
  }
  return out
}

function Review({ bank, userId, pictureOnly }: { bank: ReviewBank; userId: string; pictureOnly: boolean }) {
  const { items, words, byId } = bank
  const progress = useReviewProgress(userId)
  const { results, ready, saving, error } = progress
  const [view, setView] = useState<View>('overview')
  const [units, setUnits] = useState(allUnits)
  const [mode, setMode] = useState<Mode>('全部内容')
  const [search, setSearch] = useState('')
  const [skip, setSkip] = useState(true)
  const [limit, setLimit] = useState(10)
  const [open, setOpen] = useState(false)
  const [replacement, setReplacement] = useState<string[] | null>(null)
  const [message, setMessage] = useState('')
  const [finished, setFinished] = useState<'regular' | 'daily' | null>(null)
  const returnFocus = useRef<HTMLElement | null>(null)
  const top = useRef<HTMLDivElement>(null)
  const dailyById = useMemo(() => new Map(words.optional.map(item => [item.id, item])), [words.optional])
  const queue = progress.queue.filter(id => byId.has(id) || dailyById.has(id))
  const active = byId.get(queue[0]) ?? dailyById.get(queue[0])
  const isSingle = view !== 'all' && view !== 'overview'
  const pictures = items.filter(item => item.story)
  const all = items.filter(item => item.priority !== 'extra')
  const practiced = all.filter(item => results[item.id])
  const weak = (pictureOnly ? pictures : items).filter(item => results[item.id] === 'weak')
  const query = search.trim().toLowerCase()
  const daily = mode === '只写学过的字'
  const found = (daily ? words.optional : items).filter(item => units.includes(item.unit) && modes[mode](item, results) &&
    (!query || [item.title, item.study, item.group, item.tip, item.prompt, item.passage, item.source, item.answer, item.story?.advanced.join('')]
      .some(field => field?.toLowerCase().includes(query))))
  const selected = isSingle ? found.filter(item => item.topic === view) : found
  const dailyWeak = daily ? selected.filter(item => results[item.id] === 'weak') : []
  const disabled = !ready || saving

  function chooseView(next: View) {
    setView(next)
    setMessage('')
    top.current?.scrollIntoView({ block: 'start' })
  }

  function changeMode(next: Mode) {
    setMode(next)
    setMessage('')
    if (next === '关联词') setView('sentence')
    else if (next === '样题复现词' || next === '只看课本词' || next === '补字练习' || next === '只写学过的字') setView('words')
    else if (next !== '全部内容') setView('all')
  }

  async function start(ids: string[]) {
    if (!await progress.save(ids)) return
    setReplacement(null)
    setFinished(null)
    setOpen(true)
  }

  function practice(list: ReviewItem[], exact = false, count = limit) {
    returnFocus.current = document.activeElement as HTMLElement
    const remaining = skip && !exact && mode !== '我的薄弱项'
      ? list.filter(item => !results[item.id]) : list
    if (!remaining.length) {
      setMessage('这组已经全部练过。取消“跳过已练”可以再来一轮。')
      return
    }
    const ids = mixTopics(remaining, count).map(item => item.id)
    if (queue.length && ids.join('|') !== queue.join('|')) setReplacement(ids)
    else if (queue.length) setOpen(true)
    else void start(ids)
  }

  const retry = <div role="alert" className="flex flex-wrap items-center gap-2 text-red-800">
    {error}
    <Button variant="soft" color="red" disabled={saving} onClick={() => {
      setOpen(false); setReplacement(null); progress.retry()
    }}>重新加载</Button>
  </div>
  const actions = { results, disabled, practice }
  const frequent = words.items.filter(item => item.frequent)
  const checked = words.coverage.filter(c => covered(c, results)).length
  const bookWords = words.items.filter(i => i.group === '课本词语表')
  return <>
    {pictureOnly ? <div className="space-y-4">
      <ChinesePageHeader title="看图写话 · 四幅图" eyebrow="二年级上册 · 口语与写话"
        description="先看图，再写一段话。写好后可以对照初阶和高阶两篇范文。"
        action={<Button asChild variant="soft" color="teal"><Link href="/chinese/g2a/final-review">全部专项</Link></Button>} />
      <div className="flex flex-wrap items-center gap-3">
        <Badge color="teal" size="2">已练 {ready ? pictures.filter(i => results[i.id]).length : '…'} / {pictures.length}</Badge>
        {active?.story && <Button disabled={disabled} color="teal" onClick={e => {
          returnFocus.current = e.currentTarget; setOpen(true)
        }}>继续练 · 还剩 {queue.length} 题</Button>}
        <Button color="orange" disabled={disabled || !pictures.length}
          onClick={() => practice(pictures, false, pictures.length)}>按顺序练</Button>
        <label className="flex items-center gap-2 text-sm">
          <Checkbox checked={skip} onCheckedChange={value => setSkip(value === true)} />跳过已练
        </label>
        {!!weak.length && <Button disabled={disabled} variant="soft" color="orange"
          onClick={() => practice(weak, true, weak.length)}>再练薄弱题 · {weak.length}</Button>}
      </div>
      {error && !open && !replacement && retry}
      <PictureWritingGroup items={pictures} {...actions} />
    </div> : <>
    <ChinesePageHeader title="期末总复习" eyebrow="统编语文 · 二年级上册"
      description="先读清单，再遮住答案说一遍。点专项名称看全部例子，点「练」只做这一题。"
      action={<div className="flex flex-wrap gap-2 print:hidden">
        <WritingOptionsButton />
        <ReviewSources />
        <Button color="gray" variant="soft" onClick={() => window.print()}>打印当前清单</Button>
      </div>} />
    <div className="space-y-4">
      <StickerCard tone="mint" elevation="sm" className="space-y-3">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
          <strong>全册基础已练 {ready ? practiced.length : '…'} / {all.length}</strong>
          <span>词语表 {ready ? bookWords.filter(i => results[i.id]).length : '…'} / {bookWords.length} 词</span>
          <span>看拼音练到 {ready ? checked : '…'} / {words.coverage.length} 字</span>
          <Button size="2" color="orange" variant="soft" className="print:hidden!" onClick={() => {
            setUnits(allUnits); setSearch(''); changeMode('我的薄弱项')
          }}>我的薄弱项 {weak.length}</Button>
        </div>
        <p className="text-sm leading-6 text-text-secondary">基础进度不含选练。选择题答对 {practiced.filter(i => results[i.id] === 'correct').length} 项，自己核对会了 {practiced.filter(i => results[i.id] === 'self').length} 项，还要练 {practiced.filter(i => results[i.id] === 'weak').length} 项。已练只表示做过。</p>
        <div className="flex flex-wrap items-center gap-2 print:hidden">
          {!!active && <Button disabled={disabled} color="teal" size="3" onClick={e => {
            returnFocus.current = e.currentTarget; setOpen(true)
          }}>继续练 · 还剩 {queue.length} 题</Button>}
          <Button asChild color="orange" variant="soft">
            <Link href="/chinese/g2a/final-review?topic=picture-writing">看图写话</Link>
          </Button>
          <WordAudit rows={words.rows} coverage={words.coverage} results={results} />
          <UnitChecklist units={units} />
          <Button asChild color="teal" variant="soft"><Link href="/setting/plans/chinese">安排字词诗文专项计划</Link></Button>
        </div>
        {error && !open && !replacement && retry}
      </StickerCard>
      <div id="review-menu" ref={top} className="scroll-mt-20 space-y-3 print:hidden">
        <nav className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-6" aria-label="十二个专项">
          {topicKeys.map(topic => <Button key={topic} size="2" variant={view === topic ? 'solid' : 'soft'}
            color="teal" className="min-h-11 px-1!" aria-pressed={view === topic} onClick={() => {
              if (!found.some(item => item.topic === topic)) { setMode('全部内容'); setSearch('') }
              chooseView(topic)
            }}>{topics[topic][0]}</Button>)}
        </nav>
        <div className="flex flex-wrap items-center gap-2">
          <Button color="gray" variant={view === 'overview' ? 'solid' : 'soft'} onClick={() => {
            setMode('全部内容'); setUnits(allUnits); setSearch(''); chooseView('overview')
          }}>考点总览</Button>
          <Button color="gray" variant={view === 'all' ? 'solid' : 'soft'} onClick={() => chooseView('all')}>展开所有专项</Button>
          {(['先掌握', '关联词', '样题复现词', '只写学过的字'] as const).map(key =>
            <Button key={key} color="orange" variant={mode === key ? 'solid' : 'soft'}
              onClick={() => changeMode(key)}>{key}</Button>)}
          <Select.Root value={mode} onValueChange={value => changeMode(value as Mode)}>
            <Select.Trigger aria-label="筛选考点" />
            <Select.Content>{(Object.keys(modes) as Mode[]).map(key =>
              <Select.Item key={key} value={key}>{key}</Select.Item>)}</Select.Content>
          </Select.Root>
          <TextField.Root className="min-w-44 flex-1" aria-label={daily ? '搜索每日练选练词' : '搜索全部专项'}
            placeholder={daily ? '搜选练词，如 海湾、乌龟' : '搜全册，如 盛、留言条、只要'} value={search}
            onChange={e => { setSearch(e.target.value); if (!daily) { setView('all'); setMode('全部内容') } }} />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant={units.length === 8 ? 'solid' : 'soft'} color="gray" onClick={() => setUnits(allUnits)}>全册</Button>
          {allUnits.map(n => <Button key={n} color="orange" variant={units.includes(n) && units.length < 8 ? 'solid' : 'soft'}
            aria-pressed={units.includes(n)} onClick={() => setUnits(prev =>
              prev.length === 8 ? [n] : !prev.includes(n) ? [...prev, n].sort() : prev.length === 1 ? allUnits : prev.filter(v => v !== n)
            )}>{n} 单元</Button>)}
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Button color="orange" size="3" disabled={disabled || !selected.length} onClick={() => practice(selected)}>
            {daily ? '开始选练' : isSingle ? '练当前专项' : '综合练习'}
          </Button>
          <Select.Root value={String(limit)} onValueChange={v => setLimit(Number(v))}>
            <Select.Trigger aria-label="每组最多题数" />
            <Select.Content>{[5, 10, 20, 50].map(n => <Select.Item key={n} value={String(n)}>每组最多 {n} 题</Select.Item>)}</Select.Content>
          </Select.Root>
          {mode !== '我的薄弱项' && <label className="flex items-center gap-2 text-sm">
            <Checkbox checked={skip} onCheckedChange={v => setSkip(v === true)} />跳过已练
          </label>}
          <span className="text-sm text-text-secondary">所选 {selected.length} 项</span>
        </div>
      </div>
      {!selected.length && <StickerCard tone="paper">当前范围没有匹配项。可以换一个单元，或回到考点总览。</StickerCard>}
      {!!selected.length && view === 'overview' && <ReviewDirectory items={found} results={results} onSelect={chooseView} />}
      {view !== 'overview' && topicKeys.map(topic => {
        const list = selected.filter(item => item.topic === topic)
        if (!list.length) return null
        return <div key={topic} className="space-y-3">
          {daily && <StickerCard tone="mint" elevation="flat" className="space-y-2 leading-7">
            <div className="flex flex-wrap items-center gap-2">
              <Badge color="violet">每日练选练</Badge>
              <strong>只写学过的字 · 补写 {list.filter(i => i.ink).length} 词，认读 {list.filter(i => !i.ink).length} 词</strong>
              {!!dailyWeak.length && <Button className="print:hidden!" disabled={disabled} color="orange" variant="soft"
                onClick={() => practice(dailyWeak, true)}>再练 {dailyWeak.length} 词</Button>}
            </div>
            <p>按一上到二上的写字表，只核对已学写的字。整词都没学写就读一读。选练单独记进度，不计入全册基础和写字表覆盖。</p>
          </StickerCard>}
          {topic === 'words' && !daily && <StickerCard tone="mint" elevation="flat" className="space-y-2 leading-7">
            <div className="flex flex-wrap items-center gap-2">
              <Badge color="orange">全册 · 样题复现</Badge>
              <strong>{frequent.map(item => item.title).join('、')}</strong>
              <Button color="teal" variant="soft" className="print:hidden!" disabled={disabled || !frequent.length}
                onClick={() => practice(frequent, true, Math.min(50, frequent.length))}>练这 {frequent.length} 个词</Button>
            </div>
            <p>课本词语表按单元列全。补字只写括号里的目标字。每日练中含未学写字的词可在“只写学过的字”里单独选练。</p>
          </StickerCard>}
          <TopicSheet topic={topic} items={list} units={units} {...actions} />
        </div>
      })}
    </div>
    </>}
    <AppDialog title={finished ? '这组练完了' : active?.story ? '看图写话' : active?.dailySyllables ? '只写学过的字' : '期末专项自测'} presentation="bottom-drawer"
      open={open} returnFocusRef={returnFocus} closeDisabled={saving} onOpenChange={setOpen}
      footer={<div className="flex flex-wrap items-center justify-between gap-2">
        {error ? retry : <span className="text-sm text-text-secondary">{saving ? '正在保存…' : '只记录期末自测进度'}</span>}
        <Button disabled={saving} color="gray" variant="soft" onClick={() => setOpen(false)}>{finished ? '回到清单' : '稍后续练'}</Button>
      </div>}>
      {active ? <ReviewPractice key={active.id} item={active} saving={saving} remaining={queue.length}
        onMark={async result => {
          if (await progress.save(queue.slice(1), { [active.id]: result }) && queue.length === 1) {
            setFinished(active.dailySyllables ? 'daily' : 'regular')
          }
        }} /> : <div className="space-y-4 py-5 text-center">
          {pictureOnly ? <p>进度已保存。看图写话还有 {weak.length} 题需要再练。</p> : finished === 'daily' ? <p>选练进度已保存。认读和挑战都不计入基础成绩。</p> : <>
            <p>自测进度已保存。全册还有 {weak.length} 项需要再练。</p>
            {!!weak.length && <Button onClick={() => { setOpen(false); setUnits(allUnits); setSearch(''); changeMode('我的薄弱项') }}>看我的薄弱项</Button>}
          </>}
        </div>}
    </AppDialog>
    <AppDialog title="还有一组没练完" presentation="bottom-drawer" compactBottomDrawer
      open={!!replacement} returnFocusRef={returnFocus} closeDisabled={saving} onOpenChange={v => { if (!v) setReplacement(null) }}>
      <p>继续原来剩下的 {queue.length} 题，或换成新的一组。做过的题会保留记录。</p>
      <div className="my-4 flex gap-3">
        <Button disabled={saving} onClick={() => { setReplacement(null); setOpen(true) }}>继续原来的</Button>
        <Button disabled={saving} color="orange" variant="soft" onClick={() => replacement && void start(replacement)}>换成新的一组</Button>
      </div>
      {error && retry}
    </AppDialog>
    <AppDialog title="这组已练过" presentation="bottom-drawer" compactBottomDrawer open={!!message}
      onOpenChange={value => { if (!value) setMessage('') }} returnFocusRef={returnFocus}>
      <p>{message}</p>
      <Button className="mt-3!" onClick={() => { setSkip(false); setMessage('') }}>取消跳过已练</Button>
    </AppDialog>
  </>
}

export function ChineseFinalReviewPage({ dailyWords, pictureOnly = false }: { dailyWords: string[][]; pictureOnly?: boolean }) {
  const { user, bookSlug, lessonGroups, chars, reviewHolds, isCharDataReady, charDataError } = useChineseContext()
  const bank = useMemo(() => isCharDataReady && bookSlug === 'g2a'
    ? buildReview(lessonGroups, chars, reviewHolds, dailyWords) : null,
  [lessonGroups, chars, reviewHolds, dailyWords, isCharDataReady, bookSlug])
  return <ChinesePageShell width="wide">
    {user && bank ? <Review key={user.id} bank={bank} userId={user.id} pictureOnly={pictureOnly} /> :
      <p role="status">{charDataError ?? '正在整理二上复习清单…'}</p>}
  </ChinesePageShell>
}
