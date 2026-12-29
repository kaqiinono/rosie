'use client'

import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { supabase } from '@rosie/core'
import { ChineseFavoriteButton } from '@rosie/chinese'
import { WritingOptionsButton, WritingOptionsProvider } from '@rosie/chinese/writing-options'
import { AppDialog, FileText, PageShell, PracticeCompanion, StickerCard } from '@rosie/ui'
import { Badge, Button, Progress } from '@rosie/ui/themes'
import { bookByPage, progress, shelfHref, type Page, type RecordRow } from '@rosie/workbook'
import { questionsFor, reference } from '@rosie/workbook/accumulation'
import { Paddle } from '../../workbook-preview/paddle'
import { Scan } from '../PageImages'
import { SaveIndicator, waitForWorkbookSave, type Target, type WorkbookSaveHandle } from '../SaveIndicator'
import WorkbookSectionMenu, { useSectionSwitch } from '../WorkbookSectionMenu'
import { Answer } from './Answer'
import { mark, ready, result, retry, rewardKind, start, type Attempt } from './attempt'
import { recommend, studyItems } from './report'

type Drill = { finish: (correct: boolean) => void; onBusy: (value: boolean) => void }
type Session = Target & { initial: Attempt; note?: string }
type Props = { owner: string; page: Page; focus: number; drill?: Drill; review?: boolean }

export default function Reader({ owner, page, focus, drill, review }: Props) {
  const [target, setTarget] = useState<Session>()
  const [error, setError] = useState('')
  const [version, reload] = useState(0)
  const book = bookByPage.get(page.key)!
  const single = !!drill
  useEffect(() => {
    const request = new AbortController()
    const { signal } = request
    async function load() {
      await waitForWorkbookSave(owner)
      if (signal.aborted) return
      const [row, flag] = await Promise.all([
        single ? null : supabase.from('workbook_progress').select('attempt,revision,summary')
          .eq('user_id', owner).eq('page_key', page.key).abortSignal(signal).maybeSingle(),
        supabase.from('workbook_moderation').select('status,note').eq('page_key', page.key).abortSignal(signal).maybeSingle(),
      ])
      if (signal.aborted) return
      if (row?.error || flag.error) throw Error('读取失败')
      if (flag.data?.status === 'hold') return setError('这组练习正在修订。')
      const section = page.accumulation!
      const questions = questionsFor(section)
      if (single && !questions[focus]) return setError('收藏的题目已调整。')
      const initial: Attempt = row?.data?.attempt ?? start(questions, section.kind)
      const { order } = initial.accumulation
      const next = questions[focus] ? focus : initial.checked[initial.index]
        ? order.find(i => !initial.checked[i]) ?? initial.index : initial.index
      if (initial.index !== next) { initial.index = next; initial.active = 0 }
      // 从补弱或订正入口打开时先遮住上次答案。只有实际作答才写回。
      const blank = review && initial.checked[focus] && (section.kind !== 'exam' || initial.accumulation.sealed)
      setTarget({ page, owner, initial: blank ? retry(initial, questions[focus], section.kind) : initial,
        note: flag.data?.note, revision: row?.data?.revision ?? 0,
        wrong: row?.data?.summary?.wrong ?? [] })
    }
    load().catch(() => { if (!signal.aborted) setError('未能读取练习进度，已暂停写入。') })
    return () => request.abort()
  }, [owner, page, focus, single, review, version])

  if (!target) {
    const message = <div className="space-y-3">
      <p role="status">{error || '正在打开练习…'}</p>
      {error && <Button onClick={() => { setError(''); reload(n => n + 1) }}>重新读取</Button>}
    </div>
    return single ? message : <PageShell title={page.group} backHref={shelfHref(book)}>{message}</PageShell>
  }
  return <WritingOptionsProvider><Exercise target={target} drill={drill}/></WritingOptionsProvider>
}

function Exercise({ target, drill }: { target: Session; drill?: Drill }) {
  const { page, owner, initial } = target
  const section = page.accumulation!
  const questions = questionsFor(section)
  const router = useRouter()
  const book = bookByPage.get(page.key)!
  const [p, update] = useState<Attempt>(initial)
  const [paddle] = useState(() => new Paddle(() => {}))
  useEffect(() => () => paddle.close(), [paddle])
  const [card, setCard] = useState(false)
  const [confirm, setConfirm] = useState<'submit' | 'restart'>()
  const [notice, setNotice] = useState('')
  const [leaving, setLeaving] = useState(false)
  const saveRef = useRef<WorkbookSaveHandle>(null)
  const switcher = useSectionSwitch(page, saveRef)
  const [library, setLibrary] = useState<{ pages: Page[]; records: RecordRow[] }>()
  useEffect(() => {
    if (drill) return
    const controller = new AbortController()
    const { signal } = controller
    Promise.all([
      supabase.from('workbook_progress').select('page_key,summary,updated_at').eq('user_id', owner)
        .in('page_key', book.pages.map(item => item.key)).order('updated_at', { ascending: false }).abortSignal(signal),
      supabase.from('workbook_moderation').select('page_key').eq('status', 'hold').abortSignal(signal),
    ]).then(([rows, flags]) => {
      if (signal.aborted || !rows.data || !flags.data) return
      const hidden = new Set(flags.data.map(f => f.page_key))
      setLibrary({ pages: book.pages.filter(item => !hidden.has(item.key)), records: rows.data })
    }).catch(() => { /* 当前题组已独立读入，仍可正常作答。 */ })
    return () => controller.abort()
  }, [book, owner, drill])

  const { index, checked, accumulation: { order, scores } } = p
  const q = questions[index]
  const position = order.indexOf(index)
  const exam = !drill && section.kind === 'exam'
  const taking = exam && !p.accumulation.sealed
  const locked = !!checked[index]
  const statuses = questions.map((question, i) => result(question, i, p))
  const correct = statuses[index] === '答对了'
  const summary = progress(statuses, checked, target.wrong)
  const filled = order.filter(i => ready(statuses[i])).length
  const missing = order.find(i => !ready(statuses[i]))
  const next = [...order.slice(position + 1), ...order.slice(0, position)].find(i =>
    taking ? !ready(statuses[i]) : !checked[i])
  const suggestion = locked && !correct && library ? recommend(studyItems(library.pages.filter(item =>
    item.accumulation?.number === q.unit && ['use', 'variant'].includes(item.accumulation.kind)),
    library.records).map(item => item.page === page ? { ...item, score: scores[item.index] } : item), q) : undefined
  const back = shelfHref(book)
  function go(i: number) {
    setCard(false)
    setNotice('')
    update(prev => ({ ...prev, index: i, active: 0 }))
    if (!drill) window.scrollTo({ top: 0 })
  }
  async function leave() {
    if (leaving) return
    setLeaving(true)
    if (await saveRef.current?.saveBeforeSwitch() === 'saved') router.push(back)
    else {
      setNotice('进度尚未同步，请留在本页。')
      setLeaving(false)
    }
  }

  function check() {
    if (!ready(statuses[index]) || locked) return
    update(mark(p, questions, [index]))
    if (correct) drill?.finish(true)
  }

  function submit() {
    setConfirm(undefined)
    if (missing !== undefined) {
      go(missing)
      setNotice('这里还有一题没做完。')
      return
    }
    const graded = mark(p, questions, order)
    graded.accumulation.sealed = true
    graded.index = order.find(i => statuses[i] === '再想想') ?? order[0]
    graded.active = 0
    update(graded)
    setNotice('')
    window.scrollTo({ top: 0 })
  }

  const body = <StickerCard className="space-y-4">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <Badge size="2" color="orange">{drill ? page.group : '第 ' + (position + 1) + ' / ' + order.length + ' 题'}</Badge>
      <div className="flex flex-wrap gap-2">
        {!drill && !taking && <ChineseFavoriteButton compact question={{
          book: 'g2a', question_key: 'workbook:' + page.key + ':' + index,
          title: page.group + ' · ' + q.prompt, category: '练习册 · 日积月累',
          payload: { type: 'workbook', page: page.key, index, kind: rewardKind(q) },
        }}/>}
        {q.kind === 'fill' && <WritingOptionsButton/>}
        {page.image && <AppDialog presentation="bottom-drawer" size="preview" title="原卷"
          trigger={<Button variant="soft" color="gray"><FileText size={16}/>查看原卷</Button>}>
          <Scan owner={owner} page={page}/>
        </AppDialog>}
      </div>
    </div>
    <Answer key={index} q={q} p={p} update={update} paddle={paddle}/>
    {locked && <StickerCard tone={correct ? 'success' : 'warning'} elevation="flat" size="sm" className="space-y-2 leading-7">
      <strong role="status">{correct ? '答对了！' : '再想想'}　{q.kind === 'fill' ? '依次填入' : '正确答案'}　{reference(q)}</strong>
      <p>{q.explanation}</p>
      <div className="flex flex-wrap gap-2">
        <Button variant="soft" onClick={() => update(retry(p, q, section.kind))}>{correct ? '再练本题' : '订正本题'}</Button>
        {suggestion && !suggestion.score && <Button variant="soft" color="teal" disabled={switcher.busy}
          onClick={() => suggestion.page === page ? go(suggestion.index) : void switcher.go(suggestion.page, suggestion.index)}>
          同单元换道新题
        </Button>}
      </div>
      {switcher.footer}
    </StickerCard>}
    <div className="flex flex-wrap items-center justify-center gap-2">
      {!drill && <Button size="3" color="gray" variant="soft" disabled={position === 0}
        onClick={() => go(order[position - 1])}>上一题</Button>}
      {!taking && !locked && <Button color="teal" size="3" disabled={!ready(statuses[index])} onClick={check}>检查</Button>}
      {!drill && position < order.length - 1 &&
        <Button size="3" variant={locked || taking ? 'solid' : 'soft'} onClick={() => go(order[position + 1])}>下一题</Button>}
      {!drill && position === order.length - 1 && next !== undefined &&
        <Button size="3" onClick={() => go(next)}>补做漏题</Button>}
      {taking && <Button size="3" color="teal" onClick={() => missing === undefined ? setConfirm('submit') : submit()}>
        交卷 {filled}/{order.length}
      </Button>}
      {!drill && summary.done && position === order.length - 1 && <Button size="3" color="teal" onClick={leave}>回到目录</Button>}
    </div>
  </StickerCard>

  if (drill) return body
  return <PageShell title={page.group} width="narrow" onBack={leave} actions={
    <SaveIndicator target={target} practice={p} statuses={statuses} saveRef={saveRef}/>
  }>
    <div className="space-y-4" inert={leaving || switcher.busy}>
      {target.note && <p className="text-orange-800">{target.note}</p>}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex gap-2">
          <WorkbookSectionMenu book={book} current={page} records={library?.records} pages={library?.pages ?? []}
            saveRef={saveRef} disabled={leaving} progress={summary} onOpen={() => setNotice('')}/>
          <Button variant="soft" onClick={() => setCard(true)}>题卡</Button>
        </div>
        <span className="text-sm font-bold">{taking ? '交卷后一起批改' :
          '已批 ' + summary.assessed + '/' + order.length + ' · 答对 ' + summary.correct + ' 题'}</span>
      </div>
      <Progress color="teal" aria-label="本组进度" value={(taking ? filled : summary.assessed) / order.length * 100}/>
      {notice && <p role="status" className="font-bold text-orange-800">{notice}</p>}
      {summary.done && <StickerCard variant="soft" tone={summary.wrong.length ? 'warning' : 'success'} className="space-y-2">
        <strong>{exam ? '已交卷' : '这一组练完啦'} · 答对 {summary.correct}/{order.length} 题</strong>
        <div className="flex flex-wrap items-center gap-2">
          {summary.wrong.map(i => <Button key={i} size="2" color="orange" variant="soft"
            onClick={() => go(i)}>错题 {order.indexOf(i) + 1}</Button>)}
          <Button variant="soft" color="gray" onClick={() => setConfirm('restart')}>{exam ? '重新考试' : '再练一轮'}</Button>
        </div>
      </StickerCard>}
      {body}
      <PracticeCompanion subject="chinese" track="workbook" compact/>
    </div>
    <AppDialog presentation="bottom-drawer" title="答题卡" open={card} onOpenChange={setCard}>
      <div className="grid grid-cols-3 gap-3 sm:grid-cols-4">
        {order.map((i, n) => {
          const label = checked[i] ? statuses[i] : ready(statuses[i]) ? '已填' : '未完成'
          return <Button key={i} size="3" style={{ height: 'auto', paddingBlock: 10 }}
            variant={i === index ? 'solid' : 'soft'} color={!checked[i] ? 'gray' : statuses[i] === '答对了' ? 'teal' : 'orange'}
            onClick={() => go(i)}><span>{n + 1}<br/>{label}</span></Button>
        })}
      </div>
    </AppDialog>
    <AppDialog presentation="bottom-drawer" compactBottomDrawer open={!!confirm}
      onOpenChange={open => { if (!open) setConfirm(undefined) }} title={confirm === 'submit' ? '确认交卷？' : '重新开始？'}>
      <p>{confirm === 'submit' ? '交卷后就能看成绩和每道题的解析。' : '清空本轮作答和笔迹，保留首答记录和未订正的错题。'}</p>
      <div className="mt-4 flex justify-end gap-3">
        <Button variant="soft" color="gray" onClick={() => setConfirm(undefined)}>取消</Button>
        <Button color="teal" onClick={() => {
          if (confirm === 'submit') return submit()
          update(start(questions, section.kind, scores))
          setConfirm(undefined)
          setNotice('')
        }}>{confirm === 'submit' ? '交卷' : '开始'}</Button>
      </div>
    </AppDialog>
  </PageShell>
}
