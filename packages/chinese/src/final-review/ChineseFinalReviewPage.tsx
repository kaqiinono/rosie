'use client'

import Link from 'next/link'
import { useMemo, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { AppDialog, StickerCard } from '@rosie/ui'
import { Badge, Button, Checkbox, TextField } from '@rosie/ui/themes'
import { ChinesePageHeader, ChinesePageShell } from '../components/ChinesePageLayout'
import { useChineseContext } from '../context/ChineseContext'
import { buildReview } from './bank'
import { PictureWritingGroup } from './PictureWriting'
import { Handbook } from './Handbook'
import { WordHandbook, ScopeLookup } from './WordHandbook'
import { PrintSheets, type SheetKind } from './PrintSheets'
import { defaultSettings, SettingsMenu, TrainingMenu } from './TrainingMenu'
import { findItems, isScopeQuery, resultOf, sectionKeys, sectionOf, sections, type SectionKey } from './sections'
import { useReviewProgress } from './useReviewProgress'
import { useTrainingRound } from './useTrainingRound'
import { useFormalHistory } from './useFormalHistory'
import { guide, allUnits } from './guide'

const printKinds: SheetKind[] = ['全册知识总结','当前专项','拼音写词空白卷','生字组词表','多音字表','错题复习单']
const custom = '/chinese/g2a/special?mode=custom'

function Review({ bank, userId, initialStudy, pictureOnly }: {
  bank: ReturnType<typeof buildReview>; userId: string; initialStudy: boolean; pictureOnly: boolean
}) {
  const { items, words } = bank
  const [skip, setSkip] = useState(true)
  const printRoot = useRef<HTMLDivElement>(null)
  const [study, setStudy] = useState(initialStudy)
  const [section, setSection] = useState<SectionKey>()
  const [query, setQuery] = useState('')
  const [masked, setMasked] = useState(false)
  const [settings, setSettings] = useState(defaultSettings)
  const [print, setPrint] = useState<SheetKind>()
  const [printOpen, setPrintOpen] = useState(false)
  const top = useRef<HTMLDivElement>(null)
  const { units, limit } = settings
  const progress = useReviewProgress(userId)
  const { results } = progress
  const formal = useFormalHistory(userId)
  const all = useMemo(() => [...items, ...words.optional], [items, words])
  const exercises = useMemo(() => [...all, ...formal.mistakes, ...formal.missed], [all, formal.mistakes, formal.missed])
  const round = useTrainingRound(exercises, progress, limit, !!formal.loading || !!formal.error)
  const term = query.trim()
  const visible = useMemo(() => findItems(all, term, units), [all, term, units])
  const matches = section ? visible.filter(item => sectionOf(item.topic) === section) : visible
  const exactWord = term && !section && visible.find(item => item.topic === 'words' && item.title === term)
  const weak = exercises.filter(item => {
    const status = resultOf(item.id, results)
    return status === 'weak' || (!status && item.id.startsWith('retry-') && !item.id.startsWith('retry-missed-'))
  })
  const missed = formal.missed.filter(item => !resultOf(item.id, results))
  const graded = items.filter(item => resultOf(item.id, results) === 'correct').length
  const self = items.filter(item => resultOf(item.id, results) === 'self').length
  const optionalDone = words.optional.filter(item => resultOf(item.id, results)).length
  const coverage = words.coverage.filter(c => units.includes(c.unit) &&
    (!term || [c.char, c.pinyin, c.example, c.lesson, ...c.words].some(word => word.includes(term))))
  const printable = print === '当前专项' ? matches : all
  const practice = round.practice

  function choose(next?: SectionKey) {
    setSection(next)
    setMasked(false)
    top.current?.scrollIntoView?.({ block: 'start' })
  }

  async function printSheet(kind: SheetKind) {
    // 在打印前才排版全册，日常练习不挂载整本手册。
    flushSync(() => { setPrintOpen(false); setPrint(kind) })
    const images = [...(printRoot.current?.querySelectorAll('img') ?? [])]
    if (images.length) await Promise.allSettled(images.map(image => image.decode?.()))
    if (!printRoot.current) return
    window.addEventListener('afterprint', () => setPrint(undefined), { once: true })
    window.print()
  }

  function trainingPool(list: typeof items) {
    if (term) return list
    const core = list.filter(item => item.priority !== 'extra')
    return core.length ? core : list
  }

  if (pictureOnly) {
    const pictures = items.filter(item => item.story)
    const unpracticed = pictures.filter(item => !resultOf(item.id, results))
    const pending = skip ? unpracticed : pictures
    const retry = pictures.filter(item => resultOf(item.id, results) === 'weak')
    return <div className="space-y-4">
      <ChinesePageHeader title="看图写话 · 四幅图" eyebrow="二年级上册 · 口语与写话"
        description="先看图，再写一段话。写好后可以对照初阶和高阶两篇范文。"
        action={<Button asChild variant="soft" color="teal"><Link href="/chinese/g2a/special">全部专项</Link></Button>} />
      <div className="flex flex-wrap items-center gap-3">
        <Badge color="teal" size="2">已练 {progress.ready ? pictures.length - unpracticed.length : '…'} / {pictures.length}</Badge>
        {round.activeStory && !!round.remaining && <Button disabled={round.disabled} color="teal" onClick={round.resume}>
          继续练 · 还剩 {round.remaining} 题
        </Button>}
        <Button color="orange" disabled={round.disabled || !pending.length}
          onClick={() => round.practiceInOrder(pending)}>按顺序练</Button>
        <label className="flex items-center gap-2 text-sm">
          <Checkbox checked={skip} onCheckedChange={value => setSkip(value === true)} />跳过已练
        </label>
        {!!retry.length && <Button disabled={round.disabled} variant="soft" color="orange"
          onClick={() => round.practiceInOrder(retry)}>再练薄弱题 · {retry.length}</Button>}
        {!pending.length && !!pictures.length && <p className="text-sm">这一组练完了，取消“跳过已练”就能再练一遍。</p>}
      </div>
      {round.alert}
      <PictureWritingGroup items={pictures} results={results} disabled={round.disabled} practice={round.practiceInOrder} />
      {round.dialogs}
    </div>
  }

  const directory = !section && !term
  const printMenu = <AppDialog title="打印复习资料" presentation="bottom-drawer" compactBottomDrawer
    trigger={<Button variant="soft" color="gray">打印</Button>} open={printOpen} onOpenChange={setPrintOpen}>
    <div className="mx-auto grid max-w-lg grid-cols-2 gap-3 pb-4">
      {printKinds.map(kind => <Button key={kind} size="3" variant="soft" color="teal"
        disabled={kind === '当前专项' ? !section || !matches.length : kind === '错题复习单' && !weak.length}
        onClick={() => printSheet(kind)}>{kind}</Button>)}
    </div>
  </AppDialog>

  return <>
    <div className={print ? 'print:hidden' : 'scroll-mt-20'} ref={top}>
      <ChinesePageHeader title="专项练习" eyebrow="语文 · 二年级上册"
        action={<div className="flex gap-2 print:hidden">{printMenu}
          <SettingsMenu settings={settings} update={setSettings} words={words} results={results} />
        </div>} />
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-2 print:hidden" role="group" aria-label="复习方式">
          {[true, false].map(mode => <Button key={String(mode)} size="3" color="teal" variant={study === mode ? 'solid' : 'soft'}
            aria-pressed={study === mode} onClick={() => setStudy(mode)}>{mode ? '全册知识总结' : '专项训练'}</Button>)}
        </div>
        <div className="flex flex-wrap items-center gap-2 print:hidden">
          <TextField.Root className="min-w-44 flex-1" size="3" value={query} aria-label="搜知识点或查字词的书写要求"
            placeholder="查字词、拼音或题型，如 海湾、关联词" onChange={event => {
              setQuery(event.target.value); setSection(undefined); setMasked(false)
            }} />
          {term && <Button color="gray" variant="soft" onClick={() => setQuery('')}>清空</Button>}
          {units.length < 8 && <Button color="orange" variant="soft" onClick={() => setSettings({ units: allUnits, limit })}>
            第 {units.join('、')} 单元 · 恢复全册
          </Button>}
        </div>
        {round.alert}
        {formal.error && <div role="alert" className="flex flex-wrap items-center gap-2 text-red-800">
          {formal.error}<Button variant="soft" color="red" onClick={formal.retry}>重新读取手写记录</Button>
        </div>}
        {isScopeQuery(term, all) &&
          <StickerCard variant="soft" tone="mint" className="space-y-2">
            <ScopeLookup word={term} />
            {exactWord && <Button color="teal" disabled={round.disabled} onClick={() => practice([exactWord])}>
              {exactWord.ink ? '练这个词' : '读这个词'}
            </Button>}
          </StickerCard>}
        {(directory || section === 'expression') && matches.some(item => item.story) &&
          <Button asChild color="teal" variant="soft" className="print:hidden!">
            <Link href="/chinese/g2a/special?topic=picture-writing">看图写话 · 四幅图</Link>
          </Button>}
        {directory && !study && <div className="space-y-2">
          <div className="flex flex-wrap gap-2">
            {!!round.remaining && <Button color="orange" onClick={round.resume}>继续上次 · {round.remaining} 题</Button>}
            {formal.resumeId && <Button asChild color="teal" variant="soft"><Link href={'/chinese/g2a/special?resume=' + formal.resumeId}>继续手写</Link></Button>}
            <Button color="orange" variant={round.remaining ? 'soft' : 'solid'} disabled={round.disabled || !visible.length}
              onClick={() => practice(trainingPool(visible), true)}>综合练习</Button>
            <Button variant="soft" color="orange" disabled={round.disabled || !weak.length}
              onClick={() => practice(weak)}>错题重练 {weak.length}</Button>
            {!!missed.length && <Button variant="soft" color="teal" disabled={round.disabled}
              onClick={() => practice(missed)}>补写漏练字 · {missed.length} 题</Button>}
          </div>
          {!!missed.length && <p className="text-sm text-text-secondary">旧题里有些字当时已给出，期末需要会写。只补还没独立写过的字，原成绩不变。</p>}
          <p className="text-sm leading-6 text-text-secondary">
            {formal.loading ? '读取手写记录…' : !formal.error && <>正式专项已交 {formal.completed} 题{formal.pendingCount > 0 && <> · 待批 {formal.pendingCount} 题</>}</>}　客观题答对 {graded}　自评会了 {self}
            {!!optionalDone && <>　选练 {optionalDone} 词</>}
          </p>
        </div>}
        {section && <div className="flex flex-wrap items-center gap-2">
          <Button color="gray" variant="soft" className="print:hidden!" onClick={() => choose()}>‹ {term ? '搜索结果' : '目录'}</Button>
          <h2 className="flex-1 text-lg font-black">{sections[section][0]}</h2>
          {study && <Button variant="soft" color="teal" className="print:hidden!" aria-pressed={masked}
            onClick={() => setMasked(v => !v)}>{masked ? '显示答案' : '遮住答案'}</Button>}
          <Button color="orange" className="print:hidden!" disabled={round.disabled || !matches.length}
            onClick={() => practice(trainingPool(matches))}>练本类</Button>
        </div>}
        {!matches.length && <p className="text-center text-text-secondary">当前范围没有相应练习，可以换个词或恢复全册。</p>}
        {!section && !!matches.length && <StickerCard size="sm" elevation="flat">
          <ol className="divide-y divide-kid-line">{sectionKeys.map((key, i) => {
            const list = visible.filter(item => sectionOf(item.topic) === key)
            if (!list.length) return null
            const [label, description] = sections[key]
            return <li key={key} className="flex items-center gap-2 py-1">
              <Button variant="ghost" color="gray" highContrast m="0" className="h-auto! min-w-0 flex-1 justify-start! px-1! py-3! text-left whitespace-normal!"
                onClick={() => choose(key)}>
                <span className="w-6 shrink-0 text-base font-black text-teal-800">{String(i + 1).padStart(2, '0')}</span>
                <span className="min-w-0 flex-1">
                  <span className="block text-base font-black">{label}</span>
                  <span className="mt-1 block text-sm leading-5 text-text-secondary">
                    {term ? list.length + ' 项 · ' + [...new Set(list.map(item => item.title))].slice(0, 3).join('、') : description}
                  </span>
                </span>
                {study && <span aria-hidden="true">›</span>}
              </Button>
              {!study && <Button variant="soft" color="teal" disabled={round.disabled} aria-label={'开始练习' + label}
                onClick={() => practice(trainingPool(list))}>开始</Button>}
            </li>
          })}</ol>
        </StickerCard>}
        {section && !!matches.length && (study ? <>
          <div className="space-y-1 text-sm leading-6 text-text-secondary">
            {[...new Set(matches.map(item => item.topic))].map(topic => <p key={topic}>{guide[topic].learn}</p>)}
          </div>
          {section === 'words' ? <WordHandbook items={matches} coverage={coverage} masked={masked} practice={practice} /> :
            <Handbook section={section} items={matches} masked={masked} practice={practice} />}
        </> : <TrainingMenu section={section} list={matches} units={units} results={results} practice={practice} disabled={round.disabled} searching={!!term} />)}
        {directory && !study && <div className="flex flex-wrap items-center gap-2 print:hidden">
          <Button asChild color="gray" variant="soft"><Link href={custom}>手写记录与家长批改</Link></Button>
          {!!formal.pendingCount && <Badge color="orange">{formal.pendingCount} 题待批</Badge>}
        </div>}
      </div>
    </div>
    {print && <div ref={printRoot} className="hidden print:block">
      <PrintSheets kind={print} items={printable} weak={weak} coverage={print === '当前专项' ? coverage : words.coverage} />
    </div>}
    {round.dialogs}
  </>
}

export function ChineseFinalReviewPage({ dailyWords, initialStudy = false, pictureOnly = false }: {
  dailyWords: string[][]; initialStudy?: boolean; pictureOnly?: boolean
}) {
  const { user, bookSlug, lessonGroups, chars, reviewHolds, isCharDataReady, charDataError } = useChineseContext()
  const bank = useMemo(() => isCharDataReady && bookSlug === 'g2a'
    ? buildReview(lessonGroups, chars, reviewHolds, dailyWords) : null,
  [lessonGroups, chars, reviewHolds, dailyWords, isCharDataReady, bookSlug])
  return <ChinesePageShell width="wide">
    {user && bank ? <Review key={[user.id, initialStudy, pictureOnly].join('-')} bank={bank} userId={user.id}
      initialStudy={initialStudy} pictureOnly={pictureOnly} /> :
      <p role="status">{charDataError ?? '正在整理二上专项…'}</p>}
  </ChinesePageShell>
}
