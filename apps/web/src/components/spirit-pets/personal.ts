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

export function profileFor(state: SpiritState | null, id: PetId) {
  const profile = state?.pets[id]
  const pet = spiritById(id)
  const nick = profile?.nick || pet.nick
  const progress = progressFor(profile?.xp ?? 0)
  const shape = asStage(profile?.stage)
  const stage = profile?.stage && shape <= progress.stage ? shape : progress.stage
  const meter = learningProgress(profile?.xp ?? 0, profile?.points, profile?.lost, profile?.recovery)
  return { pet, profile, nick, progress, stage, meter }
}

export const dateLabel = (at: string) => new Date(at).toLocaleDateString('zh-CN', {
  timeZone: 'Asia/Shanghai', year: 'numeric', month: 'long', day: 'numeric',
})
