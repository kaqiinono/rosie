import { businessDate } from '@rosie/core/calendar'
import { StickerCard } from '@rosie/ui'
import { Badge, Button } from '@rosie/ui/themes'
import { approaches, genres, supports, traits, type Genre, type WorkSummary } from '../types'
import { isDelayed, nextApproach } from './approach'

export default function IndependenceReport({ works, onOpen }: {
  works: WorkSummary[]
  onOpen: (id: string) => void
}) {
  const recorded = works.filter(work => work.finished && work.approach)
  const exercises = works.filter(work => work.finished && work.task_key.startsWith('ws-focus-'))
  const groups = [...Object.keys(genres) as Genre[], null].map(genre => ({
    genre, entries: recorded.filter(item => item.genre === genre),
  })).filter(group => group.entries.length)
  return (
    <StickerCard as="section" className="space-y-3">
      <h2 className="text-lg font-black">我是怎样写出来的？</h2>
      <p className="text-text-secondary text-sm leading-6">
        L1 到 L5 记录写作时选择的方式。想看提示就打开，随时可以换一种写法。这里只看已经收录、有记录的作品。
      </p>
      <div className="flex flex-wrap gap-2">
        {Object.entries(approaches).map(([level, label]) => (
          <Badge key={level} size="2" radius="full" color="green">
            L{level} {label} · {recorded.filter(item => item.approach === Number(level)).length} 篇
          </Badge>
        ))}
      </div>
      {!recorded.length && <p className="text-sm">从课堂选一篇跟着写，或去「创作」自己出题。</p>}
      <div className="divide-kid-line divide-y">
        {groups.map(({ genre, entries }) => {
          const later = entries.filter(work => isDelayed(work.task_key))
          const next = genre && entries.some(work => work.approach !== 5) ? nextApproach(genre, entries) : null
          return (
            <details key={genre ?? 'open'}>
              <summary className="cursor-pointer py-3 font-bold">
                {genre ? genres[genre] : '不限文体'} · {entries.length} 篇
                <span className="text-text-secondary ml-2 text-sm font-normal">
                  {later.length > 0 && '隔几天换题写 ' + later.length + ' 篇 · '}
                  自选题 {entries.filter(work => work.approach === 5).length} 篇
                </span>
              </summary>
              {next && <p className="text-sm text-emerald-900">下次跟写建议 · L{next} {approaches[next]}</p>}
              {entries.map(work => (
                <div key={work.id} className="flex items-center justify-between gap-3 py-2">
                  <div className="min-w-0 space-y-1">
                    <p className="text-text-secondary text-xs">
                      {businessDate(work.updated_at)} · L{work.approach}
                      {work.task_grade && ' · G' + work.task_grade}
                      {isDelayed(work.task_key) && ' · 换新题'}
                    </p>
                    <p className="font-bold wrap-anywhere">{work.title}</p>
                    <p className="text-sm">
                      {work.support.length ? '看过' + work.support.map(key => supports[key]).join('、') : '未打开提示'}
                      {work.practiceFocus && ' · 想练' + traits[work.practiceFocus]}
                    </p>
                  </div>
                  <Button className="shrink-0" variant="soft" color="green" onClick={() => onOpen(work.id)}>读作品</Button>
                </div>
              ))}
            </details>
          )
        })}
      </div>
      {exercises.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm font-bold">已收录 {exercises.length} 篇专项练习</p>
          <Button variant="soft" color="violet" onClick={() => onOpen(exercises[0].id)}>读最近一次</Button>
        </div>
      )}
    </StickerCard>
  )
}
