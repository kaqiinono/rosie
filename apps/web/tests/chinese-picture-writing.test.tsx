import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { writingExample, writingStories } from '../../../packages/chinese/src/final-review/picture-writing'
import { expressionItems } from '../../../packages/chinese/src/final-review/expression-review'
import { PictureWritingGroup } from '../../../packages/chinese/src/final-review/PictureWriting'
import { PrintSheets } from '../../../packages/chinese/src/final-review/PrintSheets'
import { findItems } from '../../../packages/chinese/src/final-review/sections'
import { ReviewPractice } from '../../../packages/chinese/src/final-review/ReviewPractice'

const items = expressionItems.filter(item => item.story)
afterEach(cleanup)

it('示范不入队，每幅图有内容，两档范文共用一个选练题号，保留双图题', () => {
  expect(items).toHaveLength(14)
  expect(new Set(items.map(item => item.id)).size).toBe(items.length)
  expect(items.map(item => item.story)).toEqual(writingStories)
  expect(expressionItems.find(item => item.id === 'picture-story')?.write).toBe(true)
  expect(writingExample.parts[0]).toBe('一天，两只小猴在河边开心地放风筝。')
  expect(items.some(item => item.story === writingExample)).toBe(false)
  for (const item of items) {
    expect(item).toMatchObject({ topic: 'expression', write: true, priority: 'extra' })
    expect(item.answer).toBe(item.story!.parts.join(''))
  }
  for (const story of [writingExample, ...writingStories]) {
    const asset = readFileSync(resolve(__dirname, '../public/chinese/picture-writing', story.slug + '.webp'))
    expect(asset.toString('ascii', 8, 12)).toBe('WEBP')
    const words = story.idioms.map(([word]) => word)
    expect(new Set(words).size).toBe(4)
    for (const [word, example] of story.idioms) {
      expect(word).toHaveLength(4)
      expect(example).toContain(word)
    }
    expect(story.actions).toHaveLength(3)
    for (const parts of [story.parts, story.advanced]) {
      expect(parts).toHaveLength(4)
      expect(parts.every(part => part.trim())).toBe(true)
      expect(parts[0]).toMatch(/^[^。！？]+地[^。！？]+。$/)
      expect(parts.join('')).not.toMatch(/[\r\n]/)
      if (story.help) expect(parts[3]).toMatch(/谢谢.*好朋友/)
    }
    expect(story.parts.join('').length).toBeLessThan(story.advanced.join('').length)
  }
})

it('写之前只给题图和选词，按需查看例句，切换范文保留作答且只在自评时记录', () => {
  const item = items[0]
  const story = item.story!
  const mark = vi.fn()
  render(<ReviewPractice item={item} remaining={1} saving={false} onMark={mark} />)
  const input = screen.getByLabelText('我的写话')
  fireEvent.change(input, { target: { value: '周日早上，小明和小狗在院子里高兴地玩球。' } })
  expect(screen.getByAltText(story.alt)).toBeInTheDocument()
  expect(screen.queryByText('参考写话')).toBeNull()
  const [word, example] = story.idioms[0]
  expect(screen.queryByText(example)).toBeNull()
  fireEvent.click(screen.getByText(word))
  expect(screen.getByText(example)).toBeInTheDocument()
  fireEvent.click(screen.getByText('写好了，看范文'))
  expect(screen.getByText(story.parts[0]).parentElement).toHaveTextContent(story.parts.join(''))
  fireEvent.click(screen.getByRole('radio', { name: '高阶' }))
  expect(screen.getByText(story.advanced[0]).parentElement).toHaveTextContent(story.advanced.join(''))
  expect(input).toHaveValue('周日早上，小明和小狗在院子里高兴地玩球。')
  expect(mark).not.toHaveBeenCalled()
  fireEvent.click(screen.getByText('再练练'))
  expect(mark).toHaveBeenCalledWith('weak')
})

it('示范可点开心地查看心情提示，单题入口精确选题', () => {
  const practice = vi.fn()
  render(<PictureWritingGroup items={items.slice(0, 2)} disabled={false} results={{}} practice={practice} />)
  fireEvent.click(screen.getByRole('button', { name: '练习' + items[1].title }))
  expect(practice).toHaveBeenCalledWith([items[1]])
  fireEvent.click(screen.getByText('看示范'))
  fireEvent.click(screen.getByRole('button', { name: '开心地' }))
  expect(screen.getByText(/一个词写出了两点/)).toBeInTheDocument()
  expect(practice).toHaveBeenCalledTimes(1)
})

it('放大时可逐幅看图，关闭后自己的句子还在', async () => {
  const item = items[0]
  render(<ReviewPractice item={item} remaining={1} saving={false} onMark={vi.fn()} />)
  const input = screen.getByLabelText('我的写话')
  fireEvent.change(input, { target: { value: '我写的开头' } })
  fireEvent.click(screen.getByLabelText('放大看图：' + item.title))
  const dialog = screen.getByRole('dialog')
  expect(dialog.querySelectorAll('img')).toHaveLength(4)
  fireEvent.keyDown(dialog, { key: 'Escape' })
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(input).toHaveValue('我写的开头')
})

it('从专项练习直达看图写话，独立续练双图和四幅图，跳过已练并在换组前确认', async () => {
  const save = vi.fn().mockResolvedValue(true)
  const saveReview = vi.fn().mockResolvedValue(true)
  const pictureQueue: string[] = []
  const pair = expressionItems.find(item => item.id === 'picture-story')!
  vi.doMock('../../../packages/chinese/src/context/ChineseContext', () => ({
    useChineseContext: () => ({ user: { id: 'child' }, bookSlug: 'g2a', lessonGroups: [], chars: [],
      reviewHolds: [], isCharDataReady: true }),
  }))
  vi.doMock('../../../packages/chinese/src/final-review/useReviewProgress', () => ({
    useReviewProgress: (_userId: string, pictureOnly = false) => ({
      results: { [items[0].id]: 'self' }, ready: true,
      queue: pictureOnly ? pictureQueue : ['read-express-animal'],
      save: pictureOnly ? save : saveReview,
    }),
  }))
  vi.doMock('../../../packages/chinese/src/final-review/useFormalHistory', () => ({
    useFormalHistory: () => ({ mistakes: [], missed: [], completed: 0, pendingCount: 0, resumeId: 'draft' }),
  }))
  const { ChineseFinalReviewPage } = await import('../../../packages/chinese/src/final-review/ChineseFinalReviewPage')
  const { rerender } = render(<ChineseFinalReviewPage dailyWords={[]} />)
  expect(screen.getByText('分项自测')).toBeInTheDocument()
  expect(screen.getByText('上次还剩 1 题')).toBeInTheDocument()
  expect(screen.queryByRole('link', { name: /看图写话/ })).toBeNull()
  expect(screen.queryByText('继续手写')).toBeNull()
  rerender(<ChineseFinalReviewPage dailyWords={[]} pictureOnly />)
  expect(screen.getByText('已练 1 / 15')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: '练习' + pair.title })).toBeInTheDocument()
  expect(screen.getAllByRole('button', { name: /^练习/ })).toHaveLength(15)
  fireEvent.click(screen.getByText('按顺序练'))
  await waitFor(() => expect(save).toHaveBeenCalledWith([pair.id, ...items.slice(1).map(item => item.id)]))
  cleanup()
  save.mockClear()
  pictureQueue.push(pair.id)
  render(<ChineseFinalReviewPage dailyWords={[]} pictureOnly />)
  expect(screen.getByRole('button', { name: '继续练习' })).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: '练习' + items[0].title }))
  expect(screen.getByText('上次练习还没完成')).toBeInTheDocument()
  expect(save).not.toHaveBeenCalled()
  fireEvent.click(screen.getByText('按新范围开始'))
  await waitFor(() => expect(save).toHaveBeenCalledWith([items[0].id]))
  expect(saveReview).not.toHaveBeenCalled()
  vi.doUnmock('../../../packages/chinese/src/final-review/useFormalHistory')
  vi.doUnmock('../../../packages/chinese/src/context/ChineseContext')
  vi.doUnmock('../../../packages/chinese/src/final-review/useReviewProgress')
})

it('搜索高阶范文，知识总结和错题复习单均含题图和双阶范文', () => {
  const story = items[0].story!
  expect(findItems(items, story.advanced.join(''), [7])).toEqual([items[0]])
  for (const kind of ['当前专项', '错题复习单'] as const) {
    const { container, unmount } = render(<PrintSheets items={[items[0]]} weak={[items[0]]} coverage={[]} kind={kind} />)
    expect(screen.getByAltText(story.alt)).toHaveAttribute('loading', 'eager')
    expect(container).toHaveTextContent(story.parts.join(''))
    expect(container).toHaveTextContent(story.advanced.join(''))
    unmount()
  }
})
