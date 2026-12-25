import { Badge } from '@rosie/ui/themes'
import { elements, progressFor, resources, SpiritAvatar } from '@rosie/spirit-pets'
import type { SpiritState } from '@/hooks/useSpiritPets'
import { subjectNames } from '@/lib/spirit-pets'
import { profileFor } from './personal'

const clock = new Intl.DateTimeFormat('zh-CN', {
  timeZone: 'Asia/Shanghai', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit',
})

export function SpiritHistory({ state }: { state: SpiritState }) {
  if (!state.history.length) {
    return <p className="text-text-secondary py-5 text-center">第一次获得经验后，就能在这里回看灵宠的成长啦。</p>
  }

  return (
    <ol className="divide-border divide-y">
      {state.history.map(row => {
        const { pet, nick } = profileFor(state, row.pet)
        const before = progressFor(row.before)
        const after = progressFor(row.after)
        return (
          <li key={row.id} className="flex items-start gap-3 py-3">
            <SpiritAvatar id={row.pet} stage={after.stage} size={56} />
            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <strong className="wrap-anywhere">{nick}</strong>
                <Badge color="teal" size="2">+{row.gain} EXP</Badge>
              </div>
              <p className="flex flex-wrap gap-2 text-sm">
                {row.reason === 'restore' && !row.subject && <span>连续学习 · 恢复形态</span>}
                {row.reason === 'tomato' && <span>🍅 番茄 × {row.tomatoes}</span>}
                {row.subject && <span>{subjectNames[row.subject]} · {{
                  practice: '练习成长', restore: '形态恢复', correct: '首次订正', master: '独立掌握', challenge: '每日挑战', feed: '投喂', tomato: '专注',
                }[row.reason]}</span>}
                {elements.filter(key => row[key] > 0).map(key => (
                  <span key={key}>{resources[key].icon} {resources[key].label} × {row[key]}</span>
                ))}
              </p>
              {before.stage !== after.stage && (
                <p className="text-sm font-bold text-teal-800">
                  Lv.{before.stage} → Lv.{after.stage} · {pet.stages[after.stage - 1].name}
                </p>
              )}
              <p className="text-text-secondary flex flex-wrap justify-between gap-2 text-xs">
                <span>Lv.{after.stage} · {after.full ? '已满级' : `${after.xp}%`}</span>
                <time dateTime={row.at}>{clock.format(new Date(row.at))}</time>
              </p>
            </div>
          </li>
        )
      })}
    </ol>
  )
}
