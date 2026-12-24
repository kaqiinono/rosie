import { LearningIcon, StickerCard } from '@rosie/ui'
import { Badge, Progress } from '@rosie/ui/themes'
import { asStage, type Spirit } from './catalog'
import { diets, progressFor, resources, type PetId, type Portions } from './growth'
import { SpiritAvatar } from './SpiritAvatar'

type ProgressProps = {
  pet: Spirit
  total: number | null
  notice?: string
  invitation?: string
  showNextArt?: boolean
}

export function SpiritProgress({ pet, total, notice, invitation, showNextArt }: ProgressProps) {
  const progress = progressFor(total ?? 0)
  return (
    <div className="grid gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Badge size="3" color="amber" radius="full">
          <LearningIcon name="crown" size={18} />
          {total === null ? '待领养' : `Lv.${progress.stage}`}
        </Badge>
        <span className="text-text-secondary text-sm font-bold">
          {progress.full ? '守护神 · 已满级' : <>经验 <strong className="text-text-primary text-xl tabular-nums">{progress.xp}</strong> / 100</>}
        </span>
      </div>
      <Progress size="3" color="amber" value={progress.xp} aria-label={`${pet.nick}当前经验`} />
      {notice && <div role="status" className="text-sm font-bold text-teal-800">{notice}</div>}
      {total === null ? (
        <p className="text-text-secondary text-sm leading-6">{invitation}</p>
      ) : (
        <StickerCard variant="soft" tone="paper" size="sm" className="flex items-center gap-3">
          {showNextArt && <SpiritAvatar id={pet.id} stage={asStage(Math.min(8, progress.stage + 1))} size={60} />}
          <div>
            <p className="text-text-secondary text-sm">
              {progress.full ? '八个形态已全部解锁' : `再得 ${progress.remaining} 点经验就能解锁`}
            </p>
            <p className="text-lg font-bold">{pet.stages[progress.stage]?.name ?? '八阶守护神'}</p>
          </div>
        </StickerCard>
      )}
    </div>
  )
}

export function SpiritResources({ id, wallet, bells = [] }: {
  id: PetId
  wallet: Portions
  bells?: readonly string[]
}) {
  const primary = id === 'baize'
  return (
    <div className="grid gap-2">
      <div className="flex flex-wrap items-center justify-between gap-1 text-sm font-bold">
        <span>{primary ? '四元素培养' : '培养所需'}</span>
        {primary && <span className="text-teal-800">星铃 {bells.length}/4</span>}
      </div>
      <div className="flex flex-wrap gap-2">
        {diets[id].map(key => {
          const item = resources[key]
          const lit = primary && bells.includes(key)
          return (
            <Badge key={key} size="3" radius="full" color={lit ? 'amber' : 'gray'}
              aria-label={`${item.label}${wallet[key]}个${lit ? '，星铃已点亮' : ''}`}>
              {item.icon} {wallet[key]}{lit && ' ✓'}
            </Badge>
          )
        })}
      </div>
      <p className="text-text-secondary text-sm">
        {primary ? bells.length === 4 ? '四枚星铃都亮了！' : '每喂一种新元素，就能点亮一枚星铃。'
          : diets[id].map(key => {
            const item = resources[key]
            return `${item.step} 个${item.label}换 ${item.xp} 点经验`
          })}
      </p>
    </div>
  )
}
