import { useMemo, useRef, useState, type ReactNode } from 'react'
import { AppDialog } from '@rosie/ui'
import { Button } from '@rosie/ui/themes'
import { chineseSpecialPlanProgressStore } from '../special/plans'
import { FavoriteButton } from '../favorites/FavoriteButton'
import { reviewReward } from './reviewReward'
import { topics } from './types'
import { ReviewPractice } from './ReviewPractice'
import { exerciseBank } from './exerciseBank'
import { chooseRound, isPictureWriting, resultOf, sourceId } from './sections'
import type { ReviewItem } from './types'
import type { useReviewProgress } from './useReviewProgress'

type RoundOptions = {
  autoAdvance?: boolean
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
  historyPending: boolean, onSharedProgress?: () => void, { workbook, autoAdvance = true }: RoundOptions = {}) {
  const { results, ready, saving, error, save } = progress
  const [writingBusy, setWritingBusy] = useState(false)
  const [sentToParent, setSentToParent] = useState(false)
  const [open, setOpen] = useState(!!workbook)
  // 拼音在点提交时就结算。题单先推进，反馈仍停在原题，直到孩子主动继续。
  const [feedbackId, setFeedbackId] = useState<string>()
  const sharedProgressChanged = useRef(false)
  function close() {
    setFeedbackId(undefined)
    setOpen(false)
    workbook?.onClose()
    setSentToParent(false)
    if (sharedProgressChanged.current) {
      sharedProgressChanged.current = false
      onSharedProgress?.()
    }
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
    returnFocus.current = document.activeElement as HTMLElement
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

  const dialogs = <>
    <AppDialog title={finished ? '练习完成' : workbook ? workbook.title : active?.spelling ? '拼音拼写' : active && isPictureWriting(active) ? '看图写话' : '分项自测'} presentation="bottom-drawer"
      open={open} returnFocusRef={returnFocus} closeDisabled={saving || writingBusy} onOpenChange={value => value ? setOpen(true) : close()}
      footer={<div className="flex flex-wrap items-center justify-between gap-2">
        {error ? retry : <span className="text-sm text-text-secondary">
          {saving ? '正在保存…' : sentToParent ? '已交家长批改，待批不计错' : done ? '已保存本次进度' : submitted ? '已保存本题进度' : '提交后自动保存进度'}
        </span>}
        <Button disabled={saving || writingBusy} color="gray" variant="soft" onClick={close}>{done ? '返回' : '稍后续练'}</Button>
      </div>}>
      {active && <div className="mb-2 flex flex-wrap items-center justify-end gap-2">
        {workbook?.menu(active, saving || writingBusy || !!feedback)}
        <FavoriteButton question={{ book:'g2a', question_key:'review:' + active.id,
          category: active.story ? '看图写话' : topics[active.topic][0], title: active.title + ' · ' + active.prompt,
          payload:{ type:'review', item:active, ...reviewReward(active) } }} />
      </div>}
      {active ? <ReviewPractice autoAdvance={autoAdvance} key={active.id} owner={progress.userId} onWritingBusy={setWritingBusy} item={active} saving={saving} remaining={queue.length} completed={completed} draftKey={draftKey}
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
            clearDraft()
            setSentToParent(!!manual)
            if (manual) sharedProgressChanged.current = true
            if (!active.spelling && id.startsWith('word-')) {
              sharedProgressChanged.current = true
              chineseSpecialPlanProgressStore.invalidate(progress.userId)
            }
            if (!active.spelling && queue.length === 1) setFinished(true)
          }
        }} /> : <p className="py-6 text-center">{finished ? '练习已保存。需要巩固的题可以在“错题重练”中找到。' : workbook && !queue.length ? '本轮已练完，返回目录可以再练一轮。' : '题目已调整，请重新选择。'}</p>}
    </AppDialog>
    <AppDialog title={replacement?.repeat ? '这些题已经练过了' : '上次练习还没完成'} presentation="bottom-drawer" compactBottomDrawer
      open={!!replacement} returnFocusRef={returnFocus} closeDisabled={saving} onOpenChange={v => { if (!v) setReplacement(null) }}>
      {queue.length ? <p>上次还剩 {queue.length} 题。换题后会保留已练记录，清除当前题的草稿。</p> :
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
    dialogs, resume, practice, practiceInOrder, disabled, open: open || !!replacement,
    nextItem: byId.get(queue[0]), completed, total: completed + queue.length,
    remaining: waiting ? 0 : queue.length,
    alert: error && !open && !replacement ? retry : null,
  }
}
