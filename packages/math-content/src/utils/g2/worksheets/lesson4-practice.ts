import { variant, type LessonPractice, type Original, type WorksheetQuestion, type WorksheetRandom } from './model'

type RelationshipProblem = {
  context: string
  question: string
  answer: string
  relation: string
  work: string
  drawContext?: string
}

export function relationshipVariant(id: string, label: string, make: (random: WorksheetRandom) => RelationshipProblem, originals: Original[] = []) {
  return {
    ...variant(id, label, random => {
      const { context, question, answer } = make(random)
      return { text: context + question, answer }
    }, originals),
    relationship: make,
  }
}

export type RelationshipGroup = { id: string; label: string; variants: ReturnType<typeof relationshipVariant>[] }

function sharedRatioQuestions(random: WorksheetRandom): WorksheetQuestion[] {
  const parts = random.int(2, 5)
  const first = random.int(5, 12)
  const second = first + random.int(1, 4)
  const third = second + random.int(1, 4)
  const sharedStem = `乙是 1 份，甲是 ${parts} 份`
  return [
    {
      variant: '给总和求一份', text: `甲、乙合起来有 ${first * (parts + 1)} 个。求甲、乙各有多少个？`,
      answer: `${first * (parts + 1)} ÷（${parts}＋1）＝${first}（乙）\n${first} × ${parts}＝${first * parts}（甲）`,
      gradingAnswer: `甲 ${first * parts} 个，乙 ${first} 个`,
    },
    {
      variant: '给差求一份', text: `甲比乙多 ${second * (parts - 1)} 个。求甲、乙各有多少个？`,
      answer: `${second * (parts - 1)} ÷（${parts}－1）＝${second}（乙）\n${second} × ${parts}＝${second * parts}（甲）`,
      gradingAnswer: `甲 ${second * parts} 个，乙 ${second} 个`,
    },
    {
      variant: '给一边求一份', text: `甲有 ${third * parts} 个。求乙有多少个？`,
      answer: `${third * parts} ÷ ${parts}＝${third}（乙）`,
      gradingAnswer: `乙 ${third} 个`,
    },
  ].map<WorksheetQuestion>(item => ({ ...item, type: '同一个倍数关系', sharedStem, source: '生成新题' }))
}

export function relationshipPracticeModes(groups: RelationshipGroup[]): LessonPractice[] {
  const exercises = groups.flatMap(group => group.variants.map(item => ({ type: group.label, item })))
  return [
    {
      mode: 'relationship-diagram', title: '画线段图专项', count: exercises.length,
      description: '根据题意画出线段并标好已知条件。和差、和倍、差倍及各类变化题都练。',
      example: '例如甲比乙的 3 倍多 4 个，把乙画成 1 份，甲画成 3 份外加 4 个。',
      generate: random => exercises.map<WorksheetQuestion>(({ type, item }) => {
        const { drawContext, context, relation } = item.relationship(random)
        return { type, variant: item.label, source: '生成新题', text: drawContext ?? context, answer: relation }
      }),
    },
    {
      mode: 'relationship-calculation', title: '看关系列式', count: exercises.length + 3,
      description: '给出已经整理好的数量关系，练习用总和、差或单边数量求一份，再还原题目要的量。',
      example: '例如甲 3 份、乙 1 份，一共 48 个，用 48 ÷（3＋1）求乙。',
      generate: random => [
        ...sharedRatioQuestions(random),
        ...exercises.map<WorksheetQuestion>(({ type, item }) => {
          const { relation, question, work, answer } = item.relationship(random)
          return { type, variant: item.label, source: '生成新题', text: `${relation}\n${question}`, answer: `${work}\n答：${answer}` }
        }),
      ],
    },
  ]
}
