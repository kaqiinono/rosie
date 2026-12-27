'use client'

import { useMemo, useRef, useState, type ChangeEvent } from 'react'
import { Button, SegmentedControl, TextArea } from '@rosie/ui/themes'
import { sendToParent } from './ParentReviews'
import { HandwritingPaper } from './HandwritingPaper'
import SentenceBoard from './SentenceBoard'
import { paperFromText, paperImage, paperText, type PaperMark } from './compositionPaper'
import { Feedback, WritingPhoto } from './WorkMedia'
import { pictureRequest, preparePhoto, reviewWork } from './pictureClient'
import type { PictureFeedback, PictureWork, WritingStory } from './picture-writing'
import type { useReviewDraft } from './useReviewDraft'

type Props = {
  owner?: string
  story?: WritingStory
  readingKey?: string
  onSubmitted: () => void
  editor: ReturnType<typeof useReviewDraft>
  locked: boolean
  onBusy?: (value: boolean) => void
  onReveal: () => void
}

export function PictureEditor({ owner, story, readingKey, editor, locked, onBusy, onReveal, onSubmitted }: Props) {
  const camera = useRef<HTMLInputElement>(null)
  const album = useRef<HTMLInputElement>(null)
  const { draft, update } = editor
  const { photo, text = '', archived } = draft
  const [mode, setMode] = useState<string>(() => {
    if (story && photo && !draft.paper) return 'photo'
    if (draft.inputMode) return draft.inputMode
    return story ? 'paper' : 'board'
  })
  const marks = useMemo(() => draft.paper ?? paperFromText(text), [draft.paper, text])
  const hasInk = marks.some(mark => !!mark.ink)
  const reading = mode !== 'photo' && marks.some(mark => !mark.char && (mode === 'paper' || !mark.choices))
  const [writing, setWriting] = useState(false)
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [feedback, setFeedback] = useState<PictureFeedback | null>(null)
  const [transcript, setTranscript] = useState('')
  const [discard, setDiscard] = useState(false)
  const feedbackRef = useRef<HTMLDivElement>(null)
  const waiting = reading || writing || !!busy
  const hasWork = !!(text.trim() || photo)
  const needsSave = !!story && !!owner && hasWork && !archived
  const canReview = !!story && !!text.trim() && !text.includes('□') && !feedback

  function edit(change: { photo?: string; text?: string; paper?: PaperMark[] }) {
    if (change.text !== undefined && !change.paper && draft.paper) {
      change.paper = paperFromText(change.text, draft.paper)
    }
    update({
      ...change, inputMode: mode === 'board' ? 'board' : 'paper',
      workId: undefined, parentId: undefined, archived: false,
    })
    setFeedback(null)
    setTranscript('')
    setError('')
    setDiscard(false)
  }

  async function run(label: string, task: () => Promise<void>) {
    if (busy) return
    setError('')
    setDiscard(false)
    setBusy(label)
    onBusy?.(true)
    try { await task() }
    catch (e) { setError(e instanceof Error ? e.message : '没有成功，请再试一次。') }
    finally { setBusy(''); onBusy?.(false) }
  }

  function choose(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (file) void run('正在处理照片…', async () => edit({ photo: await preparePhoto(file) }))
  }

  function recognize() {
    if (!owner || !photo) return
    void run('正在识别手写文字…', async () => {
      const result = await pictureRequest<{ text: string }>(owner, { action: 'transcribe', image: photo })
      if (!result.text) throw new Error('没看清文字。请在光线好的地方拍清正文，也可以直接输入。')
      setTranscript(result.text)
    })
  }

  function submitToParent() {
    if (!owner || writing || busy || !hasWork || (!story && !readingKey)) return
    void run('正在提交原稿…', async () => {
      // The last square may still be in progress. Keep its ink even when OCR has no result.
      const id = draft.parentId ?? draft.workId ?? crypto.randomUUID()
      update({ parentId: id })
      let workId: string | undefined
      if (story && (photo || (archived && hasInk))) {
        workId = id
        if (!archived) await pictureRequest(owner, {
          action: 'save', id: workId, story: story.slug, answer: text, image: photo,
        })
      }
      await sendToParent(owner, id, {
        source: story ? 'picture' : 'reading', question_key: story?.slug ?? readingKey!,
        answer: text, evidence: { paper: hasInk ? marks : undefined }, work_id: workId,
      })
      await onSubmitted()
    })
  }

  function submit(review: boolean) {
    if (!story || !owner || waiting) return
    void run(archived ? '正在批改…' : '正在保存作品…', async () => {
      const id = draft.workId ?? crypto.randomUUID()
      if (!archived) {
        if (!draft.workId) update({ workId: id })
        const saved = await pictureRequest<PictureWork>(owner, {
          action: 'save', id, story: story.slug, answer: text,
          image: photo ?? (hasInk ? paperImage(marks) : undefined),
        })
        update({ workId: saved.id, archived: true })
        setFeedback(saved.feedback)
      }
      if (review) {
        setBusy('正在逐幅看图，批改写话…')
        setFeedback((await reviewWork(owner, id)).feedback)
        requestAnimationFrame(() => feedbackRef.current?.scrollIntoView?.({ block: 'nearest' }))
      } else onReveal()
    })
  }

  return <div className="space-y-3">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h4 className="font-black">{story ? '我的写话' : '我的阅读答案'}</h4>
      {archived && <span className="text-sm font-bold text-teal-800">已保存到我的作品</span>}
    </div>
    {!locked && <SegmentedControl.Root aria-label="作答方式" value={mode} onValueChange={setMode}
      disabled={writing || !!busy || !!transcript}>
      <SegmentedControl.Item value="board">写字板 / 打字</SegmentedControl.Item>
      <SegmentedControl.Item value="paper">作文格</SegmentedControl.Item>
      {story && <SegmentedControl.Item value="photo">拍照上传</SegmentedControl.Item>}
    </SegmentedControl.Root>}
    {mode === 'board' && <SentenceBoard label={story ? '我的写话' : '我的阅读答案'}
      entry={{ paper: marks }} paragraphs={!!story} disabled={!!busy} locked={locked}
      drawing={writing} onDrawing={setWriting} onChange={(paper, text) => edit({ paper, text })} />}
    {mode === 'paper' && <HandwritingPaper marks={marks} disabled={locked || !!busy} locked={locked} onWriting={setWriting}
      onChange={paper => edit({ paper, text: paperText(paper) })} />}
    {!locked && mode === 'photo' && <>
      <p className="text-sm leading-6 text-text-secondary">只拍正文，避开姓名和人脸。可以识别照片里的文字，也可以直接输入。</p>
      <input ref={camera} type="file" accept="image/*" capture="environment" hidden onChange={choose} />
      <input ref={album} type="file" accept="image/*" hidden onChange={choose} />
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="soft" color="teal" disabled={!!busy} onClick={() => camera.current?.click()}>
          {photo ? '重新拍照' : '打开相机'}
        </Button>
        <Button type="button" variant="soft" color="teal" disabled={!!busy} onClick={() => album.current?.click()}>从相册选择</Button>
        {photo && <Button type="button" color="red" variant="ghost" disabled={!!busy}
          onClick={() => edit({ photo: undefined })}>移除照片</Button>}
      </div>
    </>}
    {photo && <WritingPhoto src={photo} />}
    {!locked && mode === 'photo' && owner && photo && <div className="space-y-2">
      <p className="text-sm text-text-secondary">识别会把这张照片发给智谱，使用 1 次 AI 额度。请核对后再批改，也可以只保存照片。</p>
      {!transcript ? <Button color="teal" variant="soft" disabled={!!busy} onClick={recognize}>识别手写文字</Button> : <>
        <p className="font-bold">核对识别结果，□ 表示没看清的字</p>
        <TextArea aria-label="核对识别结果" size="3" rows={6} maxLength={1600}
          value={transcript} onChange={event => setTranscript(event.target.value)} />
        <div className="flex flex-wrap gap-2">
          <Button color="teal" disabled={!transcript.trim()} onClick={() => edit({ text: transcript })}>
            {text.trim() ? '确认替换下方文字' : '确认用这段文字'}
          </Button>
          <Button color="gray" variant="soft" onClick={() => setTranscript('')}>取消</Button>
        </div>
      </>}
    </div>}
    {mode === 'photo' && (!locked || text) && <TextArea size="3" rows={7} maxLength={1600} aria-label={story ? "我的写话" : "我的阅读答案"}
      placeholder={story ? "在这里写，或拍照后识别手写文字。" : "写下你的回答。"} readOnly={locked || !!busy || !!transcript}
      value={text} onChange={event => edit({ text: event.target.value })} />}
    {feedback && <div ref={feedbackRef} aria-live="polite"><Feedback value={feedback} /></div>}
    {busy && <p role="status" className="font-bold text-teal-800">{busy}</p>}
    {error && <p role="alert" className="text-red-800">{error}</p>}
    {!locked && !transcript && <>
      {story && <p className="text-sm leading-6 text-text-secondary">写完再读一读，四幅图里的事都写清楚了吗？</p>}
      {owner && hasWork && <div className="space-y-2">
        <Button size="3" color="teal" disabled={writing || !!busy} onClick={submitToParent}>提交家长批改</Button>
        <p className="text-sm text-text-secondary">不用等识别。提交原稿后可继续练习，待批不计错。{photo && '照片会保存到家庭共享百度网盘。'}</p>
      </div>}
      {needsSave && <p className="text-sm text-text-secondary">{!editor.failed && '草稿暂存在本机。'}保存后可在“我的作品”回看。{(photo || hasInk) && (photo ? '已选照片会随文字保存到家庭共享百度网盘，网盘持有人也能查看。' : '手写原稿会随文字保存到家庭共享百度网盘，网盘持有人也能查看。')}</p>}
      {story && owner && (canReview || reading) && <p className="text-sm text-text-secondary">批改会把原题图和上面的文字发给智谱，使用 1 次 AI 额度。</p>}
      {story && !reading && text.includes('□') && <p className="text-sm text-orange-800">请把 □ 改成原来的字，再请 AI 批改。</p>}
      <div className="flex flex-wrap gap-2">
        {story && owner && (canReview || reading) && <Button size="3" color="teal" disabled={waiting} onClick={() => submit(true)}>
          {archived ? 'AI 批改' : '保存并请 AI 批改'}
        </Button>}
        <Button size="3" color="orange" disabled={waiting} onClick={() => needsSave ? submit(false) : onReveal()}>
          {!story ? '对照参考答案' : needsSave ? '保存作品，看范文' : '写好了，看范文'}
        </Button>
        {needsSave && <Button color="gray" variant="ghost" disabled={waiting}
          onClick={() => setDiscard(true)}>只看范文</Button>}
      </div>
      {discard && <div className="space-y-2">
        <p>这次不保存作品，完成自评后会清除本题草稿。</p>
        <Button color="orange" variant="soft" disabled={waiting} onClick={onReveal}>不保存，继续</Button>
      </div>}
    </>}
  </div>
}
