import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import PracticeSetup from '@rosie/english/components/words/PracticeSetup'

const words = [{ unit: 'U1', lesson: 'L1', word: 'book', explanation: 'a written work' }]

describe('ordinary practice level switch', () => {
  it('keeps manual choices while switching and forwards preview and tile preferences', async () => {
    const user = userEvent.setup()
    const onStart = vi.fn()
    const onStartByLevel = vi.fn()
    render(<PracticeSetup words={words} scopeLabel="U1L1" onStart={onStart}
      onStartByLevel={onStartByLevel} onPrint={vi.fn()} />)
    const toggle = screen.getByRole('switch', { name: '按等级出题' })
    const start = screen.getByRole('button', { name: /开始练习/ })
    expect(toggle).not.toBeChecked()
    await user.click(screen.getByRole('button', { name: /A\. 释义/ }))
    expect(screen.getByRole('button', { name: /打印/ })).toBeInTheDocument()

    await user.click(toggle)
    expect(screen.queryByRole('group', { name: '练习题型' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /打印/ })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /糖果造型/ }))
    await user.click(screen.getByRole('switch', { name: '预览卡片' }))
    await user.click(start)
    expect(onStartByLevel).toHaveBeenCalledWith(true, 'candy', 'auto')
    expect(onStart).not.toHaveBeenCalled()

    await user.click(toggle)
    await user.click(start)
    expect(onStart).toHaveBeenCalledWith(['C'], true, 'candy')
  })

  it('allows starting without manual types and retrying a failed level read', async () => {
    const user = userEvent.setup()
    const props = { words, scopeLabel: 'U1L1', onStart: vi.fn(), onStartByLevel: vi.fn() }
    const { rerender } = render(<PracticeSetup {...props} />)
    const start = screen.getByRole('button', { name: /开始练习/ })
    for (const type of screen.getAllByRole('button', { pressed: true, name: /^[A-F]\./ })) {
      await user.click(type)
    }
    expect(start).toBeDisabled()
    await user.click(screen.getByRole('switch', { name: '按等级出题' }))
    expect(start).toBeEnabled()
    rerender(<PracticeSetup {...props} loading />)
    expect(start).toBeDisabled()
    rerender(<PracticeSetup {...props} levelError="读取失败，请重试。" />)
    expect(screen.getByRole('alert')).toHaveTextContent('读取失败，请重试。')
    await user.click(start)
    expect(props.onStartByLevel).toHaveBeenCalledWith(false, 'jelly', 'auto')
    rerender(<PracticeSetup {...props} words={[]} />)
    expect(start).toBeDisabled()
  })

  it('defaults to each word’s current level and lets the learner pick one level for all words', async () => {
    const user = userEvent.setup()
    const onStartByLevel = vi.fn()
    render(<PracticeSetup words={words} scopeLabel="U1L1" onStart={vi.fn()} onStartByLevel={onStartByLevel} />)
    expect(screen.queryByRole('radiogroup', { name: '练习等级' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('switch', { name: '按等级出题' }))
    expect(screen.getByRole('radio', { name: /Auto/ })).toBeChecked()
    expect(screen.getByRole('status')).toHaveTextContent('按首答和提示情况升降级')
    expect(screen.queryByText('Lv0')).not.toBeInTheDocument()
    for (const [level, label] of ['入门', 'Lv1', 'Lv2', 'Lv3', 'Lv4', 'Lv5'].entries()) {
      await user.click(screen.getByRole('radio', { name: label }))
      expect(screen.getByRole('status')).toHaveTextContent('未达标不降级')
      if (level === 2) expect(screen.getByRole('status')).toHaveTextContent('混合拼写 ＋ 独立默写')
      expect(screen.getAllByRole('radio', { checked: true })).toHaveLength(1)
      await user.click(screen.getByRole('button', { name: /开始练习/ }))
      expect(onStartByLevel).toHaveBeenLastCalledWith(false, 'jelly', level)
    }
  })

  it('leaves manual-only entry points unchanged', () => {
    render(<PracticeSetup words={words} scopeLabel="U1L1" onStart={vi.fn()} />)
    expect(screen.queryByRole('switch', { name: '按等级出题' })).not.toBeInTheDocument()
    expect(screen.getByRole('group', { name: '练习题型' })).toBeInTheDocument()
  })
})
