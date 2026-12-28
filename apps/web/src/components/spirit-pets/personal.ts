import { asStage, spiritById } from '@rosie/spirit-pets/catalog'
import { learningProgress, progressFor, type ElementId, type PetId } from '@rosie/spirit-pets/growth'
import type { SpiritPetId, SpiritState, useSpiritPets } from '@/hooks/useSpiritPets'

export type SpiritModel = ReturnType<typeof useSpiritPets>
export const partners = {
  calc: 'suanni', chinese: 'qinglong', math: 'xuanwu', english: 'unicorn',
} as const satisfies Record<string, SpiritPetId>

export type SpiritSubject = keyof typeof partners
export const subjectElement = {
  calc: 'star', chinese: 'cloud', math: 'sun', english: 'moon',
} as const satisfies Record<SpiritSubject, ElementId>

export const invitations: Record<SpiritPetId, string> = {
  jiuweihu: '完成一轮专注，墨墨就会加入。',
  pixiu: '首次订正错题或在每日挑战中独立答对一题，金宝就会加入。',
  baize: '朵朵准备好陪你一起学习了。',
  qinglong: '完成一次语文练习，邀请青青加入。',
  xuanwu: '完成一次数学练习，邀请圆圆加入。',
  unicorn: '完成一次英语练习，邀请 Luna 加入。',
  suanni: '完成一场口算，邀请焰焰加入。',
}

export const energyRule = '每天消耗 15 点灵力。每天第一次一起学习加 10 点，每获得 1 EXP 再加 2 点，最多存 100 点。'
export const recoveryRule = '灵力为 0 每满 3 天暂退一级，最低 Lv.1。连续学习两天恢复一级，经验一直保留。'

export function profileFor(state: SpiritState | null, id: PetId) {
  const profile = state?.pets[id]
  const pet = spiritById(id)
  const nick = profile?.nick || pet.nick
  const progress = progressFor(profile?.xp ?? 0)
  const shape = asStage(profile?.stage)
  const stage = profile?.stage && shape <= progress.stage ? shape : progress.stage
  const meter = learningProgress(profile?.xp ?? 0, profile?.points, profile?.lost, profile?.recovery)
  const countdown = profile?.energy === 0 && progress.stage > 1 && !state?.holiday &&
    (id !== 'pixiu' || state?.mistakes.some(m => !m.mastered)) && profile.zeroEnergyDays !== undefined
    ? '再过 ' + (3-profile.zeroEnergyDays) + ' 天不补灵力会暂退一级' : ''
  return { pet, profile, nick, progress, stage, meter, countdown }
}

export const dateLabel = (at: string) => new Date(at).toLocaleDateString('zh-CN', {
  timeZone: 'Asia/Shanghai', year: 'numeric', month: 'long', day: 'numeric',
})
