'use client'

import { useEffect, useRef, useState } from 'react'
import { AppDialog, InlineHandwritingPad, StickerCard } from '@rosie/ui'
import { Badge, Button, TextArea } from '@rosie/ui/themes'
import { gradeNames, type ParentGrade, type ParentRecord, type ReadingCell, type ReviewSummary, type Submission } from './parentReviewTypes'
import { writingStories, type PictureFeedback } from './picture-writing'
import { parentRequest } from './pictureClient'
import { StoryAnswer, StoryImage } from './PictureWriting'
import { Feedback, SavedPhoto } from './WorkMedia'
import { HandwritingPaper } from './HandwritingPaper'
import type { PaperMark } from './compositionPaper'
import SentenceBoard from './SentenceBoard'

export function sendToParent(owner: string, id: string, data: Submission) {
  return parentRequest<{ id: string }>(owner, { ...data, action: 'submit', id })
}

type Scope = 'picture' | 'reading' | 'all'
type Props = {
  owner: string
  source: Scope
  questionKey?: string
  pin?: string
  onUpdated?: () => void
}
type Page = { items: ReviewSummary[]; more: boolean }

// Replay the submitted points in their original order, including the direction of each stroke.
function SubmittedInk({ cell, position }: { cell: ReadingCell; position: number }) {
  const { width, strokes, text } = cell
  const [frame, setFrame] = useState<number>()
  const playing = frame !== undefined
  const steps = 12
  const square = width === 1000
  useEffect(() => {
    if (!playing) return
    const timer = window.setInterval(() => {
      setFrame(current => current === undefined || current + 1 >= steps * strokes.length ? undefined : current + 1)
    }, 45)
    return () => window.clearInterval(timer)
  }, [playing,strokes])
  const index = Math.floor((frame ?? 0) / steps)
  const line = strokes[index]
  const shown = frame === undefined || !line ? strokes : [
    ...strokes.slice(0,index), line.slice(0,Math.ceil(line.length * ((frame % steps) + 1) / (steps - 2))),
  ]
  return <div className={square ? 'w-28 space-y-1' : 'w-full space-y-1'}>
    <p className="text-sm">第 {position} 格{square && !!strokes.length && ' · ' + (playing ? (index+1) + '/' : '') + strokes.length + ' 笔'}</p>
    {strokes.length > 0 && <InlineHandwritingPad label={'原稿第' + position + '格'} fullWidth readOnly
      canvasSize={{ width, height: 1000 }} strokes={shown} onDrawingChange={() => {}} onChange={() => {}} />}
    <p>{text || (strokes.length ? '待辨认' : '空格')}</p>
    {square && !!strokes.length && <Button size="2" color="teal" variant="soft"
      aria-label={(playing ? '停止回放' : '回放笔顺') + '，第' + position + '格'}
      onClick={() => setFrame(playing ? undefined : 0)}>{playing ? '停止回放' : '回放笔顺'}</Button>}
  </div>
}

function Evidence({ owner, record, parent }: { owner: string; record: ParentRecord; parent: boolean }) {
  const { evidence, source, question_key, title, prompt, passage, reference } = record
  const story = source === 'picture' && writingStories.find(s => s.slug === question_key)
  return <div className="space-y-3 leading-7">
    <h3 className="text-lg font-black">{title}</h3>
    {passage && <p className="whitespace-pre-wrap">{passage}</p>}
    {story && <StoryImage story={story} />}
    <p className="font-bold">{prompt}</p>
    <h4 className="font-bold text-teal-900">提交的原稿</h4>
    {record.work_id && <SavedPhoto owner={owner} id={record.work_id} />}
    {evidence.paper && <HandwritingPaper marks={evidence.paper} locked disabled
      onWriting={() => {}} onChange={() => {}} />}
    {evidence.cells && <div className="flex flex-wrap gap-2">
      {evidence.cells.map((cell,i) => <SubmittedInk key={i} cell={cell} position={i+1} />)}
    </div>}
    {evidence.cells?.map((cell,i) => cell.hint && <p key={i} className="text-sm text-orange-800">
      <strong>第 {i+1} 格 · 核对提示　</strong>{cell.hint}
    </p>)}
    {record.answer && <p className="whitespace-pre-wrap"><strong>提交文字　</strong>{record.answer}</p>}
    <details open={parent && source !== 'picture'}>
      <summary className="cursor-pointer font-bold text-teal-800">{story ? '对照双阶范文' : '对照参考答案'}</summary>
      {story ? <StoryAnswer story={story} /> : <p className="whitespace-pre-wrap">{reference}</p>}
    </details>
  </div>
}

function Decision({ owner, pin, record, onSaved }: {
  owner: string; pin?: string; record: ParentRecord; onSaved: () => void
}) {
  const [corrected, setCorrected] = useState(record.corrected ?? record.answer)
  const [note, setNote] = useState('')
  const [grade, setGrade] = useState<ParentGrade>()
  const [writing, setWriting] = useState(false)
  const [paper, setPaper] = useState<PaperMark[]>()
  const [allow, setAllow] = useState(false)
  const [hint, setHint] = useState<PictureFeedback | { suggestion: string }>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const requestId = useRef('')
  const revision = !pin && record.outcome === 'revise' && !record.revised
  async function save(assist = false) {
    if (busy || writing) return
    setBusy(true)
    setError('')
    try {
      if (revision) {
        requestId.current ||= crypto.randomUUID()
        await sendToParent(owner, requestId.current, {
          source: record.source, question_key: record.question_key, previous_id: record.id,
          answer: corrected, evidence: { paper },
        })
      } else if (assist) {
        setHint(await parentRequest<PictureFeedback | { suggestion: string }>(owner, { action: 'assist', id: record.id, pin, corrected, allowReading: allow }))
        return
      } else {
        await parentRequest(owner, { action: 'grade', id: record.id, pin, corrected, note, outcome: grade })
      }
      onSaved()
    } catch (e) { setError(e instanceof Error ? e.message : '请稍后重试。') }
    finally { setBusy(false) }
  }
  const workbook = record.source === 'workbook'
  const canAssist = !!corrected.trim() && !corrected.includes('□') && (!workbook || allow)
  return <div className="space-y-3">
    {record.outcome !== 'pending' && <StickerCard variant="soft" tone="mint" size="sm">
      <strong>{gradeNames[record.outcome]}{record.revised && ' · 已重新提交'}</strong>
      {record.corrected && <p className="whitespace-pre-wrap">家长核对文字　{record.corrected}</p>}
      {record.note && <p className="whitespace-pre-wrap">家长评语　{record.note}</p>}
    </StickerCard>}
    {pin && record.outcome === 'pending' && <>
      <p className="font-bold">核对识别文字</p>
      <TextArea size="3" aria-label="家长核对文字" rows={5} maxLength={1600} disabled={busy}
        placeholder="可直接对照笔迹批改，不必补齐所有文字。" value={corrected}
        onChange={event => { setCorrected(event.target.value); setHint(undefined) }} />
      <details>
        <summary className="cursor-pointer font-bold text-teal-800">请 AI 辅助批改</summary>
        <div className="space-y-2 py-2">
          <p className="text-sm">只将{record.source === 'picture' ? '原题图' : record.passage ? '阅读原文、题目、参考答案' : '题目、参考答案'}和核对后的文字发给智谱。每次占 1 次 AI 额度，结果仅供参考。</p>
          {workbook && <Button color="gray" variant="soft" aria-pressed={allow} disabled={busy}
            onClick={() => setAllow(!allow)}>{allow ? '取消本页授权' : '允许本页评阅'}</Button>}
          <Button variant="soft" disabled={busy || !canAssist} onClick={() => save(true)}>批改核对后的文字</Button>
          {hint && ('panels' in hint ? <Feedback value={hint} /> : <p>{hint.suggestion}</p>)}
        </div>
      </details>
      <div className="flex flex-wrap gap-2">
        {(['excellent','pass','revise'] as const).map(key => <Button key={key} color={key === 'revise' ? 'orange' : 'teal'}
          variant={grade === key ? 'solid' : 'soft'} aria-pressed={grade === key} disabled={busy} onClick={() => setGrade(key)}>
          {gradeNames[key]}
        </Button>)}
      </div>
      <TextArea aria-label="家长评语" placeholder="写给孩子的评语或订正建议" rows={3} disabled={busy}
        value={note} maxLength={800} onChange={e => setNote(e.target.value)} />
      <Button color="teal" disabled={!grade || busy} onClick={() => save()}>保存批改</Button>
    </>}
    {revision && <>
      <h4 className="font-bold">我的订正</h4>
      <SentenceBoard label="我的订正" allowRestart entry={{ paper, text: corrected }} disabled={busy}
        drawing={writing} onDrawing={setWriting} onChange={(marks, text) => {
          requestId.current = ''
          setPaper(marks)
          setCorrected(text)
        }} />
      <Button color="teal" disabled={busy || writing || !corrected.trim()} onClick={() => save()}>订正后重新提交</Button>
    </>}
    {busy && <p role="status">正在处理…</p>}
    {error && <p role="alert" className="text-red-800">{error}</p>}
  </div>
}

export function ParentReviews({ owner, source, questionKey, pin, onUpdated }: Props) {
  const [filter, setFilter] = useState(pin ? 'pending' : 'all')
  const [offset, setOffset] = useState(0)
  const [version, setVersion] = useState(0)
  const [page, setPage] = useState<Page>()
  const [record, setRecord] = useState<ParentRecord>()
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [notice, setNotice] = useState('')
  useEffect(() => {
    let live = true
    setError('')
    setPage(undefined)
    setRecord(undefined)
    void parentRequest<Page>(owner, { action: 'list', source, filter, offset, question_key: questionKey })
      .then(data => { if (live) setPage(data) }).catch(e => { if (live) setError(e.message) })
    return () => { live = false }
  }, [owner, source, filter, offset, version, questionKey])

  async function open(id: string) {
    setLoading(true)
    setError('')
    setNotice('')
    try { setRecord(await parentRequest<ParentRecord>(owner, { action: 'detail', id })) }
    catch (e) { setError(e instanceof Error ? e.message : '暂时无法读取。') }
    finally { setLoading(false) }
  }
  if (record) return <div className="space-y-3">
    <Button variant="soft" color="gray" onClick={() => setRecord(undefined)}>返回记录</Button>
    <Evidence record={record} owner={owner} parent={!!pin} />
    <Decision key={record.id} record={record} owner={owner} pin={pin} onSaved={() => {
      setRecord(undefined); setOffset(0); setVersion(v => v + 1)
      setNotice(pin ? '批改已保存。' : '订正稿已提交，等待家长批改。')
      onUpdated?.()
    }} />
  </div>
  return <div className="space-y-3">
    {pin && <div className="flex gap-2">
      {['pending','graded'].map(key => <Button key={key} color="teal" disabled={loading}
        variant={filter === key ? 'solid' : 'soft'} onClick={() => { setFilter(key); setOffset(0); setNotice('') }}>
        {key === 'pending' ? '待批题目' : '已判记录'}
      </Button>)}
    </div>}
    {notice && <p role="status">{notice}</p>}
    {error && <div role="alert">{error} <Button variant="soft" onClick={() => setVersion(v => v + 1)}>重试</Button></div>}
    {!page && !error && <p>正在读取批改记录…</p>}
    {page && !page.items.length && <p>当前没有记录。</p>}
    {page?.items.map(row => <StickerCard key={row.id} size="sm" className="flex flex-wrap items-center gap-3">
      <div className="min-w-40 flex-1">
        <h4 className="font-bold">{row.title}</h4>
        <p className="text-sm">{new Date(row.created_at).toLocaleString('zh-CN')} · {row.source === 'workbook' ? '练习册' : '专项练习'}</p>
      </div>
      <Badge color={row.outcome === 'pending' || row.outcome === 'revise' ? 'orange' : 'teal'}>{gradeNames[row.outcome]}</Badge>
      <Button color="teal" disabled={loading} onClick={() => open(row.id)}>
        {pin && row.outcome === 'pending' ? '批改' : '查看'}
      </Button>
    </StickerCard>)}
    {(offset > 0 || page?.more) && <div className="flex gap-2">
      <Button disabled={loading || !offset} onClick={() => setOffset(offset - 10)}>上一页</Button>
      <Button disabled={loading || !page?.more} onClick={() => setOffset(offset + 10)}>下一页</Button>
    </div>}
  </div>
}

export function StudentReviews(props: Omit<Props, 'pin'>) {
  return <AppDialog title="我的批改与订正" presentation="bottom-drawer" size="preview"
    trigger={<Button type="button" color="teal" variant="soft">批改与订正</Button>}>
    <div className="mx-auto max-w-3xl"><ParentReviews {...props} /></div>
  </AppDialog>
}
