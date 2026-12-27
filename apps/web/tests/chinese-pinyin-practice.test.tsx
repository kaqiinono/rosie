import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { buildReview } from '../../../packages/chinese/src/final-review/bank'
import { ReviewPractice } from '../../../packages/chinese/src/final-review/ReviewPractice'
import { LESSON_CHARS } from '../../../packages/chinese/src/utils/g2a/lesson-chars'

const bank = buildReview(LESSON_CHARS, [], [], [['乌龟']])
const tadpole = bank.byId.get('recognize-u1-l1-蚪-dǒu')!
const turtle = bank.words.optional.find(item => item.title === '乌龟')!
const button = (name: string) => screen.getByRole('button', { name }) as HTMLButtonElement
const click = (name: string) => fireEvent.click(button(name))
const draftKey = 'test:review:spelling'

afterEach(() => {
  cleanup()
  localStorage.removeItem(draftKey)
})

describe('分项自测拼音作答', () => {
  it('原题号保留课内音，辨别多音字，已暂停的例句不会再显示', () => {
    const chars = bank.items.filter(item => item.topic === 'recognize')
    expect(chars).toHaveLength(482)
    expect(chars.every(item => item.spelling && !item.oral && !item.choices)).toBe(true)
    expect(tadpole.spelling?.context).toBe('池塘里有一群小蝌蚪。')
    expect(bank.byId.get('recognize-u6-l15-担-dàn')?.spelling?.context).toBe('重担')
    const held = buildReview(LESSON_CHARS, [], ['text:u1-l1:小蝌蚪', 'recognize:u1-l1:蝌'], [])
    expect(held.byId.get(tadpole.id)?.spelling?.context).not.toContain('小蝌蚪')
    expect(held.items.some(item => item.title === '蝌' && item.topic === 'recognize')).toBe(false)
  })

  it('填齐前隐藏答案，按格撤回并补空，选完声调自动提交', () => {
    const mark = vi.fn()
    const next = vi.fn()
    const props = { item: tadpole, remaining: 1, saving: false, onMark: mark, draftKey }
    const view = render(<ReviewPractice {...props} />)
    expect(view.container.textContent).not.toContain('dǒu')
    expect(screen.queryByText('录音听一听')).toBeNull()
    expect(screen.queryByText('看知识点')).toBeNull()
    expect(within(screen.getByRole('group', { name: '备选字母' })).getAllByRole('button')).toHaveLength(6)
    click('d')
    click('u')
    click('o')
    click('撤回第2格 u')
    click('退格')
    click('o')
    click('u')
    expect(button('提交答案').disabled).toBe(true)
    expect(mark).not.toHaveBeenCalled()
    click('三声')
    expect(mark).toHaveBeenCalledTimes(1)
    expect(mark).toHaveBeenCalledWith('correct')
    view.rerender(<ReviewPractice {...props} remaining={0} onContinue={next} />)
    expect(screen.getByText('拼对啦！')).toBeTruthy()
    click('完成')
    expect(next).toHaveBeenCalledTimes(1)
  })

  it('续练保留词内位置和选择，整词填齐自动判分，答错再拼不覆盖首答', () => {
    const mark = vi.fn()
    const props = { item: turtle, remaining: 2, saving: false, onMark: mark, draftKey }
    const start = render(<ReviewPractice {...props} />)
    expect(start.container.textContent).not.toContain('wū')
    click('w')
    click('u')
    click('一声')
    expect(mark).not.toHaveBeenCalled()
    click('g')
    click('二声')
    start.unmount()
    const view = render(<ReviewPractice {...props} />)
    expect(button('撤回第1格 g')).toBeTruthy()
    expect(button('二声').getAttribute('aria-pressed')).toBe('true')
    click('u')
    expect(mark).not.toHaveBeenCalled()
    click('i')
    expect(mark).toHaveBeenCalledWith('wrong')
    view.rerender(<ReviewPractice {...props} remaining={1} onContinue={vi.fn()} />)
    expect(screen.getByText('再看看声调')).toBeTruthy()
    expect(screen.getByText('guí')).toBeTruthy()
    expect(screen.getByText('guī')).toBeTruthy()
    click('再拼一次')
    for (const name of ['w', 'u', '一声', 'g', 'u', 'i', '一声']) click(name)
    expect(screen.getByText('拼对啦！')).toBeTruthy()
    expect(mark).toHaveBeenCalledTimes(1)
  })

  it('保存未成功时恢复已核对的首答，重新提交同一个结果', () => {
    const mark = vi.fn()
    const props = { item: tadpole, remaining: 1, saving: false, onMark: mark, draftKey }
    const view = render(<ReviewPractice {...props} />)
    for (const name of ['d', 'u', 'o', '三声']) click(name)
    view.unmount()
    render(<ReviewPractice {...props} />)
    expect(screen.getByText('字母有误')).toBeTruthy()
    expect(screen.getByText('声调正确')).toBeTruthy()
    expect(screen.queryByText('再拼一次')).toBeNull()
    expect(mark.mock.calls).toEqual([['wrong']])
    click('重新提交')
    expect(mark.mock.calls).toEqual([['wrong'], ['wrong']])
  })
})
