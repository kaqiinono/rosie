import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { OptionalWritingHint, WritingOptionsButton, WritingOptionsProvider } from '@rosie/chinese/writing-options'
import type { WritingSummary } from '../../../packages/chinese/src/components/chars/CharWriter'

const state = vi.hoisted(() => ({
  id: 'child', addWrong: vi.fn(), markResolved: vi.fn(), credit: vi.fn().mockResolvedValue(undefined),
  unresolved: [] as { itemKey: string; wrongKind: string }[],
}))
vi.mock('@rosie/core', async importOriginal => ({
  ...await importOriginal<typeof import('@rosie/core')>(),
  useAuth: () => ({ user: { id: state.id } }),
}))
vi.mock('../../../packages/chinese/src/hooks/useChineseWrong', () => ({ useChineseWrong: () => state }))
vi.mock('../../../packages/chinese/src/favorites/FavoriteButton', () => ({ FavoriteButton: () => null }))
vi.mock('../../../packages/chinese/src/utils/chineseRewards', () => ({ creditCharacters: state.credit }))
vi.mock('../../../packages/chinese/src/components/chars/CharWriter', () => ({
  default: ({ onQuizComplete }: { onQuizComplete?: (summary: WritingSummary) => void }) =>
    onQuizComplete ? <>
      <button onClick={() => onQuizComplete({ totalMistakes: 1, assisted: false })}>写错一笔</button>
      <button onClick={() => onQuizComplete({ totalMistakes: 0, assisted: false })}>独立写对</button>
    </> : <span>笔顺示范</span>,
}))

function View() {
  return <WritingOptionsProvider>
    <WritingOptionsButton />
    <OptionalWritingHint char="谢" word="谢谢" position={1} />
    <OptionalWritingHint char="谢" word="谢谢" position={1} challengeOnly />
  </WritingOptionsProvider>
}

afterEach(() => {
  cleanup()
  localStorage.clear()
  state.id = 'child'
  state.unresolved = []
  vi.clearAllMocks()
})

it('提示按字位显示轻声，默认挑战写错既不显示分数也不写错题本', () => {
  render(<View />)
  fireEvent.click(screen.getByText('提示'))
  expect(screen.getByText('xie')).toBeInTheDocument()
  expect(screen.getByText('笔顺示范')).toBeInTheDocument()
  fireEvent.click(screen.getByText('挑战写一写'))
  fireEvent.click(screen.getByText('写错一笔'))
  expect(screen.queryByText(/本次挑战得分/)).toBeNull()
  expect(state.addWrong).not.toHaveBeenCalled()
  expect(state.markResolved).not.toHaveBeenCalled()
})

it('开关按账号保留，主动完成后仅对挑战记录计错、消错', () => {
  const first = render(<View />)
  fireEvent.click(screen.getByText('选写设置'))
  expect(screen.getByLabelText('自动给出选写字')).toBeChecked()
  fireEvent.click(screen.getByLabelText('单独显示挑战得分'))
  fireEvent.click(screen.getByLabelText('挑战写错时记入错题本'))
  fireEvent.click(screen.getByLabelText('允许自主挑战'))
  expect(screen.getByLabelText('挑战写错时记入错题本')).toBeDisabled()
  first.unmount()
  state.id = 'another'
  const other = render(<View />)
  expect(screen.getByText('挑战')).toBeInTheDocument()
  fireEvent.click(screen.getByText('选写设置'))
  expect(screen.getByLabelText('挑战写错时记入错题本')).not.toBeChecked()
  other.unmount()
  state.id = 'child'
  const settings = render(<View />)
  expect(screen.queryByText('挑战')).toBeNull()
  fireEvent.click(screen.getByText('选写设置'))
  fireEvent.click(screen.getByLabelText('允许自主挑战'))
  expect(screen.getByLabelText('挑战写错时记入错题本')).toBeChecked()
  settings.unmount()
  render(<View />)
  fireEvent.click(screen.getByText('挑战'))
  expect(state.addWrong).not.toHaveBeenCalled()
  fireEvent.click(screen.getByText('写错一笔'))
  expect(screen.getByText('本次挑战得分 0 / 1')).toBeInTheDocument()
  expect(state.addWrong).toHaveBeenCalledWith('g2a::谢::challenge', 'char', 'stroke')
  expect(state.credit).not.toHaveBeenCalled()
  state.unresolved = [{ itemKey: 'g2a::谢::challenge', wrongKind: 'stroke' }]
  fireEvent.click(screen.getByText('再试一次'))
  fireEvent.click(screen.getByText('独立写对'))
  expect(screen.getByText('本次挑战得分 1 / 1')).toBeInTheDocument()
  expect(state.markResolved).toHaveBeenCalledWith('g2a::谢::challenge', 'stroke')
  expect(state.credit).toHaveBeenCalledWith('child', 'g2a', ['write:谢'])
})
