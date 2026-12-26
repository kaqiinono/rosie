import { LearningIcon, StickerCard } from '@rosie/ui'
import { Badge, Progress } from '@rosie/ui/themes'
import { asStage, type Spirit } from './catalog'
import { diets, learningProgress, progressFor, resources, standardReward, type PetId, type Portions } from './growth'
import { SpiritAvatar } from './SpiritAvatar'

type ProgressProps = {
  pet: Spirit
  total: number | null
  points?: number
  lost?: number
  recovery?: number
  notice?: string
  invitation?: string
  showNextArt?: boolean
}

export function SpiritProgress({ pet, total, points, lost, recovery, notice, invitation, showNextArt }: ProgressProps) {
  const progress = progressFor(total ?? 0)
  const meter = learningProgress(total ?? 0, points, lost, recovery)
  return (
    <div className="grid gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Badge size="3" color="amber" radius="full">
          <LearningIcon name="crown" size={18} />
          {total === null ? '待领养' : `Lv.${progress.stage}`}
        </Badge>
        <span className="text-text-secondary text-sm font-bold">
          {total !== null && meter.text}
        </span>
      </div>
      <Progress size="3" color="amber" value={meter.percent} aria-label={`${pet.nick}当前经验`} />
      {notice && <div role="status" className="text-sm font-bold text-teal-800">{notice}</div>}
      {total === null ? (
        <p className="text-text-secondary text-sm leading-6">{invitation}</p>
      ) : (
        <StickerCard variant="soft" tone="paper" size="sm" className="flex items-center gap-3">
          {showNextArt && <SpiritAvatar id={pet.id} stage={asStage(Math.min(8, progress.stage + 1))} size={60} />}
          <div>
            <p className="text-text-secondary text-sm">
              {meter.tip}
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
        <span>{primary ? '四科奖励' : '学习奖励'}</span>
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
        {primary ? bells.length === 4 ? '四枚星铃都亮了！' : '白泽直接分享青龙实际经验的 25%，其他三科的分享每天最多 15 点。'
          : diets[id].map(key => {
            const item = resources[key]
            if (key === 'cloud') return '每天前 40 朵云每朵加 1 点经验，之后每朵加 0.5 点。云朵全部保留。'
            if (key === 'star') return `每 ${resources.star.xpStep} 颗星星积累 1 点基础经验，不扣星星。`
            if (key === 'moon') return `每 ${standardReward.moon / 10} 个月亮积累 1 点基础经验，不扣月亮。`
            return `练习获得 ${standardReward[key]} 个${item.label}可积累 10 点基础经验，不扣余额`
          })}
      </p>
    </div>
  )
}
