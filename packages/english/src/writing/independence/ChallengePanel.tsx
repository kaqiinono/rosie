import { StickerCard } from '@rosie/ui'
import { Badge, Button } from '@rosie/ui/themes'
import { genres, type Grade, type WorkSummary, type WritingTask } from '../types'
import { challengeList } from './challenges'

interface Actions {
  onWrite: (task: WritingTask) => void
  onOpen: (id: string) => void
}

export function ChallengeActions({ item, onWrite, onOpen, allowRewrite = false }: Actions & {
  item: ReturnType<typeof challengeList>[number]
  allowRewrite?: boolean
}) {
  const { task, genre, draft, first, rewrites } = item
  const label = draft ? (first ? '继续重写' : '继续挑战') : first ? '重写同题' : '打开题目'
  return (
    <>
      {rewrites.length > 0 && <Badge color="violet">重写已收录 {rewrites.length} 篇</Badge>}
      {first && <Button variant="soft" color="gray" onClick={() => onOpen(first.id)}>读首篇</Button>}
      {rewrites.length > 0 && (
        <Button variant="soft" color="gray" onClick={() => onOpen(rewrites[0].id)}>读最近的重写</Button>
      )}
      {(draft || !first || allowRewrite) && (
        <Button color="green" variant={draft || !first ? 'solid' : 'soft'}
          aria-label={genres[genre] + ' · ' + label}
          onClick={() => draft ? onOpen(draft.id) : onWrite(task)}>
          {label}
        </Button>
      )}
    </>
  )
}

export default function ChallengePanel({ grade, works, onWrite, onOpen }: Actions & {
  grade: Grade; works: WorkSummary[]
}) {
  const all = challengeList(grade, works)
  return (
    <StickerCard as="section" tone="paper" className="space-y-3">
      <h2 className="text-lg font-black">G{grade} · 独立挑战 · 已收录 {all.filter(item => item.first).length} / {all.length} 种文体</h2>
      <p className="text-sm leading-6">选一种文体，打开后再看题目。只有题目和必读材料，没有范文、提示或 AI 教练。可以保存草稿，第一次收录和重写会分开记。</p>
      <div className="divide-kid-line divide-y">
        {all.map(item => (
          <div key={item.task.id} className="flex flex-wrap items-center gap-2 py-3">
            <strong className="mr-auto">{genres[item.genre]}</strong>
            <ChallengeActions item={item} onOpen={onOpen} onWrite={onWrite} allowRewrite />
          </div>
        ))}
      </div>
    </StickerCard>
  )
}
