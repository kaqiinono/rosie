import type { TomatoState } from './timerTypes'
import type { TomatoRewardList, TomatoStatsList, TomatoTaskList } from './TomatoLists'

export function mountTimer(root: HTMLElement, options: {
  initialState?: unknown
  isDemo: boolean
  onSave?: (state: TomatoState) => void
  notify: (title: string, body: string) => void
  requestNotification: () => Promise<boolean>
  renderTasks: (model: TomatoTaskList) => void
  renderRewards: (model: TomatoRewardList) => void
  renderStats: (model: TomatoStatsList) => void
}): () => void
