// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'
import { POST } from '@/app/api/chinese/parent-reviews/route'

const { insert, find } = vi.hoisted(() => ({
  insert:vi.fn(async (_row:unknown) => ({error:null})),find:vi.fn(),
}))
vi.mock('@/lib/api-auth', () => ({
  lookupUserFromRequest:async () => ({user:{id:'owner'}}),
  createAdminSupabase:() => ({from:() => ({
    select(){return this},eq(){return this},maybeSingle:find,insert,
  })}),
}))
vi.mock('@/lib/chinese-picture-writing', () => ({reviewPicture:vi.fn()}))
vi.mock('@/lib/handwriting-vision', () => ({runHandwritingModel:vi.fn()}))
vi.mock('@/lib/chinese-special-practice', () => ({
  isRecord:(v:unknown) => !!v && typeof v === 'object' && !Array.isArray(v),
  parseId:(id:string) => id, SpecialError:class extends Error {}, requireParent:vi.fn(),
}))

const ink = {text:'',hint:'有些笔画很相似，暂时分不清。',strokes:[[{x:12,y:100},{x:256,y:200}]],width:1000}
const original = {id:'review',action:'submit',source:'workbook',answer:'□　□上',question_key:'g2a-cn-1:12',
  evidence:{cells:[ink,ink,{...ink,text:'上'}]}}
function request(data:object) {
  return POST(new Request('https://example.org/api/chinese/parent-reviews',{method:'POST',body:JSON.stringify(data)}))
}

describe('原卷送批题目校验', () => {
  it('按目录和题号解析第 13 题，保留原笔迹和开放题示例', async () => {
    find.mockResolvedValue({data:null})
    const response = await request(original)
    expect(response.status).toBe(200)
    expect(insert).toHaveBeenCalledWith(expect.objectContaining({user_id:'owner',evidence:original.evidence}))
    find.mockResolvedValueOnce({data:original})
    const detail = await request({id:original.id,action:'detail'})
    expect(await detail.json()).toMatchObject({
      title:expect.stringContaining('第 13 题'),prompt:'加偏旁再组词 · 上',reference:expect.stringContaining('让 让座'),
    })
  })
  it('不接受选择题、错误页键、非语文题或缺失原稿，保留阅读送批', async () => {
    find.mockResolvedValue({data:null})
    for (const question_key of ['g2a-cn-1:10','g2a-cn-1:38','g2a-math-2:1','g2a-cn-1:012','g2a-cn-1:12:0']) {
      expect((await request({...original,question_key})).status).toBe(400)
    }
    expect((await request({...original,evidence:{cells:[ink]}})).status).toBe(400)
    expect((await request({...original,evidence:{}})).status).toBe(400)
    expect((await request({...original,evidence:{cells:[ink,ink,{...ink,hint:3}]}})).status).toBe(400)
    expect((await request({...original,question_key:'g2a-cn-reading-5:0',evidence:{cells:[ink]}})).status).toBe(200)
  })
})
