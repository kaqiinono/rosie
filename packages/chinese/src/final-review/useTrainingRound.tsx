import { useMemo, useRef, useState, type ReactNode } from 'react'
import { AppDialog, PracticeCompanion, PracticeScore, StickerCard } from '@rosie/ui'
import { practiceCounts, recordReview, type ReviewLog } from '../practiceResults'
import { Button } from '@rosie/ui/themes'
import { chineseSpecialPlanProgressStore } from '../special/plans'
import { FavoriteButton } from '../favorites/FavoriteButton'
import { RetryActions } from '../RetryActions'
import { reviewReward } from './reviewReward'
import { topics } from './types'
import { ReviewPractice } from './ReviewPractice'
import { exerciseBank } from './exerciseBank'
import { chooseRound, isPictureWriting, needsRetry, resultOf, sectionOf, sourceId } from './sections'
import type { ReviewItem } from './types'
import type { useReviewProgress } from './useReviewProgress'

type RoundOptions = {
  autoAdvance?: boolean
  retryItems?: ReviewItem[]
  onRetry?: (list: ReviewItem[]) => void
  workbook?: {
    title: string
    trigger: HTMLElement | null
    onClose: () => void
    menu: (active: ReviewItem, disabled: boolean) => ReactNode
    completed: number
  }
}

type RoundProgress = ReturnType<ReturnType<typeof useReviewProgress>['workbook']>

export function useTrainingRound(items: ReviewItem[], progress: RoundProgress,
  historyPending: boolean, onSharedProgress?: () => void, { workbook, autoAdvance = true, retryItems, onRetry }: RoundOptions = {}) {
  const { results, ready, saving, error, save } = progress
  const [writingBusy, setWritingBusy] = useState(false)
  const [sentToParent, setSentToParent] = useState(false)
  const [open, setOpen] = useState(!!workbook)
  // 拼音在点提交时就结算。题单先推进，反馈仍停在原题，直到孩子主动继续。
  const [feedbackId, setFeedbackId] = useState<string>()
  const [log, setLog] = useState<ReviewLog>()
  const sharedProgressChanged = useRef(false)
  function close() {
    setFeedbackId(undefined)
    setOpen(false)
    setSentToParent(false)
    if (sharedProgressChanged.current) {
      sharedProgressChanged.current = false
      onSharedProgress?.()
    }
    workbook?.onClose()
  }
  const [replacement, setReplacement] = useState<{ ids: string[]; skip: boolean; repeat?: boolean } | null>(null)
  const [finished, setFinished] = useState(false)
  const returnFocus = useRef<HTMLElement | null>(workbook?.trigger ?? null)
  // 历史题号继续有效。升级后的同一题按同一个知识点展示进度。
  const byId = useMemo(() => new Map([...items, ...exerciseBank(items)].map(item => [item.id, item])), [items])
  const queue = progress.queue.filter(id => byId.has(id) && (!progress.skip || !resultOf(id, results)))
  const feedback = feedbackId ? byId.get(feedbackId) : undefined
  const active = feedback ?? byId.get(queue[0])
  const submitted = !!feedback && !progress.queue.includes(feedback.id)
  const done = finished || (submitted && !queue.length)
  // 旧轮次可能已完成被移除的双图题，显示总量不超过当前原卷题数。
  const completed = workbook ? workbook.completed : progress.pictureOnly
    ? Math.min(progress.completed ?? 0, Math.max(0, items.length - queue.length))
    : progress.completed ?? 0
  const waiting = historyPending && (progress.skip || progress.queue.some(id => id.startsWith('retry-')))
  const disabled = saving || !ready || historyPending
  const draftKey = active && progress.userId
    ? ['rosie:chinese:review-draft', progress.userId, progress.pictureOnly ? 'picture' : 'training', progress.run, active.id].join(':')
    : undefined

  function clearDraft() {
    if (!draftKey) return
    try {
      localStorage.removeItem(draftKey)
      if (active?.story) localStorage.removeItem(draftKey + ':photo')
    } catch { /* Storage may be disabled. */ }
  }

  async function start(ids: string[], skip: boolean) {
    if (!ids.length) return
    const saved = skip ? await save(ids) : await save(ids, {}, false)
    if (!saved) return
    clearDraft()
    setReplacement(null)
    setFeedbackId(undefined)
    setSentToParent(false)
    setFinished(false)
    setOpen(true)
  }

  function resume() {
    returnFocus.current = document.activeElement as HTMLElement
    setOpen(true)
    setFinished(false)
  }

  function practice(list: ReviewItem[], mix = false, skip = true) {
    if (disabled || !list.length) return
    const pool = skip ? list.filter(item => !resultOf(item.id, results)) : list
    if (!pool.length) {
      returnFocus.current = document.activeElement as HTMLElement
      setReplacement({ ids: exerciseBank(chooseRound(list, results, mix)).map(item => item.id), skip: false, repeat: true })
      return
    }
    practiceInOrder(chooseRound(pool, results, mix), skip)
  }

  function practiceInOrder(list: ReviewItem[], skip = true) {
    if (disabled || !list.length) return
    if (!open) returnFocus.current = document.activeElement as HTMLElement
    const ids = exerciseBank(list).map(item => item.id)
    if (queue.length && (ids.join('|') !== queue.join('|') || (!progress.pictureOnly && progress.skip !== skip))) {
      setReplacement({ ids, skip })
    } else if (queue.length) resume()
    else void start(ids, skip)
  }

  const retry = <div role="alert" className="flex flex-wrap items-center gap-2 text-red-800">
    {error}
    <Button variant="soft" color="red" disabled={saving} onClick={() => {
      close(); setReplacement(null); progress.retry()
    }}>重新加载</Button>
  </div>

  const entries = log?.key === progress.logKey && log.run === progress.run && open && done
    ? Object.entries(log.marks).filter(([id]) => byId.has(id)) : []
  const counts = practiceCounts(entries.map(([, value]) => value))
  const missed = entries.filter(([, value]) => value === 'wrong' || value === 'weak')
  const missedIds = new Set(missed.map(([id]) => sourceId(id)))
  // 续练可能来自旧的自定义题单，按实际答过的专项取全册错题，不使用新页面默认勾选的专项。
  const answeredSections = new Set(entries.map(([id]) => sectionOf(byId.get(id)!.topic)))
  const allMissed = retryItems ?? (entries.length ? items.filter(item =>
    answeredSections.has(sectionOf(item.topic)) && needsRetry(item, results)) : [])
  const summary = entries.length > 0 && <StickerCard tone="mint" variant="soft" className="mx-auto max-w-xl space-y-3 text-center">
    <h3 className="text-lg font-black">本轮作答 {entries.length} 题</h3>
    <PracticeScore {...counts} />
    {(counts.self > 0 || counts.weak > 0) && <p className="text-sm font-bold">
      自评会了 {counts.self} 题 · 再练练 {counts.weak} 题
    </p>}
    {counts.pending > 0 && <p className="text-sm">已交家长批改，待批不计错。</p>}
    {entries.length < completed && <p className="text-sm text-text-secondary">仅统计本机记录的本轮作答，其他已练题不计入。</p>}
    {missed.length > 0 && <details className="text-left">
      <summary className="cursor-pointer py-2 font-bold">查看需要巩固的 {missed.length} 题</summary>
      <ul className="divide-y divide-kid-line">{missed.map(([id, value]) => {
        const item = byId.get(id)!
        return <li key={id} className="py-2 text-sm">
          <strong>{value === 'wrong' ? '答错' : '再练练'} · {item.title}</strong>
          <p>{item.prompt}</p>
          {item.answer && <p className="whitespace-pre-line font-bold text-teal-800">参考答案 · {item.answer}</p>}
        </li>
      })}</ul>
    </details>}
    <RetryActions current={items.filter(item => missedIds.has(sourceId(item.id)))}
      all={allMissed} disabled={disabled || writingBusy} onRetry={onRetry ?? (list => practiceInOrder(list, false))} />
  </StickerCard>

  const dialogs = <>
    <AppDialog title={finished ? '练习完成' : workbook ? workbook.title : active?.spelling ? '拼音拼写' : active && isPictureWriting(active) ? '看图写话' : '分项自测'} presentation="bottom-drawer"
      open={open} returnFocusRef={returnFocus} closeDisabled={saving || writingBusy} onOpenChange={value => value ? setOpen(true) : close()}
      footer={<div className="flex flex-wrap items-center justify-between gap-2">
        {error ? retry : <span className="text-sm text-text-secondary">
          {saving ? '正在保存…' : sentToParent ? '已交家长批改，待批不计错' : done ? '已保存本次进度' : submitted ? '已保存本题进度' : '提交后自动保存进度'}
        </span>}
        <Button disabled={saving || writingBusy} color="gray" variant="soft" onClick={close}>{done ? '返回' : '稍后续练'}</Button>
      </div>}>
      {open && <PracticeCompanion key={progress.run} subject="chinese" track="review" compact silent={writingBusy} />}
      {summary}
      {active && <div className="mb-2 flex flex-wrap items-center justify-end gap-2">
        {workbook?.menu(active, saving || writingBusy || !!feedback)}
        <FavoriteButton question={{ book:'g2a', question_key:'review:' + active.id,
          category: active.story ? '看图写话' : topics[active.topic][0], title: active.title + ' · ' + active.prompt,
          payload:{ type:'review', item:active, ...reviewReward(active) } }} />
      </div>}
      {active ? <ReviewPractice autoAdvance={autoAdvance} key={progress.run + '-' + active.id} owner={progress.userId} onWritingBusy={setWritingBusy} item={active} saving={saving} remaining={queue.length} completed={completed} draftKey={draftKey}
        onContinue={submitted ? () => {
          setFeedbackId(undefined)
          if (!queue.length) setFinished(true)
        } : undefined}
        onMark={async (result, manual, attempted) => {
          if (submitted) return
          if (active.spelling) setFeedbackId(active.id)
          const id = sourceId(active.id)
          const scored = result === 'correct' || (result === 'self' && attempted && !manual &&
            !active.story && active.topic !== 'reading')
          if (await save(queue.slice(1), { [id]: result }, progress.skip, scored ? active : undefined)) {
            setLog(recordReview(progress.logKey, progress.run, active.id, manual ? 'pending' : result, log))
            clearDraft()
            setSentToParent(!!manual)
            if (manual) sharedProgressChanged.current = true
            if (!active.spelling && id.startsWith('word-')) {
              sharedProgressChanged.current = true
              chineseSpecialPlanProgressStore.invalidate(progress.userId)
            }
            if (!active.spelling && queue.length === 1) setFinished(true)
          }
        }} /> : !summary && <p className="py-6 text-center">{finished || (workbook && !queue.length)
          ? '本轮已练完，进度已保存。' : '题目已调整，请重新选择。'}</p>}
    </AppDialog>
    <AppDialog title={replacement?.repeat ? '这些题已经练过了' : '上次练习还没完成'} presentation="bottom-drawer" compactBottomDrawer
      open={!!replacement} returnFocusRef={returnFocus} closeDisabled={saving} onOpenChange={v => { if (!v) setReplacement(null) }}>
      {queue.length ? <p>上次还剩 {queue.length} 题。{retryItems && '只更换加练题单，正练进度保留。'}换题后会保留已练记录，清除当前题的草稿。</p> :
        <p>所选题目都已完成，可以再练一次。</p>}
      <div className="my-4 flex flex-wrap gap-3">
        <Button disabled={saving} color="orange" onClick={() => replacement && start(replacement.ids, replacement.skip)}>
          {replacement?.repeat ? '再练一次' : '按新范围开始'}
        </Button>
        <Button disabled={saving} color="gray" variant="soft" onClick={() => setReplacement(null)}>取消</Button>
      </div>
      {error && retry}
    </AppDialog>
  </>
  return {
    dialogs, close, resume, practice, practiceInOrder, disabled, open: open || !!replacement,
    nextItem: byId.get(queue[0]), completed, total: completed + queue.length,
    remaining: waiting ? 0 : queue.length,
    alert: error && !open && !replacement ? retry : null,
  }
}
