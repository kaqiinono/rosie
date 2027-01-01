import { describe, expect, it, vi } from 'vitest'
import { challengeBank, readSettings, type Bank } from '@/lib/spirit-pets/challenge-bank'
import { defaults, type Rule } from '@/lib/spirit-pets/challenge-rules'
import { pricedQuestion } from '@/lib/spirit-pets/challenge-rewards'
import type { Pool } from '@/lib/spirit-pets/questions'
import { questionStars } from '@rosie/english/utils/englishQuestionTypes'

const archaeologist = {
  word:'archaeologist (AmE archeologist)', example:'The archaeologist found old pots buried under the ground.',
  id:'a', stage:'5A', unit:'Unit 6', lesson:'Lesson 1', display_chinese_def:'考古学家',
  practice_sense_id:'sa', spelling_group_id:'ga',
}
const church = {
  ...archaeologist, id:'c', word:'church', example:'We went to church.', unit:'Unit 1',
  display_chinese_def:'教堂', practice_sense_id:'sc', spelling_group_id:'gc',
}
const pool: Pool = {
  day:'2027-01-01', mistakes:[], recent:[], math:[], chinese:[], calc:[], blocks:[], mixed:[],
  english:[{ key:'meaning:sa',word:archaeologist.word,meaning:'考古学家',example:archaeologist.example }],
}

function database(rows: typeof church[], saved: string[] = [], history: Bank['evidence']['history'] = [], favorites: string[] = []) {
  return {
    rpc: async () => ({ data:{ history, favorites, previous:[], pages:{} } }),
    from: (table: string) => ({
      select:vi.fn().mockReturnThis(), eq:vi.fn().mockReturnThis(), is:vi.fn().mockReturnThis(),
      in:vi.fn().mockReturnThis(), order:vi.fn().mockReturnThis(),
      range:async () => ({ data:table === 'vocabulary_positions' ? rows :
        table === 'english_reading_hard_words' ? saved.map(term => ({ term })) : [] }),
    }),
  } as unknown as Bank['db']
}

const custom: Rule = { ...defaults().english, sources:['words'] }

describe('金宝英语挑战', () => {
  it('uses the learned word even with only a meaning receipt, keeps variants and excludes other lessons', async () => {
    const { deck,stats } = await challengeBank(database([church,archaeologist],['archeologist']),
      'child','english',defaults().english,pool)
    expect(stats).toMatchObject({ total:1,favorites:1 })
    const [q] = deck
    expect(q).toMatchObject({ key:'cloze:a', kind:'word', answer:'archaeologist', english:{ type:'F',clue:'考古学家' } })
    expect(q.prompt).toBe('The ______ found old pots buried under the ground.')
    expect(q.englishVariants).toEqual(['archeologist'])
    expect(q.choices).toContain(q.answer)
    expect(q.choices?.join(' ')).not.toContain('AmE')
    expect(q.english!.letters).toEqual(expect.arrayContaining([...new Set(q.answer)]))
    expect(q.english!.letters.every(l => /^[a-z]$/.test(l))).toBe(true)
    expect(q.english!.letters.length).toBeGreaterThan(new Set(q.answer).size)
    expect(pricedQuestion(q,0).rewardUnits).toBe(questionStars('F'))
  })

  it('uses the inflected surface in a real passage and respects custom E/F and lesson filters', async () => {
    const db = database([church,archaeologist])
    const rule = { ...custom, filters:{ unit:['5A · Unit 1 · Lesson 1'], wordKind:['E'] } }
    const { deck } = await challengeBank(db,'child','english',rule,pool)
    expect(deck).toHaveLength(1)
    const [q] = deck
    expect(q.english?.type).toBe('E')
    expect(q.key).toBe('passage:c')
    expect(q.answer).toBe('churches')
    expect(q.englishVariants).toBeUndefined()
    expect(q.prompt).toContain("Lima's beautiful ______")
    expect(q.choices).toContain('churches')
    expect(q.choices).not.toContain('church')
    expect(pricedQuestion(q,0).rewardUnits).toBe(questionStars('E'))
    const f = await challengeBank(db,'child','english',{ ...rule,filters:{ ...rule.filters,wordKind:['F'] } },pool)
    expect(f.deck.map(q => q.answer)).toEqual(['church'])
  })

  it('keeps legacy favorites and mistakes in the ranking when a term has only one context', async () => {
    const db = database([archaeologist,church],[],[['meaning:sa',2,false]],['cloze:c'])
    const rule = { ...custom, count:1 }
    const { stats,deck } = await challengeBank(db,'child','english',rule,pool)
    expect(stats).toMatchObject({ wrong:1,favorites:1 })
    expect(deck[0].answer).toBe('archaeologist')
  })

  it('skips unusable sources instead of falling back to meaning choices or bare text entry', async () => {
    const db = database([{ ...archaeologist,example:'No matching words.' },{ ...church,example:'church and church' }])
    const { deck } = await challengeBank(db,'child','english',{ ...custom,filters:{ wordKind:['F'] } },pool)
    expect(deck).toEqual([])
  })

  it('retains original examples when a receipt cannot be linked to a lesson', async () => {
    const receipts = [{ ...pool.english[0],key:'spelling:ga' },...pool.english]
    const { deck } = await challengeBank(database([]),'child','english',defaults().english,{ ...pool,english:receipts })
    expect(deck).toHaveLength(1)
    expect(deck[0]).toMatchObject({ key:'cloze:meaning:sa', english:{ type:'F' }, answer:'archaeologist' })
  })

  it('deduplicates a shared sentence without merging different examples of one spelling group', async () => {
    const rows = [archaeologist, { ...archaeologist,id:'copy' },
      { ...archaeologist,id:'other',example:'My aunt is an archaeologist.' }]
    const { deck } = await challengeBank(database(rows),'child','english',custom,pool)
    expect(deck.map(q => q.key).sort()).toEqual(['cloze:a','cloze:other'])
  })

  it('reads legacy settings without leaving a hidden filter or changing the saved revision', async () => {
    for (const [old,next] of [['选词义',[]],['例句填空',['F']]] as const) {
      const rules = defaults()
      rules.english = { ...custom,filters:{ stage:['5A'],wordKind:[old] } }
      const db = { from:() => ({ select:vi.fn().mockReturnThis(),eq:vi.fn().mockReturnThis(),
        maybeSingle:async () => ({ data:{ rules,revision:'old' } }) }) } as unknown as Bank['db']
      const settings = await readSettings(db,'child')
      expect(settings.revision).toBe('old')
      expect(settings.rules.english.filters).toEqual({ stage:['5A'],wordKind:next })
    }
  })
})
