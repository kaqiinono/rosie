import { useMemo, useRef, useState } from 'react'
import { AppDialog } from '@rosie/ui'
import { Button } from '@rosie/ui/themes'
import { ReviewPractice } from './ReviewPractice'
import { exerciseBank } from './exerciseBank'
import { chooseRound, sourceId } from './sections'
import type { ReviewItem } from './types'
import type { useReviewProgress } from './useReviewProgress'

export function useTrainingRound(items: ReviewItem[], progress: ReturnType<typeof useReviewProgress>, limit: number, historyPending: boolean) {
  const { results, ready, saving, error, save } = progress
  const [open, setOpen] = useState(false)
  const [replacement, setReplacement] = useState<string[] | null>(null)
  const [finished, setFinished] = useState(false)
  const returnFocus = useRef<HTMLElement | null>(null)
  // 历史题号继续有效。升级后的同一题按同一个知识点展示进度。
  const byId = useMemo(() => new Map([...items, ...exerciseBank(items)].map(item => [item.id, item])), [items])
  const queue = progress.queue.filter(id => byId.has(id))
  const active = byId.get(queue[0])
  const waiting = historyPending && progress.queue.some(id => id.startsWith('retry-'))
  const disabled = saving || !ready || waiting

  async function start(ids: string[]) {
    if (!ids.length || !await save(ids)) return
    setReplacement(null)
    setFinished(false)
    setOpen(true)
  }

  function resume() {
    returnFocus.current = document.activeElement as HTMLElement
    setOpen(true)
    setFinished(false)
  }

  function practice(list: ReviewItem[], mix = false) {
    practiceInOrder(chooseRound(list, results, limit, mix))
  }

  // 看图写话可逐题选练或按图册顺序练。与常规训练共用进度和换组确认。
  function practiceInOrder(list: ReviewItem[]) {
    if (disabled || !list.length) return
    returnFocus.current = document.activeElement as HTMLElement
    const ids = exerciseBank(list).map(item => item.id)
    if (queue.length && ids.join('|') !== queue.join('|')) setReplacement(ids)
    else if (queue.length) resume()
    else void start(ids)
  }

  const retry = <div role="alert" className="flex flex-wrap items-center gap-2 text-red-800">
    {error}
    <Button variant="soft" color="red" disabled={saving} onClick={() => {
      setOpen(false); setReplacement(null); progress.retry()
    }}>重新加载</Button>
  </div>

  const dialogs = <>
    <AppDialog title={finished ? '这组练完了' : '专项训练'} presentation="bottom-drawer"
      open={open} returnFocusRef={returnFocus} closeDisabled={saving} onOpenChange={setOpen}
      footer={<div className="flex flex-wrap items-center justify-between gap-2">
        {error ? retry : <span className="text-sm text-text-secondary">{saving ? '正在保存…' : '自评单独记录，不改手写成绩'}</span>}
        <Button disabled={saving} color="gray" variant="soft" onClick={() => setOpen(false)}>{finished ? '返回' : '稍后续练'}</Button>
      </div>}>
      {active ? <ReviewPractice key={active.id} item={active} saving={saving} remaining={queue.length}
        onMark={async result => {
          const id = sourceId(active.id)
          if (await save(queue.slice(1), { [id]: result }) && queue.length === 1) setFinished(true)
        }} /> : <p className="py-6 text-center">{finished ? '练习已保存。需要巩固的题可以在“错题重练”中找到。' : '本组题目已调整，请重新选择。'}</p>}
    </AppDialog>
    <AppDialog title="还有一组没练完" presentation="bottom-drawer" compactBottomDrawer
      open={!!replacement} returnFocusRef={returnFocus} closeDisabled={saving} onOpenChange={v => { if (!v) setReplacement(null) }}>
      <p>继续上次剩下的 {queue.length} 题，或换成新的一组。已完成的题保留记录。</p>
      <div className="my-4 flex flex-wrap gap-3">
        <Button disabled={saving} onClick={() => { setReplacement(null); setOpen(true) }}>继续上次</Button>
        <Button disabled={saving} color="orange" variant="soft" onClick={() => replacement && start(replacement)}>换成新的一组</Button>
      </div>
      {error && retry}
    </AppDialog>
  </>
  return {
    dialogs, resume, practice, practiceInOrder, disabled,
    remaining: waiting ? 0 : queue.length, activeStory: active?.story,
    alert: error && !open && !replacement ? retry : null,
  }
}
