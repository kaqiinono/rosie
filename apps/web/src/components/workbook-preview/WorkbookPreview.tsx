'use client'

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import Link from 'next/link'
import { bookByPage, bookScore, progress, resumePage, shelfHref, stageLabels } from '@rosie/workbook'
import { ChineseFavoriteButton, isChineseBookSlug, type ChineseWorkbookQuestion } from '@rosie/chinese'
import { useWritingOptions, WritingOptionsButton } from '@rosie/chinese/writing-options'
import { useAuth } from '@rosie/core'
import {
  AppDialog,
  ChevronLeft,
  ChevronRight,
  Grid2X2,
  PageShell,
  PracticeCompanion,
  PracticeScore,
  StickerCard,
} from '@rosie/ui'
import { Badge, Button, Progress, Spinner } from '@rosie/ui/themes'
import AnswerEditor from './AnswerEditor'
import SentenceBoard from './SentenceBoard'
import { needsReview } from './cloudReview'
import Paper from './Paper'
import { cells, fresh, graded, nextStrokeQuestion, questionLabel, summarize, supportsParentReview, type Cell } from './practice'
import { sheets as samples, type Sheet } from './sheets'
import { chineseAnswers, SaveIndicator, workbookRewardKind, type Target, type WorkbookSaveHandle } from '../workbook/SaveIndicator'
import RestartSection from '../workbook/RestartSection'
import WorkbookSectionMenu from '../workbook/WorkbookSectionMenu'
import { useLibrary } from '../workbook/useLibrary'
import PageImages, { OriginalSheet } from '../workbook/PageImages'
import { ReadingColumns, ReadingText } from '../workbook/ReadingExercise'
import ReadingQuestionMenu from '../workbook/ReadingQuestionMenu'
import StrokeExercise from '../workbook/StrokeExercise'
import { WorkbookIcon } from '../workbook/art/WorkbookIcon'
import WorkbookScratch from '../workbook/WorkbookScratch'
import { usePractice } from './usePractice'

export default function WorkbookPreview() {
  const { user } = useAuth()
  return <Session key={user?.id} owner={user?.id ?? ''} />
}

type Drill = ChineseWorkbookQuestion & {
  finish: (correct:boolean, message?:string) => void
  onBusy: (value:boolean) => void
}

export function Session({ owner, target, sheets = samples, onRevision, drill }: { owner:string; drill?:Drill; onRevision?: () => void; target?:Target; sheets?:Sheet[] }) {
  const [page,setPage] = useState(0)
  const [sending,setSending] = useState(false)
  const [zoom,setZoom] = useState(false)
  const [pan,setPan] = useState(false)
  const [drawingSentence, setDrawingSentence] = useState(false)
  const [listOpen,setListOpen] = useState(false)
  const [autoStroke,setAutoStroke] = useState(!drill)
  const [pendingStroke,setPendingStroke] = useState<number>()
  const [revealed,setRevealed] = useState<Record<string,boolean>>({})
  const listButton = useRef<HTMLButtonElement>(null)
  const saveRef = useRef<WorkbookSaveHandle>(null)
  const sheet = sheets[page]
  const book = target && bookByPage.get(target.page.key)
  const reviewPage = target?.page.key ?? drill?.page
  const reviewBook = reviewPage && bookByPage.get(reviewPage)
  const manualNext = !!drill || book?.subject === '数学' || sheet.questions.some(item => !!item.solution)
  const { autoSkip,showMarks } = useWritingOptions()
  const { practice: stored,select,write,writeSentence,type,check,busy,reading,stop,ocr,retryOcr,
    allowPageReview,setAllowPageReview,mark,markParent,skip,finishGuide,retryQuestion,cancelAdvance,writeScratch } = usePractice(
      page,owner,sheets,target?.initial ?? (drill ? {...fresh(),index:drill.index} : undefined),autoSkip,manualNext,
    )
  const { index } = stored
  const q = sheet.questions[index]
  const summary = summarize(sheet,stored)
  const { statuses,complete } = summary
  const drillCorrect = !!drill && !busy && !reading && !!chineseAnswers(sheet,stored,statuses).cloudAnswers[index]
  const submittedToParent = !!stored.reviews[index]?.manualId
  useEffect(() => {
    drill?.onBusy(busy || reading || sending)
  },[drill,busy,reading,sending])
  useEffect(() => {
    if (drillCorrect) drill?.finish(true)
    else if (submittedToParent) drill?.finish(false,'已交家长批改')
  },[drill,drillCorrect,submittedToParent])
  const givenVisible = (cell: Cell) => autoSkip || !!revealed[page + ':' + cell.key] ||
    (!!stored.checked[cell.question] && (graded(statuses[cell.question]) || statuses[cell.question] === '待复核'))
  const currentCells = cells(q,index)
  const selected = currentCells[stored.active]
  const firstRequired = currentCells.findIndex(cell => !cell.given)
  const active = selected?.given && givenVisible(selected) && firstRequired >= 0 ? firstRequired : stored.active
  // Only adjust the visible selection. Changing settings must not rewrite an old attempt.
  const practice = active === stored.active ? stored : { ...stored, active }
  const hasDaily = sheet.questions.some(item => item.daily)
  const regionCell = currentCells[0]
  const regionAnswer = regionCell ? practice.answers[regionCell.key] : undefined
  const lines = regionAnswer?.strokes ?? []
  const hasRegionAnswer = !!lines.length || !!(q.sentenceBoard && regionAnswer?.text.trim())
  const regionReady = hasRegionAnswer && !drawingSentence && statuses[index] !== '请确认'
  const canGradeRegions = sheet.questions.some(item => item.region && !item.reviewOnly && !item.selfOnly)
  const shelf = book ? shelfHref(book) : '/workbook'
  const [synced,setSynced] = useState(stored)
  const {data:library,error:libraryError,refresh} = useLibrary(book ? owner : '')
  const hidden = useMemo(() => new Set(library?.flags.filter(flag=>flag.status==='hold').map(flag=>flag.page_key)), [library])
  const pages = useMemo(() => book?.pages.filter(item=>!hidden.has(item.key)) ?? [], [book,hidden])
  const pageProgress = progress(statuses,stored.checked,[])
  const submitted = !!book && !busy && !reading && pageProgress.done
  const following = (submitted || sheet.readingPage) && book && target && library ? resumePage(book,library.records,hidden,target.page) : undefined
  const scorePanel = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (submitted && !listOpen) scorePanel.current?.scrollIntoView?.({ block: 'nearest' })
  }, [submitted, listOpen])
  const finalScore = submitted && target && library && !libraryError && !following && pages.length > 1
    ? bookScore(pages, library.records, target.page, pageProgress) : undefined
  const results = <>
    <div className="flex flex-wrap items-center justify-center gap-2">
      <strong>{sheet.readingPage ? '本篇' : '本页'} · 已判 {summary.total} 题</strong>
      <PracticeScore correct={summary.right} graded={summary.total} pending={summary.review}
        unscored={statuses.filter(status => status === '选写').length} />
    </div>
    {finalScore && <div className="flex flex-wrap items-center justify-center gap-2 border-t border-kid-line pt-2">
      <strong>整套 · 已判 {finalScore.graded} 题</strong>
      <PracticeScore {...finalScore} />
    </div>}
  </>
  const section = pages.filter(p => p.group === target?.page.group)
  const restartButton = submitted && target && library && !libraryError && <>
    {section.length > 1 && <RestartSection current={target.page} pages={[target.page]} singlePage
      saveRef={saveRef} disabled={sending || drawingSentence}/>}
    <RestartSection current={target.page} pages={section} records={library.records}
      saveRef={saveRef} disabled={sending || drawingSentence}/>
  </>
  const continueButton = submitted && (
    synced !== stored ? <Button disabled>等待进度同步</Button> :
    libraryError ? <Button variant="soft" onClick={refresh}>重新读取练习进度</Button> :
    !library ? <Button disabled>正在读取练习进度</Button> :
    <Button asChild color="teal"><Link prefetch={false} href={following ? '/workbook/'+following.key : shelf}>
      {following ? '继续练习 · 第 '+following.page+' 页' : '整套已完成，回到书架'}
    </Link></Button>
  )
  function pageLink(step: -1 | 1) {
    if (!book || !target || submitted) return null
    const to = pages[pages.indexOf(target.page)+step]
    if (!to) return step === 1 && pages.length <= 1 ? null :
      <Button asChild variant="soft" color="gray"><Link href={shelf}>回到书架</Link></Button>
    return <Button variant="soft" color="teal" asChild>
      <Link prefetch={false} href={'/workbook/'+to.key}>{step<0?'上一页':'下一页'} · P{to.page}</Link>
    </Button>
  }
  const pageActions = <nav aria-label="练习册翻页" className="flex flex-wrap items-center justify-center gap-2 sm:gap-3">
    {pageLink(-1)}
    {pageLink(1)}
    {continueButton}
    {restartButton}
  </nav>
  const count = sheet.questions.length
  function neighbor(step: number) {
    let i = index + step
    while (autoSkip && statuses[i] === '选写') i += step
    return i
  }
  const previous = neighbor(-1)
  const next = neighbor(1)
  const nextStroke = !drill && q.stroke ? nextStrokeQuestion(sheet, practice) : -1
  function pauseStroke() { setPendingStroke(undefined) }
  const pending = Object.values(practice.reviews).filter(r => r?.pending).length
  const failure = Object.values(practice.reviews).find(r => r?.error)?.error
  const needsCloud = (i: number) => needsReview(sheet,i,stored,allowPageReview)
  const pageHasWork = statuses.some(status => status !== '未做' && status !== '选写')
  const canCheckPage = pageHasWork && !sending && !busy && !reading && !drawingSentence
  const notice = '检查时仅将需要复核的笔迹或开放题作答发给智谱。'

  function showQuestion(i: number) {
    pauseStroke()
    select(i)
    setListOpen(false)
    setPan(false)
    window.scrollTo({ top: 0 })
  }

  function checkPage() {
    void check()
    setListOpen(true)
  }

  const paperProps = { sheet, practice, statuses, givenVisible, onWrite: write }
  const scratch = book?.subject==='数学' && <WorkbookScratch key={index} sheet={sheet} index={index}
    objects={stored.scratch?.[index]} onOpen={cancelAdvance} onChange={writeScratch}/>
  const prior = practice.priorSummary
  function navigation(action?: ReactNode, compact = false) {
    if (drill) return <div className="flex flex-wrap justify-center gap-2">{action}</div>
    const arrowLabel = compact ? 'hidden @[29rem]:inline' : 'hidden min-[400px]:inline'
    return <div className="flex flex-wrap items-center justify-center gap-2 sm:gap-3">
      <Button aria-label="上一题" color="gray" variant="soft" size="3" disabled={previous < 0} onClick={() => showQuestion(previous)}>
        <ChevronLeft size={18}/> <span className={arrowLabel}>上一题</span>
      </Button>
      {action}
      {next < count ? <Button aria-label="下一题" color="teal" variant="soft" size="3" onClick={() => showQuestion(next)}>
        <span className={arrowLabel}>下一题</span> <ChevronRight size={18}/>
      </Button> : submitted ? null : <Button color="teal" size="3" variant="soft" disabled={!canCheckPage} onClick={checkPage}>批改本页</Button>}
    </div>
  }
  const editor = <div className="space-y-3" onPointerDownCapture={cancelAdvance}>
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div className="flex items-center gap-2">
        <Badge size="2" color={page ? 'indigo' : 'orange'}>第 {index+1} / {count} 题</Badge>
        {!q.readingControl && <span className="text-text-secondary text-sm">{q.sentenceBoard ? '可以在图上标注' : q.region ? '直接在图上写' : statuses[index] === '选写' ? '选写' :
          currentCells[active]?.field.variableLength ? `词语${currentCells[active].field.before} · 第 ${currentCells[active].offset+1} 格` :
          currentCells[active]?.field.fixedAnswer !== undefined ? currentCells[active].field.before :
          currentCells.length > 1 ? `第 ${active+1} / ${currentCells.length} 格` : ''}</span>}
      </div>
      {target && book?.subject === '语文' && isChineseBookSlug(book.stage) && !q.guide &&
        <ChineseFavoriteButton compact question={{
          book:book.stage, question_key:'workbook:'+target.page.key+':'+index,
          title:target.page.group+' · 第'+target.page.page+'页 第'+(index+1)+'题 · '+(q.daily?.word ?? q.title),
          category:'练习册 · '+(sheet.readingPage ? '阅读' : q.daily ? '练词' : q.stroke ? '笔顺' : target.page.group.slice(0,32)),
          payload:{type:'workbook',page:target.page.key,index,kind:workbookRewardKind(sheet,index)},
        }}/>}
      {!drill && q.stroke && <Button size="2" variant="soft" color={autoStroke ? 'teal' : 'gray'}
        aria-pressed={autoStroke} onClick={() => setAutoStroke(!autoStroke)}>
        自动下一题 · {autoStroke ? '开' : '关'}
      </Button>}
      <div className="flex flex-wrap gap-2">{scratch}<OriginalSheet sheet={sheet}/></div>
    </div>
    {!q.stroke && <h2 className="flex flex-wrap items-center justify-center gap-2 text-center text-xl font-bold">
      {sheet.readingPage ? <span lang="zh-CN" className="[line-break:strict]">
        {q.title.split(/(＿+[、，。]?)/u).map((part,i) => part.startsWith('＿')
          ? <span key={i} className="whitespace-nowrap">{part}</span> : part)}
      </span> : q.title}
      {showMarks && q.daily?.mark && <Badge color="teal" size="2">{statuses[index] === '选写' ? '全词选写' : q.daily.mark}</Badge>}
    </h2>}
    {q.reviewOnly && statuses[index] !== '选写' && <p className="text-center font-bold text-orange-800">{q.reviewOnly}可以继续作答，暂不计分。</p>}
    {q.selfOnly && <p className="text-center font-bold text-orange-800">{q.selfOnly}对照后可自评。</p>}
    {(q.reviewOnly || q.selfOnly) && statuses[index] === '未做' &&
      <div className="text-center"><Button variant="soft" disabled={busy || reading} onClick={skip}>{q.daily ? '留待复核' : '跳过，留待复核'}</Button></div>}
    {q.region && <div className="flex flex-wrap justify-center gap-2">
      <Button variant="soft" color="gray" onClick={() => setZoom(!zoom)}>{zoom ? '适应宽度' : '放大练习区'}</Button>
      <Button variant={pan ? 'solid' : 'soft'} aria-pressed={pan} onClick={() => setPan(!pan)}>{pan ? '恢复书写' : '移动题图'}</Button>
    </div>}
    {!sheet.readingPage && !q.stroke && <div className="overflow-auto" key={index}>
      <div style={q.region ? {minWidth: zoom ? Math.min(1024,q.crop[2]*2.6) : 0,pointerEvents:pan?'none':'auto'} : undefined}>
        <Paper {...paperProps} onSelect={select} />
      </div>
    </div>}
    {q.stroke ? <>
      <StrokeExercise key={index} question={q} entry={practice.answers[currentCells[0].key]}
        disabled={busy || reading} onCompare={pauseStroke} onRetry={retryQuestion}
        onSubmit={(value, options) => {
          type(currentCells[0], value, options)
          if (autoStroke && value === q.reference && nextStroke >= 0) setPendingStroke(index)
        }}
        onAdvance={pendingStroke === index && nextStroke >= 0 && !listOpen ? () => showQuestion(nextStroke) : undefined}/>
      {navigation()}
    </> : q.region ? <div className="space-y-3">
      {q.sentenceBoard && <>
        <p className="text-center text-sm text-text-secondary">按题目顺序写答案，多小题用「换行」分开。</p>
        <SentenceBoard key={page + '-' + index} label={q.title} entry={regionAnswer}
          drawing={drawingSentence} onDrawing={setDrawingSentence} disabled={busy || reading}
          onChange={paper => writeSentence(regionCell, paper)} />
      </>}
      <div className="flex flex-wrap items-center justify-center gap-3">
        <Button color="gray" variant="soft" disabled={!lines.length} onClick={() => write(regionCell,lines.slice(0,-1))}>{q.sentenceBoard ? '撤销图上一笔' : '撤销一笔'}</Button>
        <Button color="gray" variant="soft" disabled={!lines.length} onClick={() => write(regionCell,[])}>{q.sentenceBoard ? '清空图上笔迹' : '清空本区'}</Button>
        <Button loading={practice.reviews[index]?.pending} disabled={!regionReady || busy || reading} onClick={() => void check(index)}>
          {!q.reviewOnly && !q.selfOnly && allowPageReview ? '批改本区' : '提交本区'}
        </Button>
        {target && hasRegionAnswer && <PageImages owner={owner} page={target.page}/>}
      </div>
      {practice.checked[index] && (regionReady || practice.reviews[index]?.skipped) && <StickerCard variant="soft" tone="paper" size="sm">
        <p role="status">{statuses[index]}　{!q.reviewOnly && !(q.selfOnly && statuses[index] === '待复核') &&
          (practice.reviews[index]?.error ?? practice.reviews[index]?.reason)}</p>
        {!q.reviewOnly && regionReady && <div className="mt-2 flex flex-wrap items-center gap-2">
          对照后自评
          <Button disabled={busy} color="green" variant="soft" onClick={() => mark('正确')}>全对</Button>
          <Button disabled={busy} color="orange" variant="soft" onClick={() => mark('错误')}>需订正</Button>
        </div>}
      </StickerCard>}
      {navigation()}
    </div> : <AnswerEditor key={page + '-' + index} sheet={sheet} practice={practice} status={statuses[index]}
      onRetry={(target || drill) && !practice.reviews[index]?.manualId ? retryQuestion : undefined}
      givenVisible={givenVisible} onReveal={cell => setRevealed(prev => ({ ...prev, [page + ':' + cell.key]: true }))}
      onActivate={i => select(index,i)} onWrite={write} onText={type} onSentence={writeSentence}
      onMark={sheet.readingPage ? mark : undefined}
      parent={reviewPage && reviewBook && reviewBook.subject === '语文' && reviewBook.stage === 'g2a' &&
        supportsParentReview(q,sheet.readingPage) ? {
        owner, questionKey: reviewPage + ':' + index, busy, sending, setSending, markParent,
        synced: !!drill || synced === stored, onRevision,
      } : undefined}
      navigation={navigation} disabled={busy || reading} onCheck={() => void check(index)} />}
    {target && !submitted && !!sheet.readingPage && index === count - 1 && stored.checked[index] && statuses[index] === '答对了' &&
      <p role="status" className="text-center font-bold text-teal-800">
        {'本篇已交 ' + (pageProgress.assessed + pageProgress.pending.length) + ' / ' + count + ' 题，可打开题卡补做'}
      </p>}
    {!busy && !reading && !q.region && needsCloud(index) &&
      <p className="text-center text-xs text-text-secondary">{notice}</p>}
    {busy && <div className="flex justify-center">
      <Button variant="soft" color="gray" onClick={stop}><Spinner/>停止批改 · 剩 {pending} 题</Button>
    </div>}
    {(target || drill) && q.region && !practice.reviews[index]?.manualId && practice.checked[index] && statuses[index]==='再想想' &&
      <div className="text-center"><Button color="orange" variant="soft" disabled={busy || reading} onClick={retryQuestion}>
        清空这题重新练
      </Button></div>}
    {ocr === 'failed' && !practice.reviews[index]?.manualId && !q.region && currentCells.some(c => !c.given && practice.answers[c.key]?.strokes.length) &&
      <div className="flex flex-wrap items-center justify-center gap-2 text-sm" role="status">
        本地识别暂不可用，已保留笔迹。
        <Button variant="soft" size="1" disabled={busy || reading} onClick={retryOcr}>重试本题</Button>
      </div>}
  </div>

  if (drill) return <div className="space-y-3" inert={sending}>
    {(sheet.readingPage || (q.region && !q.selfOnly && !q.reviewOnly)) && <div className="flex flex-wrap items-center gap-2 text-sm">
      <span>{sheet.readingPage ? '检查时可将本题笔迹和开放题作答发给智谱。' : '批改时可将本题题图、笔迹和写字板答案发给智谱。'}</span>
      <Button variant="soft" color="gray" aria-pressed={allowPageReview} disabled={busy}
        onClick={() => setAllowPageReview(!allowPageReview)}>
        {allowPageReview ? '撤销授权' : '授权发送本题'}
      </Button>
    </div>}
    {sheet.readingPage && <ReadingText page={sheet.readingPage} question={q} practice={practice} status={statuses[index]}
      disabled={busy || reading} onText={type} onActivate={i => select(index,i)}/>}
    {editor}
  </div>

  const sectionMenu = target && book && !sheet.readingPage && book.pages.some(p => p.group !== target.page.group) && (
    libraryError ? <Button variant="soft" onClick={refresh}>重试专项</Button> :
    <WorkbookSectionMenu book={book} pages={pages} current={target.page} progress={pageProgress}
      records={library?.records} saveRef={saveRef} disabled={sending || busy || reading || drawingSentence}
      onOpen={() => { cancelAdvance(); pauseStroke() }}/>
  )
  const saveIndicator = target && <SaveIndicator sheet={sheet} target={target} practice={stored}
    statuses={statuses} onSaved={setSynced} saveRef={saveRef}/>

  if (target && q.guide) return <PageShell title={sheet.name} backHref={shelf} width="narrow"
    actions={<>{sectionMenu}{saveIndicator}</>}>
    <StickerCard className="space-y-3">
      <div className="flex items-center justify-between">
        <strong>考点和例题 · 阅读不计分</strong>
        {scratch}
        <Button variant="soft" onClick={()=>setZoom(!zoom)}>{zoom?'缩小':'放大'}</Button>
      </div>
      <div className="overflow-auto"><div style={{minWidth:zoom ? 1320 : 0}}><Paper {...paperProps} onSelect={select}/></div></div>
      <Button size="3" disabled={statuses[0]==='已读'} onClick={finishGuide}>{statuses[0]==='已读'?'已读完':'我读完了'}</Button>
    </StickerCard>
    {finalScore && <div className="mt-4 text-center"><strong>整套答题情况</strong><PracticeScore {...finalScore} /></div>}
    <div className="mt-4">{pageActions}</div>
  </PageShell>

  return <PageShell title={book ? book.title : '果果的期末练习册'} backHref={target ? shelf : '/demos'} backLabel={target ? '返回书架' : '返回 Demo 总入口'}
    icon={<WorkbookIcon book={book}/>} width={sheet.readingPage ? 'wide' : 'narrow'}
    actions={<div className="contents" onPointerDownCapture={cancelAdvance} onKeyDownCapture={cancelAdvance}>
      {sectionMenu}
      {target && !!sheet.readingPage && (libraryError ?
        <Button variant="soft" onClick={refresh}>重试题目列表</Button> :
        <ReadingQuestionMenu owner={owner} pages={pages} current={target.page} records={library?.records}
          next={library && (following ?? pages[pages.indexOf(target.page) + 1])}
          practice={practice} statuses={statuses} disabled={!library || sending || busy || reading} onSelect={showQuestion}/>)}
      <Button ref={listButton} disabled={sending} variant="soft" onClick={() => { pauseStroke(); setListOpen(true) }}><Grid2X2 size={16}/> 题卡</Button>
    </div>}>
    <div className="space-y-3 pb-8" inert={sending} onClickCapture={pendingStroke === undefined ? undefined : pauseStroke}
      onPointerDownCapture={sheet.readingPage ? cancelAdvance : undefined}>
      {target && book?.subject === '语文' && <PracticeCompanion subject="chinese" track="workbook" compact />}
      {submitted && <StickerCard tone="mint" size="sm" className="space-y-2">
        <div ref={scorePanel} className="scroll-mt-20 space-y-2">{results}</div>
        {!!pageProgress.wrong.length && <div className="flex max-h-24 flex-wrap items-center justify-center gap-2 overflow-y-auto">
          <span className="text-sm font-bold">查看错题</span>
          {pageProgress.wrong.map(i => <Button key={i} color="red" variant="soft" onClick={() => showQuestion(i)}>
            第 {i + 1} 题
          </Button>)}
        </div>}
      </StickerCard>}
      {sheet.readingPage ? <ReadingColumns>
        <ReadingText inColumns page={sheet.readingPage} question={q} practice={practice} status={statuses[index]}
          disabled={busy || reading} onText={type} onActivate={i => select(index,i)}/>
        <StickerCard size="sm" className="min-w-0">{editor}</StickerCard>
      </ReadingColumns> : <StickerCard size="sm">{editor}</StickerCard>}
      {target ? <div className="flex flex-wrap items-center justify-center gap-2 py-1 sm:gap-3"
        onPointerDownCapture={cancelAdvance} onKeyDownCapture={cancelAdvance}>
        {saveIndicator}
        {pageActions}
      </div> : <nav className="flex flex-wrap justify-center gap-2" aria-label="切换练习页">
        {sheets.map((item,i) => <Button key={item.tab} size="2" color={i ? 'indigo' : 'orange'}
          variant={page === i ? 'solid' : 'soft'} aria-pressed={page === i} onClick={() => {
            if (i !== page) { stop(); setPage(i); window.scrollTo({top:0}) }
          }}>
          {item.tab}
        </Button>)}
      </nav>}
      {!target && <p className="text-text-secondary text-center text-sm">样板仅在本页暂存，刷新后清空。切换练习页会停止正在进行的批改。</p>}
    </div>

    <AppDialog presentation="bottom-drawer" size="preview" title="答题卡"
      description={(book ? stageLabels[book.stage] + ' · ' : '') + sheet.name}
      open={listOpen} returnFocusRef={listButton} onOpenChange={setListOpen}>
      <div className="space-y-4">
        <StickerCard tone="mint" variant="soft" className="space-y-3">
          {!!prior?.assessed && <p className="font-bold">按现行规则</p>}
          {results}
          <div className="flex flex-wrap items-center justify-end gap-2">
            {busy ? <Button color="gray" variant="soft" onClick={stop}><Spinner/>停止批改 · 剩 {pending} 题</Button> :
              <Button color="teal" disabled={!canCheckPage} onClick={checkPage}>批改本页</Button>}
          </div>
          {!!prior?.assessed && <p className="text-sm">修订前成绩 · 答对 {prior.correct} / {prior.assessed} 题</p>}
          <Progress color="teal" value={100*complete/count} aria-label="作答进度"/>
          <p className="text-sm">已处理 {complete} / {count}　待确认 {summary.unsure}</p>
          {failure && <p role="status">{failure}，可用本地结果已保留。</p>}
          {continueButton}
          {restartButton}
        </StickerCard>
        <div className="space-y-2 text-sm text-text-secondary">
          {hasDaily && <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="min-w-40 flex-1">{autoSkip ? '已给出选写字，整词选写会自动跳过。' : '选写字可以看范字或单独挑战。'}选写不计分。</span>
            <WritingOptionsButton/>
          </div>}
          <p>每题 1 分，只统计已判对错的题。点题号可以查看或修改答案。</p>
          {!sheet.readingPage && canCheckPage && sheet.questions.some((item,i) => !item.region && needsCloud(i)) &&
            <p>{notice}</p>}
          {(canGradeRegions || sheet.readingPage) && <div className="flex flex-wrap items-center gap-2">
            <span className="min-w-44 flex-1">{sheet.readingPage
              ? '授权后，检查时可将需要补认的笔迹和开放题作答发给智谱。'
              : '授权后，批改时可将本页已作答的分区题图、笔迹和写字板答案发给智谱。自评和暂不计分的区域除外。'}</span>
            <Button variant="soft" color="gray" disabled={busy} onClick={() => setAllowPageReview(!allowPageReview)}>
              {allowPageReview ? '撤销本页授权' : sheet.readingPage ? '授权发送本页作答' : '授权发送本页分区'}
            </Button>
          </div>}
        </div>
        <div className="grid gap-2 sm:grid-cols-2">
          {statuses.map((status,i) => {
            const item = sheet.questions[i]
            const label = questionLabel(status, practice.checked[i])
            const color = label === '答对了' ? 'green' : label === '再想想' ? 'red' : label === '未做' ? 'gray' :
              label === '已填' ? 'blue' : label === '选写' ? 'teal' : 'orange'
            return <Button key={i} size="3" variant="soft" color={color} onClick={() => showQuestion(i)}>
              <span className="min-w-0 flex-1 truncate text-left">{i+1}. {item.title}</span>
              {showMarks && item.daily?.mark && status !== '选写' && <Badge color="teal">{item.daily.mark}</Badge>}
              <span className="shrink-0 text-sm">{label}</span>
            </Button>
          })}
        </div>
      </div>
    </AppDialog>
  </PageShell>
}
