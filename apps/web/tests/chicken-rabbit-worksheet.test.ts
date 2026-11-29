import { describe, expect, it } from 'vitest'
import { chickenRabbitWorksheet } from '@rosie/math-content/utils/g2/chicken-rabbit-worksheet'

describe('鸡兔同笼随机练习卷', () => {
  it('uses the paper number to reproduce the questions, their order and their answers', () => {
    const questions = chickenRabbitWorksheet(20261129)
    expect(chickenRabbitWorksheet(20261129)).toEqual(questions)
    expect(chickenRabbitWorksheet(20261130)).not.toEqual(questions)
  })

  it.each([0, 17, 20261129, 0xffffffff])('covers all 24 types with distinct answers (seed %i)', seed => {
    const questions = chickenRabbitWorksheet(seed)
    expect(questions).toHaveLength(24)
    expect(new Set(questions.map(q => q.type))).toEqual(new Set([
      '头和＋腿和', '头和＋腿差', '头和＋腿倍', '头差＋腿和', '头差＋腿差', '头差＋腿倍',
      '头倍＋腿和', '头倍＋腿差', '头倍＋腿倍', '头和＋头差', '头和＋头倍', '头差＋头倍',
      '腿和＋腿差', '腿和＋腿倍', '腿差＋腿倍', '头倍多几＋腿和', '头倍少几＋腿和',
      '头和＋腿倍多几', '头和＋腿倍少几', '头倍＋腿倍少几', '鸡兔互换', '抬脚数腿',
      '增减后同样多', '已知其中一类',
    ]))
    expect(new Set(questions.map(q => `${q.chickens}/${q.rabbits}`)).size).toBe(24)

    const doubleRatio = questions.find(q => q.type === '头倍＋腿倍')!
    const match = doubleRatio.text.match(/(鸡|兔)的只数是(?:兔|鸡)的 (\d+) 倍，(鸡|兔)腿总数是(?:兔|鸡)腿总数的 (\d+) 倍。笼里的动物比 (\d+) 只多，比 (\d+) 只少/)
    expect(match).not.toBeNull()
    const [, headLeader, headFactor, legLeader, legFactor, lower, upper] = match!
    const solutions = []
    for (let total = Number(lower) + 1; total < Number(upper); total++) {
      for (let chickens = 1; chickens < total; chickens++) {
        const rabbits = total - chickens
        const headsMatch = headLeader === '鸡' ? chickens === +headFactor * rabbits : rabbits === +headFactor * chickens
        const legsMatch = legLeader === '鸡' ? 2 * chickens === +legFactor * 4 * rabbits : 4 * rabbits === +legFactor * 2 * chickens
        if (headsMatch && legsMatch) solutions.push([chickens, rabbits])
      }
    }
    expect(solutions).toEqual([[doubleRatio.chickens, doubleRatio.rabbits]])
  })
})
