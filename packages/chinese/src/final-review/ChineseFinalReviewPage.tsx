'use client'

import Link from 'next/link'
import { useMemo, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { AppDialog, StickerCard } from '@rosie/ui'
import { Button, Checkbox, TextField } from '@rosie/ui/themes'
import { ChinesePageHeader, ChinesePageShell } from '../components/ChinesePageLayout'
import { useChineseContext } from '../context/ChineseContext'
import { buildReview } from './bank'
import { PictureWorks } from './PictureWorks'
import { PictureWritingGroup } from './PictureWriting'
import { Handbook } from './Handbook'
import { WordHandbook, ScopeLookup } from './WordHandbook'
import { PrintSheets, type SheetKind } from './PrintSheets'
import { defaultSettings, SettingsMenu, TrainingMenu } from './TrainingMenu'
import { ReviewDirectory } from './ReviewDirectory'
import { findItems, isPictureWriting, isScopeQuery, needsRetry, resultOf, sectionOf, sections, type SectionKey } from './sections'
import { useReviewProgress } from './useReviewProgress'
import { useTrainingRound } from './useTrainingRound'
import { useFormalHistory } from './useFormalHistory'
import { guide, allUnits } from './guide'

const printKinds: SheetKind[] = ['全册知识总结','当前专项','拼音写词空白卷','生字组词表','多音字表','错题复习单']
const backToSpecial = <Button asChild variant="soft" color="orange"><Link href="/chinese/g2a/special">返回专项</Link></Button>

type ReviewProps = { bank: ReturnType<typeof buildReview>; userId: string }

function PictureReview({ bank, userId }: ReviewProps) {
  const [skip, setSkip] = useState(true)
  const pictures = useMemo(() => bank.items.filter(isPictureWriting), [bank])
  const progress = useReviewProgress(userId, true)
  const round = useTrainingRound(pictures, progress, false)
  const unpracticed = pictures.filter(item => !resultOf(item.id, progress.results))
  const pending = skip ? unpracticed : pictures
  const retry = pictures.filter(item => needsRetry(item, progress.results))
  return <>
    <ChinesePageHeader title="看图写话" eyebrow="语文 · 二年级上册" action={backToSpecial} />
    <div className="space-y-4">
      <StickerCard as="section" tone="peach" className="flex flex-wrap items-center gap-3">
        <div className="min-w-36 flex-1">
          <h2 className="text-lg font-black">已练 {progress.ready ? pictures.length - unpracticed.length : '…'} / {pictures.length}</h2>
          <p className="text-sm leading-6 text-text-secondary">
            {!pictures.length ? '暂时没有可练的题目。' : round.remaining ? `本次已完成 ${round.completed} / ${round.total} 题` :
              !pending.length ? '取消“跳过已练”就能再练一遍。' : '按原卷顺序练习，也可以自己选题。'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <PictureWorks owner={userId} />
          {!round.remaining && <label className="flex min-h-11 items-center gap-2 text-sm">
            <Checkbox checked={skip} onCheckedChange={value => setSkip(value === true)} />跳过已练
          </label>}
          {!!retry.length && <Button disabled={round.disabled} variant="soft" color="orange"
            onClick={() => round.practiceInOrder(retry)}>错题重练 {retry.length}</Button>}
          {round.remaining ? <Button disabled={round.disabled} color="orange" size="3" onClick={round.resume}>继续练习</Button> :
            <Button color="orange" size="3" disabled={round.disabled || !pending.length}
              onClick={() => round.practiceInOrder(pending)}>按顺序练</Button>}
        </div>
      </StickerCard>
      {round.alert}
      <PictureWritingGroup items={pictures} results={progress.results} disabled={round.disabled} practice={round.practiceInOrder} />
      {round.dialogs}
    </div>
  </>
}

function Review({ bank, userId, study }: ReviewProps & { study: boolean }) {
  const { items, words } = bank
  const printRoot = useRef<HTMLDivElement>(null)
  const [section, setSection] = useState<SectionKey>()
  const [query, setQuery] = useState('')
  const [masked, setMasked] = useState(false)
  const [settings, setSettings] = useState(defaultSettings)
  const [print, setPrint] = useState<SheetKind>()
  const [printOpen, setPrintOpen] = useState(false)
  const top = useRef<HTMLDivElement>(null)
  const { units } = settings
  const formal = useFormalHistory(userId)
  const progress = useReviewProgress(userId, false, formal.sharedIds)
  const { results } = progress
  const all = useMemo(() => [...items, ...words.optional], [items, words])
  const regular = useMemo(() => all.filter(item => !isPictureWriting(item)), [all])
  const exercises = useMemo(() => [...regular, ...formal.mistakes, ...formal.missed],
    [regular, formal.mistakes, formal.missed])
  const round = useTrainingRound(exercises, progress, !!formal.loading || !!formal.error)
  const term = query.trim()
  // 总结保留范文与打印，选题时只在看图写话专项中安排图题。
  const visible = useMemo(() => findItems(study ? all : regular, term, units), [study, all, regular, term, units])
  const matches = section ? visible.filter(item => sectionOf(item.topic) === section) : visible
  const practiceItems = study ? matches.filter(item => !isPictureWriting(item)) : matches
  const exactWord = term && !section && visible.find(item => item.topic === 'words' && item.title === term)
  const weak = exercises.filter(item => units.includes(item.unit) && needsRetry(item, results))
  const missed = formal.missed.filter(item => units.includes(item.unit) && !resultOf(item.id, results))
  const practiced = visible.filter(item => resultOf(item.id, results)).length
  const printWeak = [...weak, ...items.filter(item =>
    isPictureWriting(item) && units.includes(item.unit) && needsRetry(item, results))]
  const coverage = words.coverage.filter(c => units.includes(c.unit) &&
    (!term || [c.char, c.pinyin, c.example, c.lesson, ...c.words].some(word => word.includes(term))))
  const printable = print === '当前专项' ? matches : all
  function practice(list: typeof items, mix = false) {
    round.practice(list.filter(item => !isPictureWriting(item)), mix)
  }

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

  const directory = !section && !term
  const printMenu = <AppDialog title="打印复习资料" presentation="bottom-drawer" compactBottomDrawer
    trigger={<Button variant="soft" color="gray">打印</Button>} open={printOpen} onOpenChange={setPrintOpen}>
    <div className="mx-auto grid max-w-lg grid-cols-2 gap-3 pb-4">
      {printKinds.map(kind => <Button key={kind} size="3" variant="soft" color="teal"
        disabled={kind === '当前专项' ? !section || !matches.length : kind === '错题复习单' && !printWeak.length}
        onClick={() => printSheet(kind)}>{kind}</Button>)}
    </div>
  </AppDialog>

  return <>
    <div className={print ? 'print:hidden' : 'scroll-mt-20'} ref={top}>
      <ChinesePageHeader title={study ? '全册总结' : '分项自测'} eyebrow="语文 · 二年级上册"
        action={<div className="flex flex-wrap gap-2 print:hidden">
          {backToSpecial}
          {printMenu}
          <SettingsMenu settings={settings} update={setSettings} words={words} results={results} />
        </div>} />
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-2 print:hidden">
          <TextField.Root className="min-w-44 flex-1" size="3" value={query} aria-label="搜知识点或查字词的书写要求"
            placeholder="查字词、拼音或题型，如 海湾、关联词" onChange={event => {
              setQuery(event.target.value); setSection(undefined); setMasked(false)
            }} />
          {term && <Button color="gray" variant="soft" onClick={() => setQuery('')}>清空</Button>}
          {units.length < 8 && <Button color="orange" variant="soft" onClick={() => setSettings({ units: allUnits })}>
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
        {directory && !study && <StickerCard as="section" tone="peach" className="flex flex-wrap items-center gap-3">
          <div className="min-w-40 flex-1">
            <h2 className="text-lg font-black">
              {round.remaining ? `本次已完成 ${round.completed} / ${round.total} 题` : `当前范围共 ${visible.length} 题`}
            </h2>
            <p className="text-sm leading-6 text-text-secondary" role="status">
              {!!round.remaining && <span className="block">上次还剩 {round.remaining} 题</span>}
              {progress.ready ? `已练 ${practiced} 题 · 进度自动保存` : '正在读取进度…'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2" role="group" aria-label="自测练习">
            {!!round.remaining && <Button color="orange" size="3" disabled={round.disabled} onClick={round.resume}>继续练习</Button>}
            <Button color="orange" size="3" variant={round.remaining ? 'soft' : 'solid'} disabled={round.disabled || !visible.length}
              onClick={() => practice(visible, true)}>综合练习</Button>
            {!!weak.length && <Button variant="soft" color="teal" size="3" disabled={round.disabled}
              onClick={() => round.practice(weak, false, false)}>错题重练 {weak.length}</Button>}
            {!!missed.length && <Button variant="soft" color="teal" size="3" disabled={round.disabled}
              onClick={() => practice(missed)}>补写漏练字 {missed.length}</Button>}
          </div>
          {!!missed.length && <p className="w-full text-sm text-text-secondary">只补还没独立写过的必写字，原成绩不变。</p>}
        </StickerCard>}
        {section && <div className="flex flex-wrap items-center gap-2">
          <Button color="gray" variant="soft" className="print:hidden!" onClick={() => choose()}>‹ {term ? '搜索结果' : '目录'}</Button>
          <h2 className="flex-1 text-lg font-black">{sections[section][0]}</h2>
          {study && <Button variant="soft" color="teal" className="print:hidden!" aria-pressed={masked}
            onClick={() => setMasked(v => !v)}>{masked ? '显示答案' : '遮住答案'}</Button>}
          {!!practiceItems.length && <Button color="orange" className="print:hidden!" disabled={round.disabled}
            onClick={() => practice(practiceItems)}>练本类</Button>}
        </div>}
        {!matches.length && <p className="text-center text-text-secondary">当前范围没有相应练习，可以换个词或恢复全册。</p>}
        {!section && !!matches.length && <ReviewDirectory items={matches} searching={!!term} choose={choose} />}
        {section && !!matches.length && (study ? <>
          <div className="space-y-1 text-sm leading-6 text-text-secondary">
            {[...new Set(matches.map(item => item.topic))].map(topic => <p key={topic}>{guide[topic].learn}</p>)}
          </div>
          {section === 'words' ? <WordHandbook items={matches} coverage={coverage} masked={masked} practice={practice} /> :
            <Handbook section={section} items={matches} masked={masked} practice={practice} />}
        </> : <TrainingMenu section={section} list={matches} units={units} results={results} practice={practice} disabled={round.disabled} searching={!!term} />)}
      </div>
    </div>
    {print && <div ref={printRoot} className="hidden print:block">
      <PrintSheets kind={print} items={printable} weak={printWeak} coverage={print === '当前专项' ? coverage : words.coverage} />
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
    {!user || !bank ? <p role="status">{charDataError ?? '正在整理二上专项…'}</p> :
      pictureOnly ? <PictureReview key={user.id} bank={bank} userId={user.id} /> :
        <Review key={user.id + String(initialStudy)} bank={bank} userId={user.id} study={initialStudy} />}
  </ChinesePageShell>
}
