import { dailyExp, growthFrame, ids, practiceBase, progressFor, stageFloors, type Experience,
  type PetId, type Resource, type Stage } from '@rosie/spirit-pets/growth'

export type DemoPet = {
  points: number
  peak: Stage
  lost: number
  idle: number
  recovery: number
  careDay: number
  lastPractice: number
  satiety: number
  energy: number
  dailyBase: number
  dailyEnergyExp: number
}

export type DemoPets = Partial<Record<PetId, DemoPet>>

const newborn: DemoPet = { points:0, peak:1, lost:0, idle:0, recovery:0, careDay:1, lastPractice:0,
  satiety:60, energy:50, dailyBase:0, dailyEnergyExp:0 }
export const sample: DemoPets = { baize:{ ...newborn, points:314, peak:4, satiety:60 } }

export function frames(pets: DemoPets): Experience {
  return Object.fromEntries(ids.map(id => {
    const pet = pets[id]
    return [id, pet ? pet.lost ? (pet.peak-1-pet.lost)*100 : growthFrame(pet.points,pet.peak) : null]
  })) as Experience
}

export function advanceDays(pets: DemoPets, days: number, pausePixiu: boolean, holiday = false): DemoPets {
  const next = { ...pets }
  for (const id of ids) {
    const pet = pets[id]
    if (!pet) continue
    const elapsed = holiday ? 0 : days
    const emptyDays = pet.idle + (id === 'pixiu' && pausePixiu ? 0 : Math.max(0,elapsed-Math.ceil(pet.energy/15)))
    const careDay = pet.careDay + days
    next[id] = { ...pet, careDay, idle:emptyDays%3, dailyBase:0, dailyEnergyExp:0,
      energy:Math.max(0,pet.energy-15*elapsed), satiety:Math.max(0,pet.satiety-20*elapsed),
      lost:Math.min(pet.peak-1,pet.lost+Math.floor(emptyDays/3)),
      recovery:pet.lastPractice === careDay-1 ? pet.recovery : 0 }
  }
  return next
}

function learn(previous: DemoPet = newborn, day: number, base: number, cloud = false, directShare = false): DemoPet {
  const first = previous.lastPractice !== day
  const prior = first ? 0 : previous.dailyBase
  const dailyBase = directShare ? prior : Math.min(cloud ? 3600 : 20, Math.round((prior+base)*1e8)/1e8)
  const delta = directShare ? base : dailyExp(dailyBase,cloud) - dailyExp(prior,cloud)
  const points = Math.min(stageFloors[7],Math.round((previous.points+delta)*1e4)/1e4)
  const before = first ? 0 : previous.dailyEnergyExp
  const dailyEnergyExp = Math.round((before+delta)*1e4)/1e4
  const energy = (first ? 10 : 0) + Math.round(dailyEnergyExp*2) - Math.round(before*2)
  const pet = { ...previous, idle:0, careDay:day, lastPractice:day, dailyBase, dailyEnergyExp, points,
    energy:Math.min(100,previous.energy+energy) }
  if (pet.lost) {
    if (first) pet.recovery = previous.lastPractice === day-1 ? previous.recovery+1 : 1
    if (pet.recovery >= 2) { pet.lost--; pet.recovery = 0 }
  } else if (pet.peak < 8 && pet.points >= stageFloors[pet.peak]) {
    pet.peak = (pet.peak+1) as Stage
  }
  return pet
}

const partner = { star:'suanni', moon:'unicorn', sun:'xuanwu', cloud:'qinglong', tomato:'jiuweihu' } as const

export function practice(pets: DemoPets, day: number, source: Resource | 'pixiu', count: number) {
  const id = source === 'pixiu' ? source : partner[source]
  const base = source === 'pixiu' ? count : practiceBase(source,count)
  const next: DemoPets = { ...pets, [id]: learn(pets[id],day,base,source === 'cloud') }
  if (source !== 'pixiu' && source !== 'tomato') {
    const prior = pets[id]?.lastPractice === day ? pets[id].dailyBase : 0
    const share = source === 'cloud' ? (next[id]!.points - (pets[id]?.points ?? 0)) / 4
      : (dailyExp(next[id]!.dailyBase)-dailyExp(prior)) / 4
    next.baize = learn(pets.baize,day,share,false,source === 'cloud')
  }
  return next
}

export function movement(before: DemoPets, after: DemoPets, id: PetId) {
  const from = frames(before)[id] ?? 0
  const to = frames(after)[id] ?? 0
  return {
    before:from, after:to,
    gain:Math.round(((after[id]?.points ?? 0)-(before[id]?.points ?? 0))*10000)/10000,
    restored:(before[id]?.lost ?? 0) > (after[id]?.lost ?? 0),
    grew:progressFor(to).stage > progressFor(from).stage,
  }
}
