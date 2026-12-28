import { describe, expect, it } from 'vitest'
import { dailyExp, learningProgress, stageFloors } from '@rosie/spirit-pets/growth'
import { advanceDays, frames, practice, type DemoPets } from '../src/components/spirit-pets/previewGrowth'

describe('daily spirit growth', () => {
  it('keeps a new Suanni at level one after a 150-star receipt', () => {
    const pets = practice({},1,'star',150)
    expect(pets.suanni).toMatchObject({ peak:1, points:10, energy:80, satiety:60 })
    expect(pets.baize?.points).toBe(2.5)
    expect(learningProgress(frames(pets).suanni!,10).text).toBe('10/50 EXP')
    expect(learningProgress(107,57.2).text).toBe('7.2/100 EXP')
  })

  it('applies the discount once per day and pet, even across split receipts', () => {
    let pets: DemoPets = {}
    for (let i=0;i<150;i++) pets = practice(pets,1,'star',1)
    expect(pets.suanni?.points).toBe(10)
    expect(pets.baize?.points).toBe(2.5)
    pets = practice(pets,1,'star',75)
    expect(pets.suanni?.points).toBe(12.5)
    pets = practice(pets,1,'star',500)
    expect(pets.suanni).toMatchObject({ points:15, energy:90, satiety:60 })
    expect(pets.baize?.points).toBe(3.75)
    pets = practice(pets,1,'sun',5)
    expect(pets.xuanwu?.points).toBe(10)
    expect(pets.baize?.points).toBe(6.25)
    expect(practice(pets,1,'pixiu',10).pixiu?.points).toBe(10)
    expect(dailyExp(11)).toBe(10.5)
  })

  it('balances subject shares, focus rounds, challenges and corrections', () => {
    let pets = practice({},1,'moon',100)
    pets = practice(practice(practice(pets,1,'cloud',10),1,'star',150),1,'sun',5)
    for (let i=0;i<3;i++) pets = practice(pets,1,'tomato',1)
    pets = practice(pets,1,'pixiu',10)
    expect(Object.values(pets).map(p => p.points)).toEqual(Array(7).fill(10))
    expect(practice(pets,1,'pixiu',1).pixiu?.points).toBe(10.5)
  })

  it('resets daily credit on holiday while protecting care, then resumes consumption', () => {
    const day = practice({},1,'star',300)
    const holiday = advanceDays(day,7,false,true)
    expect(holiday.suanni).toMatchObject({ dailyBase:0, energy:90, satiety:60, idle:0 })
    const next = advanceDays(holiday,1,false)
    expect(next.suanni).toMatchObject({ energy:75, satiety:40 })
    expect(practice(next,9,'star',150).suanni).toMatchObject({ points:25, energy:100, satiety:40 })
    expect(advanceDays(day,9,false).suanni).toMatchObject({ energy:0, satiety:0 })
  })

  it('grants one first-practice bonus per pet and keeps energy gains above 30', () => {
    const pets = practice(practice({},1,'cloud',40),1,'cloud',60)
    expect(pets.qinglong).toMatchObject({ points:70, energy:100 })
    expect(pets.baize).toMatchObject({ points:17.5, energy:95 })
    const afterSun = practice(pets,1,'sun',1)
    expect(afterSun.baize?.energy).toBe(96)
    const next = practice(advanceDays(afterSun,1,false),2,'star',0)
    expect(next.baize?.energy).toBe(91)
    expect(practice(next,2,'cloud',2).baize?.energy).toBe(92)
  })

  it('counts only full days at zero, including when several days settle together', () => {
    const pets = practice(practice({},1,'cloud',60),1,'cloud',200)
    const empty = advanceDays(pets,7,false)
    expect(empty.qinglong).toMatchObject({ energy:0, idle:0, lost:0 })
    const waiting = advanceDays(empty,2,false)
    expect(waiting.qinglong).toMatchObject({ idle:2, lost:0 })
    expect(advanceDays(waiting,5,false,true).qinglong).toMatchObject({ idle:2, lost:0 })
    expect(advanceDays(waiting,1,false).qinglong?.lost).toBe(1)
    expect(advanceDays(pets,13,false).qinglong?.lost).toBe(2)
    expect(advanceDays(pets,90,false).qinglong?.lost).toBe(2)
    expect(practice(waiting,10,'cloud',1).qinglong).toMatchObject({ energy:12, idle:0, lost:0 })
  })

  it.each([[150,180],[300,120]])('reaches the final stage at %i stars a day on day %i', (count,days) => {
    let pets: DemoPets = {}
    const reached: number[] = []
    for (let day=1;day<=days;day++) {
      pets = practice(advanceDays(pets,1,false),day,'star',count)
      if (pets.suanni!.peak>reached.length+1) reached.push(day)
    }
    expect(reached).toEqual(stageFloors.slice(1).map(n => Math.ceil(n/dailyExp(count/15))))
    expect(frames(pets).suanni).toBe(700)
    const more = practice(advanceDays(pets,1,false),days+1,'star',150)
    expect(more.suanni?.points).toBe(1800)
    expect(more.baize!.points-pets.baize!.points).toBe(2.5)
  })
})
