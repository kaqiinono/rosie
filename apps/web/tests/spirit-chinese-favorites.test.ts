import { describe, expect, it, vi } from 'vitest'
import { resolveCharacterChoice } from '@rosie/chinese/special-bank'
import { challengeBank, type Bank } from '@/lib/spirit-pets/challenge-bank'
import { chineseFavorites } from '@/lib/spirit-pets/challenge-chinese-favorites'
import { defaults } from '@/lib/spirit-pets/challenge-rules'
import type { Pool } from '@/lib/spirit-pets/questions'

function database(rows: [string, string][], history: Bank['evidence']['history'] = [], favorites: string[] = []) {
  const query = {
    select: vi.fn().mockReturnThis(), eq: vi.fn().mockReturnThis(), order: vi.fn().mockReturnThis(),
    range: vi.fn((start: number, end: number) => ({
      returns: async () => ({ data: rows.slice(start, end + 1).map(([book, question_key]) => ({ book, question_key })) }),
    })),
  }
  const db = {
    rpc: async () => ({ data: { history, favorites, pages: {}, previous: [] } }),
    from: vi.fn(() => query),
  }
  return { db: db as unknown as Bank['db'], query }
}

const pool: Pool = {
  day: '2026-12-26', mistakes: [], recent: [], english: [], calc: [], blocks: [], mixed: [], math: [],
  chinese: [['红','hóng'],['花','huā'],['白','bái'],['雪','xuě'],['天','tiān'],['空','kōng']]
    .map(([char,pinyin]) => ({ key: 'g2a::' + char + '::pinyin', char, pinyin, phrases: null })),
}

describe('金宝语文收藏选题', () => {
  it('优先多次答错题，同题两处收藏只计一次，已答对的收藏仅用于补足', async () => {
    const [red, flower, white, snow, sky, air] = pool.chinese.map(q => q.key)
    const { db, query } = database([
      ['g2a','recognize:花:huā'], ['g2a','recognize:白:bái'], ['g2a','recognize:雪:xuě'],
      ['g2a','recognize:空:kōng'], ['g2b','recognize:天:tiān'], ['g2a','recognize:火:huǒ'],
    ], [[red,3,false], [flower,1,false], [air,4,true]], [white])
    const result = await challengeBank(db,'child','chinese',{ ...defaults().chinese, count: 6 },pool)
    expect(query.eq).toHaveBeenCalledWith('user_id','child')
    expect(result.stats).toEqual({ total:6, wrong:2, favorites:2, fresh:1, solved:1 })
    const keys = result.deck.map(q => q.key)
    expect(keys.slice(0,2)).toEqual([red,flower])
    expect(new Set(keys.slice(2,4))).toEqual(new Set([white,snow]))
    expect(keys.slice(4)).toEqual([sky,air])
    expect(result.favorites).toEqual([white])
  })

  it('匹配同字的其他已学组词，未学字和错误读音不进入收藏优先级', async () => {
    const { db } = database([
      ['g2a','choice:g2a::u1-l1::compound::雪花::1::0'],
      ['g2a','choice:g2a::u1-l1::compound::荷花::1::1'],
      ['g2a','recognize:红:hōng'],
    ])
    const chinese = pool.chinese.map(q => q.char === '花' ? { ...q, phrases: ['红花','雪花','荷花'] } : q)
    const result = await challengeBank(db,'child','chinese',{ ...defaults().chinese, count: 1 },{ ...pool,chinese })
    expect(result.stats).toMatchObject({ total:8, favorites:1 })
    expect(result.deck.map(q => q.key)).toEqual(['g2a::花::phrase:雪花'])
  })

  it('分页读取自测、听写和练习册题键，笔顺使用收藏笔次', async () => {
    const { db, query } = database([
      ...Array.from({length:500}, (_,i): [string,string] => ['g1b','write:' + i]),
      ['g2a','review:ex-quiz'], ['g2a','word:红花'], ['g2a','workbook:g2a-cn-1:0'],
      ['g2a','special:g2a:stroke-order:十:2'],
    ])
    const saved = await chineseFavorites(db,'child')
    expect(query.range).toHaveBeenCalledTimes(2)
    expect(saved.keys).toEqual(new Set(['review:quiz','special:g2a:word:红花','workbook:g2a-cn-1:0']))
    const { choice } = resolveCharacterChoice({
      kind:'stroke-order', key:'g2a:stroke-order:十', answer:'十', before:'', after:'', unit:1, title:'笔顺',
      choicePool:{ answers:['横','竖'], distractors:['横','竖','撇','捺'] },
    }, '00000000000000000000', saved.strokes.get('special:g2a:stroke-order:十'))
    expect(choice).toMatchObject({ strokeNumber:2, correct:'竖' })
  })
})
