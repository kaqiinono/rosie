import { describe, expect, it, vi } from 'vitest'
import { POST } from '@/app/api/workbook/math/route'

const db = vi.hoisted(() => ({
  from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data:null }) }) }) }),
  rpc: vi.fn(async (_name:string, _args:{ p_keys:string[] }) => ({ data:2, error:null })),
}))
vi.mock('@/lib/api-auth', () => ({
  createAdminSupabase: () => db, getUserFromRequest: async () => ({ id:'student' }),
}))

describe('数学练习册计奖', () => {
  it('复判原题，同一正确题组只发一个太阳，排除自评和误报正确的答案', async () => {
    // 地图前三题的正确选项依次为 B、C、A。
    const response = await POST(new Request('https://example.org/api/workbook/math', {
      method:'POST',
      body:JSON.stringify({
        page:'g2a-math-review-map', revision:1, indices:[0,0,1,2], summary:{},
        attempt:{
          answers:{ '0-0':{text:'B'}, '1-0':{text:'A'}, '2-0':{text:'A'} },
          checked:{0:true,1:true,2:true},
          reviews:{0:{result:'正确'},1:{result:'正确'},2:{result:'正确',self:true}},
        },
      }),
    }))
    expect(response.status).toBe(200)
    expect(db.rpc.mock.calls[0][1].p_keys).toEqual(['map:0'])
  })
})
