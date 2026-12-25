import { growthFrame, ids, practiceXp, progressFor, stageFloors, type Experience,
  type PetId, type Resource, type Stage } from '@rosie/spirit-pets/growth'

export type DemoPet = {
  points: number
  peak: Stage
  lost: number
  idle: number
  recovery: number
  lastPractice: number
  satiety: number
}

export type DemoPets = Partial<Record<PetId, DemoPet>>

const newborn: DemoPet = { points:0, peak:1, lost:0, idle:0, recovery:0, lastPractice:0, satiety:100 }
export const sample: DemoPets = { baize:{ ...newborn, points:314, peak:4, satiety:60 } }
export const energy = [100,100,85,65,45,25,10]

export function frames(pets: DemoPets): Experience {
  return Object.fromEntries(ids.map(id => {
    const pet = pets[id]
    return [id, pet ? pet.lost ? (pet.peak-1-pet.lost)*100 : growthFrame(pet.points,pet.peak) : null]
  })) as Experience
}

export function advanceDays(pets: DemoPets, days: number, pausePixiu: boolean): DemoPets {
  const next = { ...pets }
  for (const id of ids) {
    const pet = pets[id]
    if (!pet) continue
    const gap = pet.idle + (id === 'pixiu' && pausePixiu ? 0 : days)
    next[id] = { ...pet, idle:gap%7, satiety:Math.max(0,pet.satiety-20*days),
      lost:Math.min(pet.peak-1,pet.lost+Math.floor(gap/7)), recovery:gap>1 ? 0 : pet.recovery }
  }
  return next
}

function learn(previous: DemoPet = newborn, day: number, gain: number): DemoPet {
  const pet = { ...previous, idle:0, lastPractice:day,
    points:Math.min(stageFloors[7],Math.round((previous.points+gain)*100)/100) }
  if (pet.lost) {
    if (previous.lastPractice !== day) pet.recovery++
    if (pet.recovery >= 2) { pet.lost--; pet.recovery = 0 }
  } else if (pet.peak < 8 && pet.points >= stageFloors[pet.peak]) {
    pet.peak = (pet.peak+1) as Stage
  }
  return pet
}

const partner = { star:'suanni', moon:'unicorn', sun:'xuanwu', cloud:'qinglong', tomato:'jiuweihu' } as const

export function practice(pets: DemoPets, day: number, source: Resource | 'pixiu', count: number) {
  const id = source === 'pixiu' ? source : partner[source]
  const { gain, share } = source === 'pixiu' ? { gain:count, share:0 } : practiceXp(source,count)
  const next: DemoPets = { ...pets, [id]: learn(pets[id],day,gain) }
  if (source !== 'pixiu' && source !== 'tomato') next.baize = learn(pets.baize,day,share)
  return next
}

export function movement(before: DemoPets, after: DemoPets, id: PetId) {
  const from = frames(before)[id] ?? 0
  const to = frames(after)[id] ?? 0
  return {
    before:from, after:to,
    gain:Math.round(((after[id]?.points ?? 0)-(before[id]?.points ?? 0))*100)/100,
    restored:(before[id]?.lost ?? 0) > (after[id]?.lost ?? 0),
    grew:progressFor(to).stage > progressFor(from).stage,
  }
}
