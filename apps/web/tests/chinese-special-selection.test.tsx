import { useState } from 'react'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import type { SectionKey } from '../../../packages/chinese/src/final-review/sections'
import SpecialScopeFields, { StartPracticeButton, type ReviewMode } from '../../../packages/chinese/src/special/SpecialScopeFields'
import { defaultSpecialScope } from '../../../packages/chinese/src/special/selection'

afterEach(cleanup)

function Selection() {
  const [scope, setScope] = useState(() => defaultSpecialScope('g2a'))
  const [mode, setMode] = useState<ReviewMode>('formal')
  const [sections, setSections] = useState<SectionKey[]>([])
  return <SpecialScopeFields scope={scope} disabled={false} onChange={setScope}
    review={{ mode, sections, onSelect(next, keys) { setMode(next); setSections(keys) }, controls: <span>自测设置</span> }}
    pageFooter={<StartPracticeButton disabled={false} loading={false} onClick={vi.fn()} />} />
}

const button = (name: string) => screen.getByRole('button', { name })
const click = (name: string) => fireEvent.click(button(name))
const selected = (name: string) => within(screen.getByRole('group', { name }))
  .queryAllByRole('button', { pressed: true }).map(item => item.getAttribute('aria-label'))

it('二上手写八项和自测十类都可多选，全选和取消全选只作用于当前组', () => {
  render(<Selection />)
  expect(screen.getByRole('link', { name: '全册总结' })).toHaveAttribute('href', '/chinese/g2a/special?view=summary')
  click('会写字部首')
  expect(selected('手写练习')).toEqual(['看拼音写字', '会写字部首'])
  click('手写练习，全选')
  expect(selected('手写练习')).toHaveLength(8)
  click('手写练习，取消全选')
  expect(selected('手写练习')).toEqual([])

  click('会写词书写')
  click('阅读理解')
  click('拼音与字音')
  expect(selected('分项自测')).toEqual(['拼音与字音', '阅读理解'])
  expect(selected('手写练习')).toEqual([])
  expect(screen.getByText('自测设置')).toBeInTheDocument()
  expect(screen.queryByText('练习顺序')).toBeNull()
  expect(button('开始练习')).toBeEnabled()
  click('分项自测，全选')
  expect(selected('分项自测')).toHaveLength(10)
  expect(button('看图写话')).toHaveAttribute('aria-pressed', 'false')
  click('分项自测，取消全选')
  expect(selected('分项自测')).toEqual([])

  click('查字典')
  click('古诗词默写')
  expect(selected('分项自测')).toEqual([])
  expect(selected('手写练习')).toEqual(['古诗词默写'])
  expect(screen.getByText('练习顺序')).toBeInTheDocument()
  expect(screen.queryByText('自测设置')).toBeNull()
})

it('修改单元课次不切换题组，看图写话单选时保留并锁定原范围', () => {
  render(<Selection />)
  click('分项自测，全选')
  click('第二单元')
  const lessons = screen.getByRole('switch', { name: '指定课次' })
  fireEvent.click(lessons)
  const lesson = '第 1 课 小蝌蚪找妈妈'
  click(lesson)
  expect(selected('分项自测')).toHaveLength(10)
  expect(selected('手写练习')).toEqual([])

  const picture = button('看图写话')
  expect(picture.parentElement).toHaveClass('grid-cols-2')
  expect(picture.nextElementSibling).toBe(button('口语交际与写话'))
  click('看图写话')
  expect(button('看图写话')).toHaveAttribute('aria-pressed', 'true')
  expect(selected('分项自测')).toEqual(['看图写话'])
  expect(screen.getByText('已选 0/10')).toBeInTheDocument()
  expect(selected('手写练习')).toEqual([])
  expect(button('第二单元')).toBeDisabled()
  expect(lessons).toBeDisabled()
  expect(button(lesson)).toBeDisabled()
  expect(button('开始练习')).toBeEnabled()

  click('手写练习，全选')
  expect(button('看图写话')).toHaveAttribute('aria-pressed', 'false')
  expect(selected('手写练习')).toHaveLength(8)
  expect(selected('选择单元')).toEqual(['第一单元', '第二单元'])
  expect(lessons).toBeEnabled()
  expect(button(lesson)).toBeEnabled()
  expect(button(lesson)).toHaveAttribute('aria-pressed', 'true')
})

it('计划编辑仅展示正式练习内容', () => {
  render(<SpecialScopeFields scope={defaultSpecialScope('g2a')} disabled={false} onChange={vi.fn()} />)
  expect(screen.getByRole('group', { name: '练习内容' })).toBeInTheDocument()
  expect(button('看拼音写字')).toHaveAttribute('aria-pressed', 'true')
  expect(screen.queryByRole('group', { name: '分项自测' })).toBeNull()
  expect(screen.queryByRole('button', { name: '看图写话' })).toBeNull()
  expect(screen.queryByRole('link', { name: '全册总结' })).toBeNull()
})

it('共用开始按钮在续练时切换名称，禁用时不触发操作', () => {
  const start = vi.fn()
  const { rerender } = render(<StartPracticeButton loading={false} disabled onClick={start} />)
  click('开始练习')
  expect(start).not.toHaveBeenCalled()
  rerender(<StartPracticeButton loading={false} disabled={false} resume onClick={start} />)
  click('继续练习')
  expect(start).toHaveBeenCalledOnce()
})

it('自测平铺各类题组，练习和错题按所选题组并集出题，看图写话独立续练', async () => {
  const regular = vi.fn(async (_ids: string[]) => false)
  const pictures = vi.fn(async (_ids: string[]) => false)
  const dictionary = 'lang-dictionary-u1-l3-yin'
  const pronunciation = 'lang-polyphone-u1-l3-knowledge'
  const text = 'read-u1-l3-seeds'
  const results = { [dictionary]: 'wrong', [pronunciation]: 'weak', [text]: 'weak' }
  const queue: string[] = []
  vi.doMock('../../../packages/chinese/src/context/ChineseContext', () => ({
    useChineseContext: () => ({ lessonGroups: [], chars: [], reviewHolds: [], isCharDataReady: true }),
  }))
  vi.doMock('../../../packages/chinese/src/final-review/useReviewProgress', () => ({
    useReviewProgress: (_userId: string, picture: boolean, shared: string[] = []) => ({
      logKey: picture ? 'picture' : 'custom', run: 1, pictureOnly: picture,
      ready: true, saving: false, results: picture ? {} : { ...Object.fromEntries(shared.map(id => [id, 'done'])), ...results },
      queue: picture ? [] : queue, completed: 2, skip: true, save: picture ? pictures : regular,
    }),
  }))
  const { default: ReviewControls } = await import('../../../packages/chinese/src/final-review/ReviewControls')
  const scope = { ...defaultSpecialScope('g2a'), lessonKeys: ['u1-l3'] }
  const history = { pendingCount: 0, completed: 0, mistakes: [], missed: [], retry: vi.fn() }
  const props = { userId: 'child', scope, history, disabled: false }
  const { rerender } = render(<ReviewControls {...props} key="training" mode="training" selected={['sounds']} />)
  expect(screen.queryByRole('combobox')).toBeNull()
  rerender(<ReviewControls {...props} key="training" mode="training" selected={['sounds', 'dictionary', 'text']} />)
  expect(button('全部')).toHaveAttribute('aria-pressed', 'true')
  expect(regular).not.toHaveBeenCalled()
  expect(screen.queryByText('每组题量')).toBeNull()
  const skip = screen.getByRole('switch', { name: '跳过已练' })
  expect(skip).toHaveAttribute('aria-checked', 'true')
  click('开始练习')
  await waitFor(() => expect(regular).toHaveBeenCalledOnce())
  const unseen = regular.mock.calls[0][0]
  expect(unseen).toContain('ex-lang-polyphone-u1-l3-wei')
  expect(unseen.some(id => [dictionary, pronunciation, text].includes(id.replace(/^ex-/, '')))).toBe(false)
  regular.mockClear()
  fireEvent.click(skip)
  click('开始练习')
  const ids = regular.mock.calls[0][0]
  expect(ids).toEqual(expect.arrayContaining([dictionary, pronunciation, text, 'ex-lang-polyphone-u1-l3-wei']))
  expect(ids.every(id => id.includes('u1-l3-'))).toBe(true)

  click('课文里的多音字')
  click('轻声、儿化和易错音')
  click('音序和音节')
  expect(button('全部')).toHaveAttribute('aria-pressed', 'false')
  expect(selected('拼音与字音')).toEqual(['课文里的多音字', '轻声、儿化和易错音'])
  expect(selected('查字典')).toEqual(['音序和音节'])
  expect(selected('课文重点')).toEqual([])
  click('开始练习')
  expect(regular.mock.calls[1][0].slice().sort()).toEqual(ids.filter(id => id !== text).sort())
  click('错题重练 2')
  expect(regular.mock.calls[2][0].slice().sort()).toEqual([dictionary, pronunciation].sort())

  click('全部')
  expect(selected('拼音与字音')).toEqual([])
  expect(selected('查字典')).toEqual([])
  expect(button('错题重练 3')).toBeEnabled()
  click('音序和音节')
  click('音序和音节')
  expect(button('全部')).toHaveAttribute('aria-pressed', 'true')
  click('开始练习')
  expect(regular).toHaveBeenLastCalledWith(ids, {}, false)

  // 暂停后从手写完成其中一题，即使改选了别的课次，也应续练原题单中剩下的题。
  queue.push('word-海洋', 'ex-lang-polyphone-u1-l3-wei')
  rerender(<ReviewControls {...props} key="resume" mode="training" selected={['dictionary']}
    history={{ ...history, sharedIds: ['word-海洋'] }} />)
  expect(screen.getByText('本次已完成 2 / 3 题')).toBeInTheDocument()
  expect(button('继续练习')).toBeEnabled()

  rerender(<ReviewControls {...props} key="picture" mode="picture" selected={[]} />)
  expect(pictures).not.toHaveBeenCalled()
  click('开始练习')
  await waitFor(() => expect(pictures).toHaveBeenCalledOnce())
  const writing = pictures.mock.calls[0][0]
  expect(writing).toHaveLength(14)
  expect(writing[0]).toBe('four-pictures-red-ball')
  expect(writing[13]).toBe('four-pictures-paper-plane')
  expect(writing.every(id => id.startsWith('four-pictures-'))).toBe(true)
  expect(regular).toHaveBeenCalledTimes(4)
  vi.doUnmock('../../../packages/chinese/src/context/ChineseContext')
  vi.doUnmock('../../../packages/chinese/src/final-review/useReviewProgress')
})
