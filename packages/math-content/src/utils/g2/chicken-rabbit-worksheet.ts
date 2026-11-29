type AnimalCounts = { chickens: number; rabbits: number }
type Quantity = '只数' | '腿数'

function compareCounts(chickens: number, rabbits: number, quantity: Quantity) {
  const legs = quantity === '腿数'
  const chicken = legs ? chickens * 2 : chickens
  const rabbit = legs ? rabbits * 4 : rabbits
  const large = Math.max(chicken, rabbit)
  const small = Math.min(chicken, rabbit)
  const largerAnimal = chicken >= rabbit ? '鸡' : '兔'
  const smallerAnimal = chicken >= rabbit ? '兔' : '鸡'
  const unit = legs ? '条' : '只'
  const larger = legs ? `${largerAnimal}腿总数` : `${largerAnimal}的只数`
  const smaller = legs ? `${smallerAnimal}腿总数` : `${smallerAnimal}的只数`
  const reference = legs ? smaller : smallerAnimal
  const difference = large === small
    ? (legs ? '鸡腿总数和兔腿总数相等' : '鸡和兔一样多')
    : (legs ? `${larger}比${smaller}多 ${large - small} 条` : `${largerAnimal}比${smallerAnimal}多 ${large - small} 只`)
  const ratio = large / small
  const times = Number.isInteger(ratio) && ratio >= 2 && ratio <= 9 ? `${larger}是${reference}的 ${ratio} 倍` : null

  function offsetTimes(direction: '多' | '少') {
    const factor = direction === '多' ? Math.ceil(ratio) - 1 : Math.floor(ratio) + 1
    const offset = Math.abs(large - factor * small)
    if (factor < 2 || factor > 5 || offset > 12) return null
    return `${larger}比${reference}的 ${factor} 倍${direction} ${offset} ${unit}`
  }
  return { difference, times, more: offsetTimes('多'), less: offsetTimes('少') }
}

function describeFlock(chickens: number, rabbits: number) {
  const heads = compareCounts(chickens, rabbits, '只数')
  const legs = compareCounts(chickens, rabbits, '腿数')
  const clues = {
    头和: `鸡和兔一共有 ${chickens + rabbits} 只`, 头差: heads.difference, 头倍: heads.times,
    腿和: `鸡和兔一共有 ${2 * chickens + 4 * rabbits} 条腿`, 腿差: legs.difference, 腿倍: legs.times,
    头倍多几: heads.more, 头倍少几: heads.less, 腿倍多几: legs.more, 腿倍少几: legs.less,
  }
  return { chickens, rabbits, clues }
}

type Flock = ReturnType<typeof describeFlock>
type Clue = keyof Flock['clues']
type Template = { type: string; clues: (flock: Flock) => string | null; ask?: string }

function pair(first: Clue, second: Clue): Template {
  return {
    type: `${first}＋${second}`,
    clues({ chickens, rabbits, clues }) {
      if (!clues[first] || !clues[second]) return null
      // A zero difference can repeat the other clue's ratio without fixing the flock size.
      if (first === '头差' && second === '腿倍' && chickens === rabbits) return null
      if (first === '头倍' && second === '腿差' && chickens * 2 === rabbits * 4) return null
      const text = `${clues[first]}，${clues[second]}。`
      if (first !== '头倍' || second !== '腿倍') return text
      // The head ratio is an integer, so every possible total is a multiple of groupSize.
      const groupSize = Math.max(chickens, rabbits) / Math.min(chickens, rabbits) + 1
      const total = chickens + rabbits
      return text + `笼里的动物比 ${total - groupSize} 只多，比 ${total + groupSize} 只少。`
    },
  }
}

const templates: Template[] = [
  pair('头和', '腿和'), pair('头和', '腿差'), pair('头和', '腿倍'),
  pair('头差', '腿和'), pair('头差', '腿差'), pair('头差', '腿倍'),
  pair('头倍', '腿和'), pair('头倍', '腿差'), pair('头倍', '腿倍'),
  pair('头和', '头差'), pair('头和', '头倍'), pair('头差', '头倍'),
  pair('腿和', '腿差'), pair('腿和', '腿倍'), pair('腿差', '腿倍'),
  pair('头倍多几', '腿和'), pair('头倍少几', '腿和'),
  pair('头和', '腿倍多几'), pair('头和', '腿倍少几'), pair('头倍', '腿倍少几'),
  {
    type: '鸡兔互换',
    clues: ({ chickens, rabbits, clues }) => `${clues.腿和}。如果每只鸡都换成一只兔，每只兔都换成一只鸡，就会有 ${4 * chickens + 2 * rabbits} 条腿。`,
    ask: '原来鸡和兔各有多少只？',
  },
  {
    type: '抬脚数腿',
    clues: ({ chickens, rabbits, clues }) => `${clues.头和}。如果每只鸡抬起 1 只脚，每只兔抬起 2 只脚，地上还剩 ${chickens + 2 * rabbits} 只脚。`,
  },
  {
    type: '增减后同样多',
    clues: ({ chickens, rabbits, clues }) => chickens === rabbits ? null :
      `${clues.腿和}。如果走出去 ${Math.abs(chickens - rabbits)} 只${chickens > rabbits ? '鸡' : '兔'}，剩下的鸡就和兔一样多。`,
    ask: '原来鸡和兔各有多少只？',
  },
  {
    type: '已知其中一类',
    clues: ({ rabbits, clues }) => `笼里有 ${rabbits} 只兔，${clues.腿差}。`,
    ask: '笼里有多少只鸡？',
  },
]

export type WorksheetQuestion = AnimalCounts & { type: string; text: string }

/** A printed paper and its key use the same reproducible numbers and order. */
export function chickenRabbitWorksheet(seed: number): WorksheetQuestion[] {
  let state = seed >>> 0
  function randomIndex(length: number) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    return Math.floor((state / 0x100000000) * length)
  }
  const flocks: Flock[] = []
  for (let chickens = 2; chickens <= 24; chickens++) {
    for (let rabbits = 2; rabbits <= 24; rabbits++) flocks.push(describeFlock(chickens, rabbits))
  }
  // Pick the most constrained templates first so the 24 answer pairs can all be different.
  const choices = templates.map(template => ({
    template, candidates: flocks.filter(flock => template.clues(flock) !== null),
  })).sort((a, b) => a.candidates.length - b.candidates.length)
  const used = new Set<Flock>()
  const questions = choices.map(({ template, candidates }) => {
    const available = candidates.filter(flock => !used.has(flock))
    const flock = available[randomIndex(available.length)]
    used.add(flock)
    return {
      chickens: flock.chickens, rabbits: flock.rabbits, type: template.type,
      text: template.clues(flock) + (template.ask ?? '鸡和兔各有多少只？'),
    }
  })
  for (let i = questions.length - 1; i > 0; i--) {
    const j = randomIndex(i + 1)
    ;[questions[i], questions[j]] = [questions[j], questions[i]]
  }
  return questions
}

// The whole-lesson worksheet can sample one of the same 24 types independently.
const singleTypePools = new Map<string, WorksheetQuestion[]>()

export function sampleChickenRabbitType(type: string, pick: (items: readonly WorksheetQuestion[]) => WorksheetQuestion) {
  let pool = singleTypePools.get(type)
  if (!pool) {
    const template = templates.find(item => item.type === type)
    if (!template) throw new Error('未知的鸡兔题型')
    pool = []
    for (let chickens = 2; chickens <= 24; chickens++) {
      for (let rabbits = 2; rabbits <= 24; rabbits++) {
        const clues = template.clues(describeFlock(chickens, rabbits))
        if (clues) pool.push({ chickens, rabbits, type, text: clues + (template.ask ?? '鸡和兔各有多少只？') })
      }
    }
    singleTypePools.set(type, pool)
  }
  return pick(pool)
}
