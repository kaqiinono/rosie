import { spiritElementRates } from '@rosie/core/spirit-feeding'

export const ids = ['baize', 'qinglong', 'xuanwu', 'unicorn', 'suanni', 'jiuweihu', 'pixiu'] as const
export type PetId = (typeof ids)[number]
export type Stage = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8

export const elements = ['star', 'moon', 'sun', 'cloud'] as const
export type ElementId = (typeof elements)[number]
export type Resource = ElementId | 'tomato'
export type Portions = Record<Resource, number>
export type Experience = Record<PetId, number | null>

export const resources = {
  star:   { icon: '⭐', label: '星星', ...spiritElementRates.star },
  moon:   { icon: '🌙', label: '月亮', ...spiritElementRates.moon },
  sun:    { icon: '☀️', label: '太阳', ...spiritElementRates.sun },
  cloud:  { icon: '☁️', label: '云朵', ...spiritElementRates.cloud },
  tomato: { icon: '🍅', label: '番茄', step: 1, xp: 5, coins: 0 },
}
export const emptyPortions: Portions = { star: 0, moon: 0, sun: 0, cloud: 0, tomato: 0 }
export const diets: Record<PetId, readonly Resource[]> = {
  baize: elements,
  qinglong: ['cloud'],
  xuanwu: ['sun'],
  unicorn: ['moon'],
  suanni: ['star'],
  jiuweihu: ['tomato'],
  pixiu: [],
}

export const maxXp = 700
export function progressFor(total: number) {
  const stage = (1 + Math.floor(Math.min(total, maxXp) / 100)) as Stage
  const full = stage === 8
  const xp = full ? 100 : total % 100
  return { stage, full, xp, remaining: 100 - xp }
}

// 预览和扣款使用同一份整组数量。单次投喂可以跨级，但不能浪费满级以外的资源。
export function feedQuote(id: PetId, total: number, wallet: Portions, amounts: Portions) {
  let gain = 0
  const after: Portions = { ...wallet }
  for (const key of [...elements, 'tomato'] as const) {
    const { step } = resources[key]
    const qty = amounts[key]
    if (qty === 0) continue
    if (!diets[id].includes(key)) return null
    if (!Number.isInteger(qty) || qty < 0 || qty % step || qty > wallet[key]) return null
    gain += xpFor(key, qty)
    after[key] -= qty
  }
  if (!gain || total + gain > maxXp) return null
  return { gain, after, progress: progressFor(total + gain) }
}

export function xpFor(key: Resource, qty: number) {
  const { step, xp } = resources[key]
  return Math.floor(qty / step) * xp
}

// 先用 5 点一组的资源，再补 1 点一组的余数。不能精确升阶时只选择实际可用的整组。
export function fillLevel(keys: readonly Resource[], total: number, wallet: Portions) {
  let needed = progressFor(total).remaining
  const amounts = { ...emptyPortions }
  for (const key of [...keys].sort((a, b) => resources[b].xp - resources[a].xp)) {
    const { step, xp } = resources[key]
    const batches = Math.min(Math.floor(needed / xp), Math.floor(wallet[key] / step))
    amounts[key] = batches * step
    needed -= batches * xp
  }
  return amounts
}

// The album keeps a 100-frame index per stage. Never use that index to award EXP.
export const stageFloors: readonly number[] = [0,50,150,300,550,900,1300,1800]
export function learningProgress(total: number, points?: number, lost = 0, recovery = 0) {
  const { stage, xp, full } = progressFor(total)
  const start = stageFloors[stage - 1]
  const need = full ? 0 : stageFloors[stage] - start
  const earned = Math.max(0,Math.round(((points ?? start) - start)*10000)/10000)
  const left = Math.max(0,Math.round((need-earned)*10000)/10000)
  if (lost) return { percent: recovery*50, text: '恢复 ' + recovery + '/2 天',
    tip: '最高 Lv.' + (stage+lost) + ' · 再坚持 ' + (2-recovery) + ' 天恢复一级' }
  if (full) return { percent: 100, text:'已满级', tip:'八个形态已全部解锁' }
  if (points === undefined) return { percent:xp, text:xp+'%', tip:'再得 '+(100-xp)+' 点经验就能解锁' }
  return {
    percent: Math.min(100, earned/need*100),
    text: Math.min(earned,need) + '/' + need + ' EXP',
    tip: left ? '还差 ' + left + ' EXP' : '经验已存好，下次练习进化',
  }
}

// Wallet exchange steps stay independent of confirmed practice rewards.
export const standardReward: Record<Resource, number> = {
  star: spiritElementRates.star.xpStep * 10, moon: 100, cloud: 10, sun: 5, tomato: 3,
}

export function dailyExp(base: number, cloud = false) {
  if (cloud) return Math.min(base, 20 + base / 2)
  return Math.round(Math.min(15, base, 5 + base / 2) * 100) / 100
}

export function practiceBase(key: Resource, count: number) {
  return count * 10 / standardReward[key]
}

/** Estimate a single receipt on an empty day. Results use server totals. */
export function practiceXp(key: Resource, count: number) {
  const gain = dailyExp(practiceBase(key,count), key === 'cloud')
  if (key === 'cloud') return { gain, share: gain / 4 }
  return { gain, share: key === 'tomato' ? 0 : dailyExp(gain / 4) }
}

// Normalized frame for the album. Excess points remain stored until the next practice.
export function growthFrame(points: number, level: Stage) {
  if (level === 8) return maxXp
  const start = stageFloors[level-1]
  const fraction = Math.floor((Math.round(points * 100) - start * 100) / (stageFloors[level] - start))
  return (level - 1) * 100 + Math.max(0, Math.min(99, fraction))
}

