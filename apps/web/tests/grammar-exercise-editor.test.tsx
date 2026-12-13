import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { Theme } from '@rosie/ui/themes'
import { GrammarExerciseEditorModal } from '@rosie/english/grammar/components/GrammarExerciseEditorModal'
import type { GrammarExerciseGroup, GrammarExerciseItem } from '@rosie/english/grammar/types'

function openEditor(overrides: Partial<GrammarExerciseItem> = {}) {
  const item: GrammarExerciseItem = {
    number: 1,
    type: 'fill_blank',
    prompt: '______ I ______.',
    answer: 'After lunch, sometimes, read',
    acceptedAnswerSets: [['After lunch, sometimes', 'read'], ['Today', 'write']],
    options: null,
    ...overrides,
  }
  const onSave = vi.fn<(groups: GrammarExerciseGroup[]) => Promise<void>>().mockResolvedValue(undefined)
  render(
    <GrammarExerciseEditorModal
      groups={[{ section: '1.1', instruction: '填空', items: [item] }]}
      pageImages={[]}
      onSave={onSave}
      onClose={() => {}}
    />,
    { wrapper: Theme },
  )
  const field = screen.getByRole('textbox', { name: /标准答案/ })
  const change = (value: string) => fireEvent.change(field, { target: { value } })
  const save = () =>
    act(async () => {
      fireEvent.click(screen.getByRole('button', { name: '保存并应用' }))
    })
  return { field, change, save, onSave }
}

describe('grammar exercise answer editor', () => {
  beforeAll(() => {
    vi.stubGlobal('ResizeObserver', class {
      observe() {}
      unobserve() {}
      disconnect() {}
    })
  })
  afterAll(() => {
    vi.unstubAllGlobals()
  })

  it('previews and saves every ordered answer set without splitting commas inside a blank', async () => {
    const { field, change, save, onSave } = openEditor()
    expect(field).toHaveValue('After lunch, sometimes|read\nToday|write')
    change('At home, often | study\nToday|write')
    fireEvent.click(screen.getByRole('tab', { name: '实时预览' }))
    fireEvent.change(screen.getByLabelText('第 1 题第 1 个空'), { target: { value: 'At home, often' } })
    fireEvent.change(screen.getByLabelText('第 1 题第 2 个空'), { target: { value: 'study' } })
    fireEvent.click(screen.getByRole('button', { name: '检查' }))
    expect(screen.getByText('✔ 正确')).toBeInTheDocument()
    await save()
    expect(onSave.mock.calls[0][0][0].items[0]).toMatchObject({
      answer: 'At home, often, study',
      acceptedAnswerSets: [['At home, often', 'study'], ['Today', 'write']],
    })
  })

  it('rejects incomplete sets before saving', async () => {
    const { change, save, onSave } = openEditor()
    change('Now|read\nLater|')
    await save()
    expect(screen.getByRole('alert')).toHaveTextContent('每组需填写 2 个答案')
    expect(onSave).not.toHaveBeenCalled()
  })

  it('promotes the next single-slot alternative when the first line is deleted', async () => {
    const { field, change, save, onSave } = openEditor({
      prompt: 'I ______.',
      answer: 'read',
      acceptedAnswerSets: [['read'], ['write']],
    })
    expect(field).toHaveValue('read\nwrite')
    change('\nwrite\nstudy')
    await save()
    expect(onSave.mock.calls[0][0][0].items[0]).toMatchObject({
      answer: 'write',
      acceptedAnswerSets: [['write'], ['study']],
    })
  })

  it('clears strict answers for an open question', async () => {
    const { change, save, onSave } = openEditor()
    change('')
    fireEvent.click(screen.getByRole('tab', { name: '实时预览' }))
    expect(screen.getByText('自由作答')).toBeInTheDocument()
    await save()
    const item = onSave.mock.calls[0][0][0].items[0]
    expect(item.answer).toBe('')
    expect(item.acceptedAnswerSets).toBeUndefined()
  })

  it('keeps legacy multiline answer grading for questions without explicit sets', async () => {
    const { change, save, onSave } = openEditor({
      prompt: 'I ______.',
      answer: 'read',
      acceptedAnswerSets: undefined,
    })
    change('read\nwrite')
    await save()
    const item = onSave.mock.calls[0][0][0].items[0]
    expect(item.answer).toBe('read\nwrite')
    expect(item.acceptedAnswerSets).toBeUndefined()
  })
})
