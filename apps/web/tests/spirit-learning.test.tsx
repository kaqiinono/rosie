import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { evolutionSummary, ids, PetTouch, practiceXp, SpiritEvolution, Talent, talents, type EvolutionEvent } from '@rosie/spirit-pets'
import { Theme } from '@rosie/ui/themes'
import { quoteRosieExchange } from '@rosie/rewards'
import { advanceDays, frames, practice, sample } from '@/components/spirit-pets/previewGrowth'

describe('灵宠练习成长', () => {
  it('按实际所得计算经验和白泽分享，番茄仅计入九尾狐', () => {
    expect(practiceXp('star', 3)).toEqual({ gain: 0.2, share: 0.05 })
    expect(practiceXp('star', 15)).toEqual({ gain: 1, share: 0.25 })
    expect(practiceXp('star', 68)).toEqual({ gain: 4.53, share: 1.13 })
    expect(quoteRosieExchange({ star: 15, moon: 0, sun: 0, cloud: 0 })).toBe(3)
    expect(practiceXp('moon', 10)).toEqual({ gain: 1, share: 0.25 })
    expect(practiceXp('moon', 80)).toEqual({ gain: 8, share: 2 })
    expect(practiceXp('sun', 2)).toEqual({ gain: 4, share: 1 })
    expect(practiceXp('cloud', 1)).toEqual({ gain: 1, share: 0.25 })
    expect(practiceXp('cloud', 41)).toEqual({ gain: 40.5, share: 10.125 })
    expect(practiceXp('tomato', 1)).toEqual({ gain: 3.33, share: 0 })
  })

  it('模拟大额练习达到每日上限后不再重复增加经验', () => {
    const first = practice({}, 1, 'moon', 200)
    expect(first.unicorn).toMatchObject({ points: 15, peak: 1 })
    expect(frames(first).unicorn).toBe(30)
    expect(first.baize?.points).toBe(3.75)
    const second = practice(first, 1, 'moon', 1)
    expect(second.unicorn).toMatchObject({ points: 15, peak: 1 })
    expect(frames(second).unicorn).toBe(30)
  })

  it('模拟一周退化，恢复需要两个连续练习日，同日练习不重复计天', () => {
    const idle = advanceDays(sample, 7, false)
    expect(idle.baize).toMatchObject({ points: 314, peak: 4, lost: 1, satiety: 0 })
    const repeated = practice(practice(idle, 8, 'star', 15), 8, 'cloud', 2)
    expect(repeated.baize).toMatchObject({ lost: 1, recovery: 1 })
    expect(advanceDays(repeated, 2, false).baize?.recovery).toBe(0)
    const recovered = practice(advanceDays(repeated, 1, false), 9, 'moon', 20)
    expect(recovered.baize).toMatchObject({ points: 315.25, lost: 0, recovery: 0 })
  })
})

describe('正式进化与回放', () => {
  const event: EvolutionEvent = { id: 'first', pet: 'baize', before: 99, after: 104, gain: 2.5, reason: 'practice' }

  it('跳过与重播保留昵称和实际经验，只有继续学习才关闭', async () => {
    const finish = vi.fn()
    render(<Theme><SpiritEvolution event={event} nick="小白" finish={finish} finishText="继续学习" /></Theme>)
    fireEvent.click(await screen.findByRole('button', { name: '跳过动画' }))
    expect(screen.getByRole('status')).toHaveTextContent('小白说')
    expect(screen.getByRole('status')).toHaveTextContent('练习成长 · +2.5 EXP · 本阶进度 4%')
    expect(screen.queryByRole('button', { name: '下一阶' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: '再看一次' }))
    expect(finish).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: '跳过动画' }))
    fireEvent.click(screen.getByRole('button', { name: '继续学习' }))
    expect(finish).toHaveBeenCalledTimes(1)
  })

  it('减少动画时直接显示历史跨级形态、满级守护和相册入口', async () => {
    render(<Theme><SpiritEvolution event={{ ...event, before: 599, after: 700 }} nick="小白" reduce
      guardian="设置守护" history="回顾成长" finish={vi.fn()} /></Theme>)
    expect(await screen.findByText(/守护神觉醒/)).toBeVisible()
    expect(screen.getByText(/Lv.7 ·/)).toBeVisible()
    expect(screen.getByText(/Lv.8 ·/)).toBeVisible()
    expect(screen.getByText(/设置守护/)).toHaveTextContent('回顾成长')
    expect(screen.queryByRole('button', { name: '再看一次' })).toBeNull()
    expect(screen.queryByRole('button', { name: '跳过动画' })).toBeNull()
  })

  it('恢复形态只显示本次练习所得，不把等级差当经验', () => {
    const restored = { ...event, reason: 'restore' as const, before: 100, after: 200 }
    expect(evolutionSummary(restored)).toContain('+2.5 EXP')
    expect(evolutionSummary({ ...restored, gain: undefined })).not.toContain('EXP')
  })
})

describe('灵宠互动', () => {
  it('摸摸能读取对应宠物的互动配置并增加开心值', () => {
    render(<Theme><PetTouch id="baize" stage={4} nick="朵朵" reduce /></Theme>)
    fireEvent.click(screen.getByRole('button', { name: '摸摸朵朵' }))
    expect(screen.getByRole('img', { name: '开心值 1 / 5' })).toBeVisible()
  })

  it.each(ids)('%s 装备专属技能才显示动效，减少动画时保留徽记', id => {
    const outfit = { effect: id + '_skill' }
    const { container, rerender } = render(<Talent id={id} />)
    expect(container).toBeEmptyDOMElement()
    rerender(<Talent id={id} outfit={outfit} />)
    expect(screen.getByRole('status')).toHaveTextContent(talents[id][0])
    expect(container.querySelector('.spirit-cast-art path')).toBeInTheDocument()
    rerender(<Talent id={id} outfit={outfit} reduce />)
    expect(container.querySelector('.spirit-cast-art')).toBeNull()
    expect(screen.getByRole('status')).toHaveTextContent(talents[id][0])
  })
})
