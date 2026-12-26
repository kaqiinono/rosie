import { describe, expect, it } from 'vitest'
import {
  ALL_CHAR_QUIZ_TYPES,
  CLOUD_REWARDS,
  buildPracticeSessionPlan,
  buildReadingLessons,
  normalizeQuizTypes,
  parseQuizTypesParam,
  type ChineseCharProfile,
  type ChineseLessonRow,
  type FilteredLesson,
  type LessonCharGroup,
} from '@rosie/chinese'
import { LESSON_CHARS as G2A_LESSONS } from '../../../packages/chinese/src/utils/g2a/lesson-chars'

const lessonRow: ChineseLessonRow = {
  lessonKey: 'u1-l1',
  grade: 1,
  semester: '下',
  unit: 1,
  lesson: 1,
  lessonTitle: '春夏秋冬',
  lessonKind: 'lesson',
  sortOrder: 1,
  recallPhrases: [],
}

const group: LessonCharGroup = {
  lessonKey: 'u1-l1',
  unit: 1,
  lesson: 1,
  lessonTitle: '春夏秋冬',
  lessonKind: 'lesson',
  recognize: ['春', '风'],
  recognizePinyin: ['chūn', 'fēng'],
  write: [],
  writePinyin: [],
}

const noPassageLesson: ChineseLessonRow = {
  ...lessonRow,
  lessonKey: 'no-passage-lesson',
  lessonTitle: '无课文',
  sortOrder: 99,
}

const noPassageGroup: LessonCharGroup = {
  ...group,
  lessonKey: 'no-passage-lesson',
  lessonTitle: '无课文',
}

const filteredWithPassage: FilteredLesson[] = [
  { lesson: lessonRow, group },
  { lesson: noPassageLesson, group: noPassageGroup },
]

function profile(char: string, pinyin: string, phrases: string[]): ChineseCharProfile {
  return {
    charKey: `g1b::${char}`,
    char,
    grade: 1,
    semester: '下',
    pinyin,
    pinyinAlt: [],
    radical: '',
    radicalName: '',
    structure: '',
    strokeCount: 1,
    phrases,
    phraseSources: {},
    tiers: ['recognize'],
  }
}

const charByKey = new Map<string, ChineseCharProfile>([
  ['g1b::春', profile('春', 'chūn', ['春天'])],
  ['g1b::风', profile('风', 'fēng', ['春风'])],
])

const allLessons = [lessonRow, noPassageLesson]

describe('buildReadingLessons', () => {
  it('includes only filtered lessons that have passage paragraphs', () => {
    const lessons = buildReadingLessons(filteredWithPassage, charByKey, 'g1b')
    expect(lessons.map((l) => l.lessonKey)).toEqual(['u1-l1'])
    expect(lessons[0]?.blankItems.length).toBeGreaterThan(0)
  })
})

describe('今日语文单独练字', () => {
  function lesson(key: string, recallPhrases: string[] = []): FilteredLesson {
    const source = G2A_LESSONS.find(item => item.lessonKey === key)!
    const group = { ...source, lessonKey: `g2a::${key}` }
    return {
      group,
      lesson: { ...group, grade: 2, semester: '上', sortOrder: group.lesson, recallPhrases },
    }
  }

  const first = lesson('u1-l1', ['脑袋'])
  function practice(focus?: { track: 'recognize' | 'write'; chars?: string }, scope = [first]) {
    return buildPracticeSessionPlan(
      scope, new Map(), parseQuizTypesParam(null), scope.map(item => item.lesson), 'g2a', false, focus,
    )
  }

  it('《小蝌蚪找妈妈》只练识字表的 16 个读音或写字表的 8 个笔顺', () => {
    const reading = practice({ track: 'recognize' })
    expect(reading.cards.map(card => card.char)).toEqual(first.group.recognize)
    expect(reading.charQuestions).toHaveLength(16)
    expect(reading.charQuestions.every(q => q.kind === 'recognize' && q.readingSource === '识字表')).toBe(true)
    expect(reading.possibleClouds).toBe(16 * CLOUD_REWARDS.char)

    const writing = practice({ track: 'write' })
    expect(writing.cards.map(card => card.char)).toEqual([...'两条哪宽那短孩成'])
    expect(writing.charQuestions).toHaveLength(8)
    expect(writing.charQuestions.every(q => q.kind === 'stroke')).toBe(true)
    expect(writing.possibleClouds).toBe(8 * CLOUD_REWARDS.stroke)
  })

  it('指定生字时仅保留本组的字，选中的字全在另一组时不回退到全课', () => {
    const chars = '蝌蚪哪那'
    const reading = practice({ track: 'recognize', chars })
    const writing = practice({ track: 'write', chars })
    expect(reading.charQuestions).toMatchObject([{ char: '蝌' }, { char: '蚪' }])
    expect(writing.charQuestions).toMatchObject([{ char: '哪' }, { char: '那' }])
    expect(writing.cards.map(card => card.char)).toEqual(['哪', '那'])
    expect(practice({ track: 'write', chars: '蝌蚪' })).toMatchObject({
      cards: [], charQuestions: [], possibleClouds: 0,
    })
  })

  it('单练不附带词语、诗文和积累，普通混合练习仍保留原有题型', () => {
    const scope = [first, lesson('u1-garden'), lesson('u2-l2')]
    for (const track of ['recognize', 'write'] as const) {
      expect(practice({ track }, scope)).toMatchObject({
        phraseItems: [], poems: [], accumulationItems: [], blankItems: [], readingLessons: [], pinyinWriteItems: [],
      })
    }
    const mixed = practice(undefined, scope)
    expect(mixed.charQuestions.some(q => q.kind === 'recognize' && q.readingSource === '写字表')).toBe(true)
    expect(mixed.charQuestions.some(q => q.kind === 'stroke')).toBe(true)
    expect(mixed.phraseItems.some(item => item.phrase === '脑袋')).toBe(true)
    expect(mixed.poems.some(poem => poem.title === '梅花')).toBe(true)
    expect(mixed.accumulationItems.length).toBeGreaterThan(0)
    expect(mixed.readingLessons.length).toBeGreaterThan(0)
    expect(mixed.pinyinWriteItems.length).toBeGreaterThan(0)
  })
})

describe('buildPracticeSessionPlan passage vs blank', () => {
  it('fills readingLessons when passage selected and leaves blankItems empty', () => {
    const plan = buildPracticeSessionPlan(
      filteredWithPassage,
      charByKey,
      new Set(['passage']),
      allLessons,
      'g1b',
    )
    expect(plan.readingLessons.length).toBe(1)
    expect(plan.blankItems).toEqual([])
  })

  it('fills blankItems when only blank selected and leaves readingLessons empty', () => {
    const plan = buildPracticeSessionPlan(
      filteredWithPassage,
      charByKey,
      new Set(['blank']),
      allLessons,
      'g1b',
    )
    expect(plan.blankItems.length).toBeGreaterThan(0)
    expect(plan.readingLessons).toEqual([])
  })
})

describe('ALL_CHAR_QUIZ_TYPES', () => {
  it('includes blank then passage before pinyin-write', () => {
    expect(ALL_CHAR_QUIZ_TYPES).toEqual([
      'recognize',
      'stroke',
      'phrase',
      'blank',
      'passage',
      'pinyin-write',
    ])
  })
})

describe('normalizeQuizTypes / parseQuizTypesParam', () => {
  it('strips blank when passage is present', () => {
    const types = normalizeQuizTypes(new Set(ALL_CHAR_QUIZ_TYPES))
    expect(types.has('passage')).toBe(true)
    expect(types.has('blank')).toBe(false)
  })

  it('parseQuizTypesParam(null) excludes blank when passage is included', () => {
    const types = parseQuizTypesParam(null)
    expect(types.has('passage')).toBe(true)
    expect(types.has('blank')).toBe(false)
  })

  it('parseQuizTypesParam strips blank from explicit passage+blank list', () => {
    const types = parseQuizTypesParam('passage,blank,recognize')
    expect(types.has('passage')).toBe(true)
    expect(types.has('recognize')).toBe(true)
    expect(types.has('blank')).toBe(false)
  })
})
