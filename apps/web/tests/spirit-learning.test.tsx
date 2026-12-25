import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { ids, PetTouch, practiceXp, Talent, talents } from '@rosie/spirit-pets'
import { Theme } from '@rosie/ui/themes'
import { advanceDays, frames, practice, sample } from '@/components/spirit-pets/previewGrowth'

describe('灵宠练习成长', () => {
  it('按实际所得计算经验和白泽分享，番茄仅计入九尾狐', () => {
    expect(practiceXp('star', 3)).toEqual({ gain: 0.6, share: 0.15 })
    expect(practiceXp('moon', 8)).toEqual({ gain: 8, share: 2 })
    expect(practiceXp('sun', 2)).toEqual({ gain: 10, share: 2.5 })
    expect(practiceXp('cloud', 1)).toEqual({ gain: 1, share: 0.25 })
    expect(practiceXp('tomato', 1)).toEqual({ gain: 5, share: 0 })
  })

  it('模拟大额练习每次只升一级并保留超额经验', () => {
    const first = practice({}, 1, 'moon', 70)
    expect(first.unicorn).toMatchObject({ points: 70, peak: 2 })
    expect(frames(first).unicorn).toBe(199)
    expect(first.baize?.points).toBe(17.5)
    const second = practice(first, 1, 'moon', 1)
    expect(second.unicorn).toMatchObject({ points: 71, peak: 3 })
    expect(frames(second).unicorn).toBe(211)
  })

  it('模拟一周退化，恢复需要两个连续练习日，同日练习不重复计天', () => {
    const idle = advanceDays(sample, 7, false)
    expect(idle.baize).toMatchObject({ points: 314, peak: 4, lost: 1, satiety: 0 })
    const repeated = practice(practice(idle, 8, 'star', 5), 8, 'cloud', 1)
    expect(repeated.baize).toMatchObject({ lost: 1, recovery: 1 })
    expect(advanceDays(repeated, 2, false).baize?.recovery).toBe(0)
    const recovered = practice(advanceDays(repeated, 1, false), 9, 'moon', 2)
    expect(recovered.baize).toMatchObject({ points: 315, lost: 0, recovery: 0 })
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
