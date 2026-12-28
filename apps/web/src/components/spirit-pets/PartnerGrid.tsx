'use client'

import { StickerCard } from '@rosie/ui'
import { Badge, Button, Progress } from '@rosie/ui/themes'
import { ids, SpiritSprite, type PetId } from '@rosie/spirit-pets'
import type { SpiritState } from '@/lib/spirit-pets'
import { invitations, profileFor } from './personal'

const tones = { baize: 'mint', qinglong: 'sky', xuanwu: 'info', unicorn: 'violet',
  suanni: 'peach', jiuweihu: 'paper', pixiu: 'warning' } as const

export function PartnerGrid({ state, paused, select }: {
  state: SpiritState; paused: boolean; select: (id: PetId, button: HTMLButtonElement) => void
}) {
  return <section aria-label="我的伙伴" className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4">
    {ids.map(id => {
      const { pet, profile, progress, stage, nick, meter, countdown } = profileFor(state,id)
      const ready = state.unlocked.includes(id)
      return <StickerCard as="article" key={id} size="sm" interactive tone={profile || ready ? tones[id] : 'white'}
        className="relative flex min-w-0 flex-col gap-2">
        <div className="flex flex-wrap items-center justify-between gap-1">
          <strong className="text-lg">{pet.name}</strong>
          <Badge color={profile ? 'amber' : ready ? 'jade' : 'gray'} size="2">
            {profile ? 'Lv.' + progress.stage : ready ? '可领养' : '待唤醒'}
          </Badge>
        </div>
        <div className="flex justify-center">
          <SpiritSprite id={id} stage={stage} outfit={profile?.outfit} size={148} paused={paused || !profile || profile.satiety < 40} />
        </div>
        <div className="flex flex-wrap items-center gap-1">
          <strong className="truncate">{nick}</strong>
          {state.companion === id && <Badge color="teal">随行</Badge>}
          {state.guardian === id && <Badge color="violet">守护中</Badge>}
        </div>
        {profile ? <>
          <Progress color="amber" aria-label={nick+'的经验'} value={meter.percent} />
          <div className="text-text-secondary flex flex-wrap justify-between gap-1 text-xs">
            <strong>{meter.text}</strong>
            <span>{meter.tip}</span>
          </div>
          <span className="text-sm">饱腹 {profile.satiety} · 灵力 {profile.energy}</span>
          <span className="text-sm font-bold text-amber-900">
            {profile.satiety < 20 ? '睡着啦' : profile.satiety < 40 ? '饿了，正在休息' :
              profile.satiety < 60 ? '有点饿' : profile.satiety < 80 ? '满足' : '开心'}
            {profile.energy < 30 && <> · {countdown || '一起学习补充灵力吧'}</>}
          </span>
        </> : <p className="text-text-secondary text-xs leading-5">{ready ? '准备好一起学习啦！' : invitations[id]}</p>}
        <div className="mt-auto pt-1">
          <Button variant="soft" size="3" style={{ width: '100%', position: 'static' }} aria-haspopup="dialog"
            aria-label={pet.name + ' · ' + nick + '的档案'} onClick={e => select(id,e.currentTarget)}>
            <span className="absolute inset-0 rounded-3xl" aria-hidden />
            {profile ? '伙伴档案' : ready ? '去领养' : '认识它'}
          </Button>
        </div>
      </StickerCard>
    })}
  </section>
}
