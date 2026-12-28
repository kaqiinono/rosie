import { act, render, renderHook, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { companionDefaults } from '@rosie/core/companion'
import { capturePracticeGain } from '@rosie/rewards/practice-gains'
import { SpiritCompanion } from '@rosie/spirit-pets'
import { usePracticeGains } from '@/components/spirit-pets/usePracticeGains'

const db = vi.hoisted(() => ({ rpc: vi.fn(), owner:'first' }))
vi.mock('@rosie/core', async original => ({
  ...await original<typeof import('@rosie/core')>(),
  supabase: db,
  useAuth: () => ({ user: { id:db.owner } }),
}))

describe('练习灵宠回执', () => {
  beforeEach(() => {
    db.owner = 'first'
    db.rpc.mockReset().mockResolvedValue({ data:{ id:'a', amount:1, gain:0.5 }, error:null })
  })

  it('同一笔云朵在提交、补判时只计一次实际经验', async () => {
    const { result } = renderHook(() => usePracticeGains('chinese','special'))
    const receive = capturePracticeGain('first','chinese','special')
    await act(async () => { receive('special:1'); receive('special:1') })
    expect(result.current.total).toBe(0.5)
    expect(result.current.pulse.serial).toBe(1)
    expect(result.current.last?.amount).toBe(1)
  })

  it('切换账号后清空上个账号的累计经验和奖励提示，忽略迟到的回执', async () => {
    const { result, rerender } = renderHook(() => usePracticeGains('chinese','workbook'))
    const receive = capturePracticeGain('first','chinese','workbook')
    await act(async () => { receive('workbook:a:1') })
    expect(result.current.total).toBe(0.5)
    db.owner = 'second'
    rerender()
    await act(async () => { receive('workbook:a:2') })
    expect(result.current.total).toBe(0)
    expect(result.current.last).toBeUndefined()
    expect(result.current.pulse.serial).toBe(0)
  })

  it.each(['math','chinese'] as const)('%s 五段环仅在本阶完成时全部点亮', subject => {
    const view = (percent:number) => <SpiritCompanion id={subject === 'math' ? 'xuanwu' : 'qinglong'}
      stage={1} nick="伙伴" prefs={{ ...companionDefaults, speech:false }} subject={subject}
      pulse={{ signal:'answer_correct', serial:1, streak:1 }}
      experience={{ learner:'伙伴', level:1, total:0.5, percent }} />
    const { rerender } = render(view(99))
    const segments = () => [...screen.getByRole('img',{ name:/等级进度/ }).querySelectorAll('circle')]
    expect(segments()).toHaveLength(5)
    expect(screen.getByText(/本轮 \+0.5 EXP/)).toBeVisible()
    expect(segments()[4].getAttribute('stroke')).not.toBe(segments()[0].getAttribute('stroke'))
    rerender(view(100))
    expect(segments().every(segment => segment.getAttribute('stroke') === segments()[0].getAttribute('stroke'))).toBe(true)
  })
})
