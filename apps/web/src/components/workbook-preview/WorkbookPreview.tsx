'use client'

import { useRef, useState } from 'react'
import Link from 'next/link'
import { bookByPage, progress, resumePage, shelfHref, stageLabels } from '@rosie/workbook'
import { useWritingOptions, WritingOptionsButton } from '@rosie/chinese/writing-options'
import { useAuth } from '@rosie/core'
import {
  AppDialog,
  ChevronLeft,
  ChevronRight,
  FileText,
  Grid2X2,
  LearningIcon,
  PageShell,
  Scan,
  StickerCard,
  ZoomIn,
  ZoomOut,
} from '@rosie/ui'
import { Badge, Button, Progress, SegmentedControl } from '@rosie/ui/themes'
import AnswerEditor from './AnswerEditor'
import Paper from './Paper'
import { cells, graded, summarize, type Cell } from './practice'
import { sheets as samples, type Sheet } from './sheets'
import { SaveIndicator, type Target } from '../workbook/SaveIndicator'
import { useLibrary } from '../workbook/useLibrary'
import PageImages from '../workbook/PageImages'
import { ReadingText } from '../workbook/ReadingExercise'
import { usePractice } from './usePractice'

export default function WorkbookPreview() {
  const { user } = useAuth()
  return <Session key={user?.id} owner={user?.id ?? ''} />
}

export function Session({ owner, target, sheets = samples }: { owner:string; target?:Target; sheets?:Sheet[] }) {
  const [page,setPage] = useState(0)
  const [mode,setMode] = useState('focus')
  const [zoom,setZoom] = useState(false)
  const [pan,setPan] = useState(false)
  const [drawer,setDrawer] = useState<'list' | 'editor' | null>(null)
  const [revealed,setRevealed] = useState<Record<string,boolean>>({})
  const listButton = useRef<HTMLButtonElement>(null)
  const paperView = useRef<HTMLDivElement>(null)
  const sheet = sheets[page]
  const { autoSkip,showMarks,allowChallenge } = useWritingOptions()
  const { practice: stored,select,write,type,check,mode: recognition,changeMode,busy,reading,stop,ocr,retryOcr,
    allowRegion,setAllowRegion,mark,skip,finishGuide,retryQuestion } = usePractice(page,owner,sheets,target?.initial)
  const { index } = stored
  const q = sheet.questions[index]
  const summary = summarize(sheet,stored)
  const { statuses,score,complete } = summary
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
  const lines = regionCell ? practice.answers[regionCell.key]?.strokes ?? [] : []
  const hasRegions = sheet.questions.some(item => item.region)
  const choicesOnly = sheet.questions.every(item => item.fields.length > 0 && item.fields.every(field=>field.kind==='choice'))
  const canGradeRegions = sheet.questions.some(item => item.region && !item.reviewOnly && !item.selfOnly)
  const book = target && bookByPage.get(target.page.key)
  const shelf = book ? shelfHref(book) : '/workbook'
  const [synced,setSynced] = useState(stored)
  const {data:library,error:libraryError,refresh} = useLibrary(book?.continuous ? owner : '')
  const hidden = new Set(library?.flags.filter(flag=>flag.status==='hold').map(flag=>flag.page_key))
  const pages = book?.pages.filter(item=>!hidden.has(item.key)) ?? []
  const submitted = book?.continuous && !busy && !reading && progress(statuses,stored.checked,[]).done
  const following = submitted && book && target && library ? resumePage(book,library.records,hidden,target.page) : undefined
  const continueButton = submitted && (
    synced !== stored ? <Button disabled>等待进度同步</Button> :
    libraryError ? <Button variant="soft" onClick={refresh}>重新读取练习进度</Button> :
    !library ? <Button disabled>正在读取练习进度</Button> :
    <Button asChild color="teal"><Link prefetch={false} href={following ? '/workbook/'+following.key : shelf}>
      {following ? '继续练习 · 第 '+following.page+' 页' : '整套已完成，回到书架'}
    </Link></Button>
  )
  const neighbors = book && target && <nav aria-label="练习册翻页" className="mt-4 flex items-center justify-between">
    {[-1,1].map(step=>{
      const to=pages[pages.indexOf(target.page)+step]
      return to ? <Button key={step} variant="soft" color="teal" asChild>
        <Link prefetch={false} href={'/workbook/'+to.key}>{step<0?'上一页':'下一页'} · P{to.page}</Link>
      </Button> : <Button key={step} asChild variant="soft" color="gray"><Link href={shelf}>{book.continuous?'回到书架':'回到目录'}</Link></Button>
    })}
  </nav>
  const count = sheet.questions.length
  function neighbor(step: number) {
    let i = index + step
    while (autoSkip && statuses[i] === '选写') i += step
    return i
  }
  const previous = neighbor(-1)
  const next = neighbor(1)
  const focus = !!sheet.readingPage || mode === 'focus'
  const pending = Object.values(practice.reviews).filter(r => r?.pending).length
  const failure = Object.values(practice.reviews).find(r => r?.error)?.error

  function showQuestion(i: number) {
    select(i)
    setDrawer(null)
    setMode('focus')
    window.scrollTo({ top: 0 })
  }

  function checkPage() {
    void check()
    setDrawer('list')
  }

  const paperProps = { sheet, practice, statuses, givenVisible, onWrite: write }
  const prior = practice.priorSummary
  const scoreText = score === null ? '尚未计分' : `已判 ${summary.total} 题 · 答对 ${summary.right} 题 · 正确率 ${score}%`
  const editor = <div className="space-y-4">
    <div className="flex items-center justify-between gap-2">
      <Badge size="2" color={page ? 'indigo' : 'orange'}>第 {index+1} / {count} 题</Badge>
      {!q.readingControl && <span className="text-text-secondary text-sm">{q.region ? '直接在图上写' : statuses[index] === '选写' ? '读一读这个词' : `第 ${active+1} / ${currentCells.length} 格`}</span>}
    </div>
    <h2 className="flex flex-wrap items-center justify-center gap-2 text-center text-xl font-bold">
      {q.title}
      {showMarks && q.daily?.mark && <Badge color="teal" size="2">{statuses[index] === '选写' ? '全词选写' : q.daily.mark}</Badge>}
    </h2>
    {q.reviewOnly && statuses[index] !== '选写' && <p className="text-center font-bold text-orange-800">{q.reviewOnly}可以继续作答，暂不计分。</p>}
    {q.selfOnly && <p className="text-center font-bold text-orange-800">{q.selfOnly}对照后可自评。</p>}
    {(q.reviewOnly || q.selfOnly) && statuses[index] === '未做' &&
      <div className="text-center"><Button variant="soft" disabled={busy || reading} onClick={skip}>{q.daily ? '留待复核' : '跳过，留待复核'}</Button></div>}
    {target && practice.checked[index] && statuses[index]==='再想想' &&
      <div className="text-center"><Button color="orange" variant="soft" disabled={busy || reading} onClick={retryQuestion}>
        清空这题重新练
      </Button></div>}
    {q.region && <div className="flex flex-wrap justify-center gap-2">
      <Button variant="soft" color="gray" onClick={() => setZoom(!zoom)}>{zoom ? '适应宽度' : '放大练习区'}</Button>
      <Button variant={pan ? 'solid' : 'soft'} aria-pressed={pan} onClick={() => setPan(!pan)}>{pan ? '恢复书写' : '移动题图'}</Button>
    </div>}
    {!sheet.readingPage && <div className="overflow-auto" key={index}>
      <div style={q.region ? {minWidth: zoom ? Math.min(1024,q.crop[2]*2.6) : 0,pointerEvents:pan?'none':'auto'} : undefined}>
        <Paper {...paperProps} focus onSelect={select} />
      </div>
    </div>}
    {q.region ? <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-center gap-3">
        <Button color="gray" variant="soft" disabled={!lines.length} onClick={() => write(regionCell,lines.slice(0,-1))}>撤销一笔</Button>
        <Button color="gray" variant="soft" disabled={!lines.length} onClick={() => write(regionCell,[])}>清空本区</Button>
        <Button disabled={!lines.length || busy || reading} onClick={() => void check(index)}>
          {!q.reviewOnly && !q.selfOnly && allowRegion && recognition !== 'local' ? '批改本区' : '提交本区'}
        </Button>
        {target && lines.length > 0 && <PageImages owner={owner} page={target.page}/>}
      </div>
      {practice.checked[index] && (!!lines.length || practice.reviews[index]?.skipped) && <StickerCard variant="soft" tone="paper" size="sm">
        <p role="status">{statuses[index]}　{!q.reviewOnly && !(q.selfOnly && statuses[index] === '待复核') &&
          (practice.reviews[index]?.error ?? practice.reviews[index]?.reason)}</p>
        {!q.reviewOnly && !!lines.length && <div className="mt-2 flex flex-wrap items-center gap-2">
          对照后自评
          <Button disabled={busy} color="green" variant="soft" onClick={() => mark('正确')}>全对</Button>
          <Button disabled={busy} color="orange" variant="soft" onClick={() => mark('错误')}>需订正</Button>
        </div>}
      </StickerCard>}
    </div> : <AnswerEditor key={page + '-' + index} sheet={sheet} practice={practice} status={statuses[index]}
      givenVisible={givenVisible} onReveal={cell => setRevealed(prev => ({ ...prev, [page + ':' + cell.key]: true }))}
      onActivate={i => select(index,i)} onWrite={write} onText={type}
      onMark={sheet.readingPage ? mark : undefined}
      mode={recognition} disabled={busy || reading} onCheck={() => void check(index)} />}
    <div className="flex items-center justify-between gap-2">
      <Button color="gray" variant="soft" size="3" disabled={previous < 0} onClick={() => select(previous)}>
        <ChevronLeft size={18}/> 上一题
      </Button>
      {next < count ? <Button color="teal" size="3" onClick={() => select(next)}>
        下一题 <ChevronRight size={18}/>
      </Button> : continueButton || <Button color="teal" size="3" disabled={busy || reading} onClick={checkPage}>批改本页</Button>}
    </div>
  </div>

  if (target && q.guide) return <PageShell title={sheet.name} backHref={shelf} width="narrow"
    actions={<SaveIndicator target={target} practice={stored} statuses={statuses}/>}>
    <StickerCard className="space-y-3">
      <div className="flex items-center justify-between">
        <strong>考点和例题 · 阅读不计分</strong>
        <Button variant="soft" onClick={()=>setZoom(!zoom)}>{zoom?'缩小':'放大'}</Button>
      </div>
      <div className="overflow-auto"><div style={{minWidth:zoom ? 1320 : 0}}><Paper {...paperProps} onSelect={select}/></div></div>
      <Button size="3" disabled={statuses[0]==='已读'} onClick={finishGuide}>{statuses[0]==='已读'?'已读完':'我读完了'}</Button>
    </StickerCard>
    {neighbors}
  </PageShell>

  return <PageShell title={book ? book.title : '果果的期末练习册'} backHref={target ? shelf : '/demos'} backLabel={target ? '返回书架' : '返回 Demo 总入口'}
    icon={<LearningIcon name="learn" size={30}/>} width={sheet.readingPage ? 'wide' : 'narrow'}
    actions={<Button ref={listButton} variant="soft" onClick={() => setDrawer('list')}><Grid2X2 size={16}/> 题卡</Button>}>
    <div className="space-y-4 pb-8">
      {target ? <div className="flex flex-wrap items-center justify-between gap-2">
        <SaveIndicator target={target} practice={stored} statuses={statuses} onSaved={book?.continuous ? setSynced : undefined}/>
        <span className="text-sm">{book && stageLabels[book.stage]} · 作答和进度按账号保存</span>
        {Object.values(practice.checked).some(Boolean) && <PageImages owner={owner} page={target.page}/>}
      </div> : <nav className="flex flex-wrap justify-center gap-2" aria-label="切换练习页">
        {sheets.map((item,i) => <Button key={item.tab} size="2" color={i ? 'indigo' : 'orange'}
          variant={page === i ? 'solid' : 'soft'} aria-pressed={page === i} onClick={() => {
            if (i !== page) { stop(); setPage(i) }
          }}>
          {item.tab}
        </Button>)}
      </nav>}
      <StickerCard tone={page ? 'sky' : 'peach'} size="sm" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-bold">{book?.continuous && target ? '第 '+target.page.page+' / '+book.pages.length+' 页' : sheet.name}</h2>
          {sheet.readingPage && target ? <PageImages owner={owner} page={target.page} originalOnly/> :
          <SegmentedControl.Root value={mode} onValueChange={setMode} size="2" aria-label="作答模式">
            <SegmentedControl.Item value="paper"><span className="flex items-center gap-1"><FileText size={16}/>原卷</span></SegmentedControl.Item>
            <SegmentedControl.Item value="focus"><span className="flex items-center gap-1"><Scan size={16}/>{hasRegions ? '分区' : '逐题'}</span></SegmentedControl.Item>
          </SegmentedControl.Root>}
        </div>
        {hasDaily && <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
          <span className="min-w-40 flex-1">
            {autoSkip ? '选写字已给出，整词选写会自动跳过。' : '选写格可以看范字，也可以挑战。'}
            {allowChallenge && autoSkip && '可在题卡里选题挑战。'}选写不计入原卷成绩。
          </span>
          <WritingOptionsButton/>
        </div>}
        <div className="flex items-center gap-3">
          <div className="flex-1"><Progress color="teal" value={100*complete/count} aria-label="作答进度"/></div>
          <span className="text-sm font-bold">{hasDaily ? '已处理' : '已填'} {complete} / {count}</span>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-sm font-bold" aria-live="polite">{scoreText}</span>
          {busy ? <Button size="2" color="gray" variant="soft" onClick={stop}>停止批改 · 剩 {pending} 题</Button>
            : <Button size="2" color="teal" variant="soft" disabled={reading} onClick={checkPage}>批改本页</Button>}
        </div>
        {!choicesOnly && <>
        <div className="flex flex-wrap items-center justify-between gap-2">
        <SegmentedControl.Root value={recognition} size="2" aria-label="识别方式"
          onValueChange={value => {
            if (value === 'local' || value === 'smart' || value === 'compare') changeMode(value)
          }}>
          <SegmentedControl.Item value="local">仅本地</SegmentedControl.Item>
          <SegmentedControl.Item value="smart">智能补认</SegmentedControl.Item>
          <SegmentedControl.Item value="compare">对比识别</SegmentedControl.Item>
        </SegmentedControl.Root>
        <span role="status" className="flex items-center gap-2 text-sm">
          <Badge size="2" color={ocr === 'failed' ? 'orange' : ocr === 'ready' ? 'green' : 'blue'}>
            {ocr === 'idle' ? '首次书写加载 OCR' : ocr === 'loading' ? '正在加载本地 OCR…' :
              ocr === 'failed' ? 'OCR 不可用，保留轨迹识别' : '本地 OCR 已就绪'}
          </Badge>
          {ocr === 'failed' && <Button size="1" variant="soft" disabled={busy || reading} onClick={retryOcr}>重试本题</Button>}
        </span>
        </div>
        <p className="text-text-secondary text-sm">
          {recognition === 'local' ? '只在设备上识别，不发给模型。' :
            '点击检查或批改时，' + (recognition === 'smart' ? '仅将本地没认出的手写格' : '将未对比过的手写格') +
            '发给智谱识别。开放题会另发作答文字供评阅。请勿写入个人信息。'}
        </p>
        </>}
        {hasRegions && <div className="flex flex-wrap items-center gap-2 text-sm">
          <span>整区按一题计分。跨区自评题和暂不计分的题不会发送给 AI。</span>
          {canGradeRegions && recognition !== 'local' && <>
            <Button variant={allowRegion ? 'solid' : 'soft'} color="blue" disabled={busy}
              aria-pressed={allowRegion} onClick={() => setAllowRegion(!allowRegion)}>
              {allowRegion ? '关闭本页 AI 分区批改' : '开启本页 AI 分区批改'}
            </Button>
            <span>开启后，批改时会把该区题图和笔迹发给智谱，每区占用一次额度。</span>
          </>}
        </div>}
      </StickerCard>

      {sheet.readingPage ? <div className="grid items-start gap-4 lg:grid-cols-2">
        <ReadingText page={sheet.readingPage} question={q} practice={practice} status={statuses[index]}
          disabled={busy || reading} onText={type} onActivate={i => select(index,i)}/>
        <StickerCard className="min-w-0">{editor}</StickerCard>
      </div> : focus ? <StickerCard>{editor}</StickerCard> :
        <StickerCard size="sm" className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-text-secondary text-sm">{choicesOnly ? '点蓝格，放大题目并选择答案。' : pan ? '滑动题图，定位后恢复书写。' : '蓝格内直接写，轻点放大或选答案。'}</span>
            {hasRegions && <Button variant={pan ? 'solid' : 'soft'} aria-pressed={pan} onClick={()=>setPan(!pan)}>{pan?'恢复书写':'移动题图'}</Button>}
            <Button size="2" variant="soft" color="gray" onClick={() => setZoom(!zoom)}>
              {zoom ? <ZoomOut size={16}/> : <ZoomIn size={16}/>} {zoom ? '适应宽度' : '放大原卷'}
            </Button>
          </div>
          <div key={page} className="overflow-auto" style={{ maxHeight: '68dvh' }} tabIndex={0} ref={paperView}>
            <div style={{ minWidth: zoom ? 1320 : 0, pointerEvents:pan ? 'none' : 'auto' }}>
              <Paper {...paperProps} onSelect={(i,j,open) => {
                select(i,j)
                if (open) setDrawer('editor')
              }}/>
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Button variant="soft" color="blue" onClick={() => setDrawer('editor')}>编辑第 {index+1} 题</Button>
            <span className="text-sm font-bold" aria-live="polite">
              {currentCells.map(c => {
                if (c.given) return givenVisible(c) ? c.given : '○'
                const a = practice.answers[c.key]
                return (c.offset ? '' : c.field.before ?? '') + (a?.reading ? '…' : a?.text || (a?.strokes.length ? '?' : '＿'))
              }).join(' ')}
            </span>
          </div>
        </StickerCard>}
      {submitted ? (!focus || next < count) && <div className="flex justify-end">{continueButton}</div> : neighbors}
      {!target && <p className="text-text-secondary text-center text-sm">样板仅在本页暂存，刷新后清空。切换练习页会停止正在进行的批改。</p>}
    </div>

    <AppDialog presentation="bottom-drawer" size="preview" title="放大作答" open={drawer === 'editor'}
      returnFocusRef={paperView} onOpenChange={open => { if (!open) setDrawer(null) }}>
      {drawer === 'editor' && editor}
    </AppDialog>
    <AppDialog presentation="bottom-drawer" size="preview" title={sheet.tab + ' · 答题卡'} open={drawer === 'list'}
      returnFocusRef={listButton} onOpenChange={open => { if (!open) setDrawer(null) }}>
      <div className="space-y-4">
        <StickerCard tone="mint" variant="soft" className="space-y-2">
          <p className="text-lg font-bold">{prior?.assessed ? '按现行规则 · ' : ''}{scoreText}</p>
          {!!prior?.assessed && <p className="text-sm">修订前成绩 · 答对 {prior.correct} / {prior.assessed} 题</p>}
          <p className="text-sm">已处理 {complete} / {count}　识别待确认 {summary.unsure}　待复核 {summary.review}</p>
          <p className="text-text-secondary text-sm">每小题 1 分，正确率只统计已判对错的题。点题号可对比笔迹、修改或订正。</p>
          {busy && <Button color="gray" variant="soft" onClick={stop}>停止批改 · 剩 {pending} 题</Button>}
          {failure && <p role="status">{failure}，可用本地结果已保留。</p>}
          {continueButton}
        </StickerCard>
        <div className="grid gap-2 sm:grid-cols-2">
          {statuses.map((status,i) => {
            const show = practice.checked[i]
            const item = sheet.questions[i]
            const label = !show && (graded(status) || status === '待复核' || status === '换个算式') ? '已填' : status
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
