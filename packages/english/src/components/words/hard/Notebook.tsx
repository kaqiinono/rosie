'use client'

import Link from 'next/link'
import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { getWordMasteryLevel } from '@rosie/core'
import { AppDialog, ChevronDown, Play, RotateCw, Search, StickerCard, Trash2 } from '@rosie/ui'
import { Badge, Button, IconButton, SegmentedControl, Spinner, Tabs, TextField } from '@rosie/ui/themes'
import { useWordsContext } from '../../../WordsContext'
import { useHardWordDefinition } from '../../../hooks/useHardWordDefinition'
import type { HardReviewItem, HardReviewProgress, SavedReviewItem, WrongReviewItem } from '../../../utils/hard-word-review'
import { createHardWordMatcher, hardWordKey, type HardWordSource } from '../../../utils/hard-words'
import { getWordFormCandidates } from '../../../utils/word-forms'
import HardWordDetails from '../HardWordDetails'
import SpeakButton from '../SpeakButton'

type Props = {
  saved: SavedReviewItem[]
  wrong: WrongReviewItem[]
  today: string
  progress: Map<string, HardReviewProgress>
  progressUnavailable: boolean
  onStart: (items: HardReviewItem[]) => void
  onRemove: (wordKey: string) => Promise<void>
}

const sourceNames = { film: '电影', story: '故事屋', reading: '课文' }
const pageSize = 12
const shortDate = new Intl.DateTimeFormat('zh-CN', { timeZone: 'Asia/Shanghai', month: 'numeric', day: 'numeric' })

function filmTime(positionMs: number) {
  const seconds = Math.floor(positionMs / 1000)
  const hours = Math.floor(seconds / 3600)
  const minutes = Math.floor(seconds / 60) % 60
  const remainder = String(seconds % 60).padStart(2, '0')
  return hours ? hours + ':' + String(minutes).padStart(2, '0') + ':' + remainder : minutes + ':' + remainder
}

function SourceLink({ source }: { source: HardWordSource }) {
  return <div className="flex min-w-0 items-center gap-2 text-sm">
    <Badge variant="soft" radius="full" color="gray" className="shrink-0">{sourceNames[source.kind]}</Badge>
    <Link href={source.href} prefetch={false} title={source.title}
      className="min-w-0 break-words text-[var(--gray-11)] underline underline-offset-2">
      {source.title}
    </Link>
    {source.positionMs !== undefined && <span className="shrink-0 text-xs tabular-nums text-[var(--gray-11)]">
      {filmTime(source.positionMs)}
    </span>}
  </div>
}

function Sentence({ item, text }: { item: HardReviewItem; text: string }) {
  const forms = item.kind === 'saved' ? [item.term] : getWordFormCandidates(item.entry).map(form => form.text)
  const matches = createHardWordMatcher(forms)(text)
  const parts = []
  let cursor = 0
  for (const match of matches) {
    parts.push(text.slice(cursor, match.index),
      <strong key={match.index} className="text-[var(--accent-11)]">{match.text}</strong>)
    cursor = match.index + match.text.length
  }
  return <p className="break-words whitespace-pre-line text-[15px] leading-relaxed text-[var(--gray-12)]">
    {parts}{text.slice(cursor)}
  </p>
}

function SavedSources({ item, saved }: { item: SavedReviewItem; saved: SavedReviewItem[] }) {
  const allSources = saved.find(word => word.id === item.id)?.sources ?? []
  const matched = new Set(item.sources.map(source => source.id))
  const sources = [...item.sources, ...allSources.filter(source => !matched.has(source.id))]
  return <ul aria-label="收藏来源" className="space-y-4">
    {sources.map(source => <li key={source.id} className="space-y-1.5">
      <SourceLink source={source} />
      <Sentence item={item} text={source.sentence} />
    </li>)}
  </ul>
}

function RemoveWrong({ item, onRemove }: { item: WrongReviewItem; onRemove: Props['onRemove'] }) {
  const [open, setOpen] = useState(false)
  const [state, setState] = useState<'idle' | 'pending' | 'error'>('idle')
  async function remove() {
    setState('pending')
    try {
      await onRemove(item.row.wordKey)
      setOpen(false)
    } catch {
      setState('error')
    }
  }
  return <AppDialog title="从错词本移除？" open={open} closeDisabled={state === 'pending'}
    onOpenChange={value => { setOpen(value); setState('idle') }}
    trigger={<IconButton type="button" size="3" variant="ghost" color="gray" aria-label={`移除错词 ${item.term}`}>
      <Trash2 size={17} aria-hidden />
    </IconButton>}>
    <p className="break-words">移除「{item.term}」后，已有的练习成绩和手动收藏会保留。</p>
    {state === 'error' && <p role="alert" className="mt-2 text-sm text-[var(--red-11)]">移除失败，请重试。</p>}
    <div className="mt-5 flex justify-end gap-3">
      <Button type="button" color="gray" variant="soft" disabled={state === 'pending'} onClick={() => setOpen(false)}>取消</Button>
      <Button type="button" color="red" loading={state === 'pending'} onClick={() => void remove()}>确认移除</Button>
    </div>
  </AppDialog>
}

function ReviewStatus({ record, today }: { record?: HardReviewProgress; today: string }) {
  if (!record) return <Badge radius="full" variant="soft" color="sky">未练习</Badge>
  if (record.due_on <= today) return <Badge radius="full" variant="soft" color="amber">待复习</Badge>
  if (!record.independent) return <Badge radius="full" variant="soft" color="orange">明天再练</Badge>
  return <Badge radius="full" variant="soft" color="green">
    {record.reviewed_on === today ? '今天已练' : `${shortDate.format(new Date(record.due_on))}复习`}
  </Badge>
}

function WordSummary({ item, onOpen }: { item: HardReviewItem; onOpen: () => void }) {
  const root = useRef<HTMLDivElement>(null)
  const [seen, setSeen] = useState(false)
  useEffect(() => {
    if (!root.current || typeof IntersectionObserver === 'undefined') return
    const observer = new IntersectionObserver(entries => {
      if (!entries.some(entry => entry.isIntersecting)) return
      setSeen(true)
      observer.disconnect()
    })
    observer.observe(root.current)
    return () => observer.disconnect()
  }, [])

  const entry = item.kind === 'wrong' ? item.entry : undefined
  const enabled = seen || typeof IntersectionObserver === 'undefined'
  const { definition, loading, error, retry } = useHardWordDefinition(item.term, enabled, entry)
  const { ipa, meaningCn: chinese, meaningEn: english, partOfSpeech } = definition ?? {}
  const incomplete = !chinese || !english || !ipa
  const pending = !enabled || loading || (!error && definition === undefined)

  return <div ref={root} className="space-y-1 [overflow-wrap:anywhere]">
    <div className="flex items-center justify-between gap-2">
      <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
        <Button type="button" size="3" variant="ghost" className="h-auto min-h-11 max-w-full"
          onClick={onOpen} aria-label={`查看 ${item.term} 的详情`}>
          <span lang="en" className="min-w-0 text-left text-2xl leading-tight font-bold whitespace-normal text-[var(--gray-12)]">
            {item.term}
          </span>
        </Button>
        {ipa && <p lang="en" className="min-w-0 text-[15px] leading-snug text-[var(--accent-11)]">
          {ipa.startsWith('/') || ipa.startsWith('[') ? ipa : `/${ipa}/`}
        </p>}
      </div>
      <SpeakButton prominent entry={entry} word={item.term} className="shrink-0" />
    </div>
    <div className="space-y-0.5" aria-busy={pending && incomplete}>
      {chinese && <p lang="zh-CN" className="text-base leading-snug font-bold text-[var(--gray-12)]">
        {partOfSpeech && !chinese.startsWith(partOfSpeech) && <span className="mr-2 text-sm font-normal text-[var(--gray-11)]">{partOfSpeech}</span>}
        {chinese}
        {definition?.generated && <Badge color="violet" radius="full" variant="soft" className="ml-2">AI 释义</Badge>}
      </p>}
      {english && <p lang="en" className="text-[15px] leading-snug text-[var(--gray-12)]">{english}</p>}
      {(incomplete || error) && <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-[var(--gray-11)]">
        {pending && incomplete ? <><Spinner size="1" />正在查词…</> : <>
          <span>{error || (chinese || english ? '部分信息暂缺' : '暂未找到释义')}</span>
          <Button type="button" variant="ghost" size="2" onClick={retry} aria-label={`重新查询 ${item.term}`}>
            <RotateCw size={14} aria-hidden />重试
          </Button>
        </>}
      </div>}
    </div>
  </div>
}

function NotebookCard({ item, saved, progress, progressUnavailable, today, onStart, onRemove }: Omit<Props, 'wrong'> & { item: HardReviewItem }) {
  const { masteryMap } = useWordsContext()
  const [expanded, setExpanded] = useState(false)
  const [details, setDetails] = useState(false)
  const sourceId = useId()
  const date = item.kind === 'wrong' ? Date.parse((item.row.resolved ? item.row.resolvedAt : item.row.addedAt) ?? '') : NaN
  const hasSentence = item.kind === 'saved' || Boolean(item.entry.example?.trim())

  return <StickerCard as="li" tone="accent" radius="md" size="sm" elevation="flat" className="flex min-w-0 flex-col gap-1.5">
    <WordSummary item={item} onOpen={() => setDetails(true)} />
    {item.kind === 'wrong' && <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[var(--gray-11)]">
      <Badge variant="soft" radius="full" color={item.row.resolved ? 'green' : 'amber'}>
        {item.row.resolved ? '已改正' : '未改正'}
      </Badge>
      <span>掌握 Lv.{getWordMasteryLevel(masteryMap[item.row.wordKey]?.correct ?? 0)}</span>
      {Number.isFinite(date) && <span>{shortDate.format(date)}{item.row.resolved ? '改正' : '收录'}</span>}
    </div>}
    <div className="mt-auto flex flex-wrap items-center gap-2">
      {item.kind === 'saved' && !progressUnavailable && <ReviewStatus record={progress.get(item.id)} today={today} />}
      {item.kind === 'wrong' && <RemoveWrong item={item} onRemove={onRemove} />}
      <div className="ml-auto flex flex-wrap justify-end gap-2">
        {hasSentence && <Button type="button" variant="soft" color="gray" className="min-h-11"
          aria-expanded={expanded} aria-controls={sourceId} onClick={() => setExpanded(value => !value)}>
          {expanded ? '收起原句' : '查看原句'}
          <ChevronDown size={16} aria-hidden className={expanded ? 'rotate-180' : undefined} />
        </Button>}
        <Button type="button" variant="soft" className="min-h-11" onClick={() => onStart([item])}>练这个词</Button>
      </div>
    </div>
    {hasSentence && <div id={sourceId} hidden={!expanded}>
      {expanded && <StickerCard variant="quote" radius="md" size="sm">
        {item.kind === 'saved' ? <SavedSources item={item} saved={saved} /> : <>
          <p className="mb-1.5 text-sm text-[var(--gray-11)]">{item.entry.unit} · {item.entry.lesson}</p>
          <Sentence item={item} text={item.entry.example ?? ''} />
        </>}
      </StickerCard>}
    </div>}
    {details && (item.kind === 'saved'
      ? <HardWordDetails term={item.term} onClose={() => setDetails(false)} actions={<SavedSources item={item} saved={saved} />} />
      : <HardWordDetails term={item.term} knownEntry={item.entry} showMastery mastery={masteryMap[item.row.wordKey]}
          onClose={() => setDetails(false)} />)}
  </StickerCard>
}

function NotebookList(props: Props & { kind: HardReviewItem['kind'] }) {
  const { kind, saved, wrong, onStart } = props
  const { selStage } = useWordsContext()
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState(kind === 'saved' ? 'all' : 'unresolved')
  const [limit, setLimit] = useState(pageSize)
  const isSaved = kind === 'saved'
  const items = useMemo((): HardReviewItem[] => {
    const search = hardWordKey(query)
    if (isSaved) {
      return saved.flatMap(item => {
        const termMatches = item.id.includes(search)
        const sources = item.sources.filter(source => (filter === 'all' || source.kind === filter)
          && (termMatches || hardWordKey(source.title).includes(search) || hardWordKey(source.sentence).includes(search)))
        return sources.length ? [{ ...item, sources }] : []
      })
    }
    return wrong.filter(({ term, row, entry }) =>
      (filter === 'all' || row.resolved === (filter === 'resolved')) &&
      [term, entry.chineseDef, entry.explanation, entry.unit, entry.lesson].some(value => value && hardWordKey(value).includes(search)))
  }, [isSaved, query, filter, saved, wrong])
  const group = items.slice(0, 5)
  const unresolved = wrong.filter(item => !item.row.resolved).length
  const filters = isSaved ? { all: '全部', ...sourceNames }
    : { unresolved: `未改正 ${unresolved}`, resolved: `已改正 ${wrong.length - unresolved}`, all: '全部' }
  const empty = isSaved ? !saved.length : !wrong.length

  return <div className="space-y-3 pt-3">
    {!isSaved && <p className="text-sm text-[var(--gray-11)]">
      当前教材 {selStage} · 首次独立答对，才会标为已改正
    </p>}
    {!empty && <div className="grid items-center gap-2 lg:grid-cols-[minmax(0,1fr)_auto] lg:gap-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <TextField.Root size="3" type="search" value={query} className="min-w-0 flex-1"
          placeholder={isSaved ? '搜单词、原句或来源' : '搜单词、释义或课次'} aria-label="搜索词本"
          onChange={event => { setQuery(event.target.value); setLimit(pageSize) }}>
          <TextField.Slot><Search size={17} aria-hidden /></TextField.Slot>
        </TextField.Root>
        <SegmentedControl.Root value={filter} aria-label={isSaved ? '收藏来源' : '改正状态'}
          onValueChange={value => { setFilter(value); setLimit(pageSize) }}>
          {Object.entries(filters).map(([key, label]) =>
            <SegmentedControl.Item value={key} key={key}>{label}</SegmentedControl.Item>)}
        </SegmentedControl.Root>
      </div>
      <div className="flex items-center justify-between gap-3">
        <p role="status" className="text-sm text-[var(--gray-11)]">共 {items.length} 个词</p>
        {group.length > 0 && <Button type="button" variant="soft" size="3" onClick={() => onStart(group)}>
          <Play size={16} aria-hidden />练一组 · {group.length} 词
        </Button>}
      </div>
    </div>}
    {items.length === 0 && <div className="space-y-4 py-8 text-center text-sm text-[var(--gray-11)]">
      {empty ? isSaved ? <p>在电影、故事屋或课文中收藏单词，就能在这里回看原句。</p> : <>
        <p>这本教材还没有错词。</p>
        <Button asChild variant="soft"><Link href="/english/words/practice">去练习</Link></Button>
      </> : <>
        <p>{!query && filter === 'unresolved' ? '这本教材的错词都改正了！' : '没有符合条件的词。'}</p>
        <Button type="button" variant="soft" color="gray" onClick={() => {
          setQuery(''); setFilter('all'); setLimit(pageSize)
        }}>查看全部</Button>
      </>}
    </div>}
    <ul className="grid grid-cols-1 gap-3 has-[[aria-expanded=true]]:items-start min-[660px]:grid-cols-2 min-[1080px]:grid-cols-3">
      {items.slice(0, limit).map(item => <NotebookCard key={item.id} item={item} {...props} />)}
    </ul>
    {items.length > limit && <div className="text-center">
      <Button type="button" variant="soft" color="gray" size="3" onClick={() => setLimit(limit + pageSize)}>加载更多</Button>
    </div>}
  </div>
}

export default function Notebook(props: Props) {
  return <section aria-label="我的词本" className="mt-4">
    <Tabs.Root defaultValue={props.saved.length || !props.wrong.length ? 'saved' : 'wrong'}>
      <Tabs.List aria-label="词本分类">
        <Tabs.Trigger value="saved">手动收藏 · {props.saved.length}</Tabs.Trigger>
        <Tabs.Trigger value="wrong">本册错词 · {props.wrong.length}</Tabs.Trigger>
      </Tabs.List>
      <Tabs.Content value="saved"><NotebookList kind="saved" {...props} /></Tabs.Content>
      <Tabs.Content value="wrong"><NotebookList kind="wrong" {...props} /></Tabs.Content>
    </Tabs.Root>
  </section>
}
