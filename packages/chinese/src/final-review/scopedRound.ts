import { exerciseBank } from './exerciseBank'
import { resultOf, sourceId } from './sections'
import type { ReviewItem } from './types'
import type { useReviewProgress } from './useReviewProgress'

type Round = ReturnType<ReturnType<typeof useReviewProgress>['workbook']>

// 筛选只改变当前可见题目。提交时只删除本题，跳题也只轮换可见位置。
export function scopedRound(round: Round, keys: Set<string>, outside: ReviewItem[] = []): Round {
  const visible = (id: string) => keys.has(sourceId(id))
  const queue = round.queue.filter(visible)
  return {
    ...round, queue,
    async save(next, result = {}, skip = true, scored, move = false) {
      const [submitted] = Object.keys(result)
      if (submitted) {
        if (!keys.has(sourceId(submitted))) return false
        return round.save(round.queue.filter(id => sourceId(id) !== sourceId(submitted)), result, skip, scored)
      }
      if (move) {
        let at = 0
        return round.save(round.queue.map(id => visible(id) ? next[at++] : id), {}, skip, undefined, true)
      }
      const rest = round.queue.filter(id => !visible(id) && (!round.skip || !resultOf(id, round.results)))
      const queued = new Set(rest.map(sourceId))
      const missing = outside.filter(item => !queued.has(sourceId(item.id)) && !resultOf(item.id, round.results))
      return round.save([...next, ...rest, ...exerciseBank(missing).map(item => item.id)], {}, skip)
    },
  }
}
