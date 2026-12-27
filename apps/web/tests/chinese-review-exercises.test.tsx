import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { exerciseBank, exerciseOf } from '../../../packages/chinese/src/final-review/exerciseBank'
import { ExerciseRecorder } from '../../../packages/chinese/src/final-review/exerciseRecorder'
import { languageItems } from '../../../packages/chinese/src/final-review/language'
import { readingItems } from '../../../packages/chinese/src/final-review/reading'
import { ReviewPractice } from '../../../packages/chinese/src/final-review/ReviewPractice'

const source = [...languageItems, ...readingItems]
const bank = exerciseBank(source)
const item = (name: string) => bank.find(task => task.id === name)!
const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }))

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('语文专项互动题', () => {
  it('依照可见题库一题一练，筛选、换序、重新生成后不重号，不恢复隐藏题', () => {
    expect(bank).toHaveLength(source.length)
    expect(new Set(bank.map(task => task.id)).size).toBe(bank.length)
    const filtered = source.filter(task => task.lessonKey !== 'u1-l1').reverse()
    expect(exerciseBank(filtered)).toEqual(bank.filter(task => task.lessonKey !== 'u1-l1').reverse())
    expect(exerciseBank(bank)).toEqual(bank)
    bank.forEach((task, i) => {
      const exercise = exerciseOf(task)
      if (!exercise) return expect(task).toBe(source[i])
      expect(task.id).toBe('ex-' + source[i].id)
      expect(task.source).toBe(source[i].source)
      expect(task.choices).toBeUndefined()
      expect(new Set(exercise.options).size).toBe(exercise.options.length)
      for (const answer of exercise.expected) expect(exercise.options, task.id).toContain(answer)
      if (exercise.kind === 'fill') expect(exercise.fragments).toHaveLength(exercise.expected.length + 1)
      if (exercise.kind === 'pair' || exercise.kind === 'sound') expect(exercise.labels).toHaveLength(exercise.expected.length)
    })
  })

  it('按原词区分多音字，保留形近字、反义词和课文量词的实际对应关系', () => {
    expect(exerciseOf(item('ex-lang-polyphone-u4-l9-sheng'))).toMatchObject({
      kind: 'sound', labels: ['湖边的树木很茂盛。', '我帮妈妈盛饭。'], expected: ['shèng', 'chéng'],
    })
    expect(exerciseOf(item('ex-lang-confusable-u5-l11-ke'))).toMatchObject({ kind: 'fill', expected: ['渴', '喝'] })
    expect(exerciseOf(item('ex-lang-vocabulary-u2-garden-opposite'))).toMatchObject({
      kind: 'pair', labels: ['美', '爱', '贫', '冷'], expected: ['丑', '恨', '富', '暖'],
    })
    expect(exerciseOf(item('ex-lang-vocabulary-u6-l16-festival'))).toMatchObject({
      labels: ['龙船', '花炮', '象脚鼓', '银碗'], expected: ['条条', '串串', '面', '只'],
    })
  })

  it('关联词能重复选，填全后自动核对，半秒后只提交一次', () => {
    vi.useFakeTimers()
    const mark = vi.fn()
    render(<ReviewPractice item={item('ex-lang-sentence-u6-l16-same-time')} remaining={2} saving={false} onMark={mark}/>)
    click('一边')
    expect(screen.queryByText('答对了！')).toBeNull()
    expect(mark).not.toHaveBeenCalled()
    click('一边')
    expect(screen.getByText('答对了！')).toBeInTheDocument()
    act(() => { vi.advanceTimersByTime(499) })
    expect(mark).not.toHaveBeenCalled()
    act(() => { vi.advanceTimersByTime(1) })
    expect(mark).toHaveBeenCalledWith('correct')
    expect(mark).toHaveBeenCalledTimes(1)
  })

  it('排序支持移除并重排，选错后展示正确顺序并可留到下次再练', () => {
    const mark = vi.fn()
    render(<ReviewPractice item={item('ex-lang-sentence-u1-l1-order')} remaining={1} saving={false} onMark={mark}/>)
    click('尾巴不见了')
    click('第1步，尾巴不见了')
    for (const step of ['长出前腿', '长出后腿', '尾巴变短', '尾巴不见了']) click(step)
    expect(screen.getByText('长出后腿 → 长出前腿 → 尾巴变短 → 尾巴不见了')).toBeInTheDocument()
    click('留着再练 · 完成')
    expect(mark).toHaveBeenCalledWith('wrong')
  })

  it('开放题对照要点由孩子自己核对，不记成自动判对', () => {
    const mark = vi.fn()
    render(<ReviewPractice item={item('read-express-note')} remaining={1} saving={false} onMark={mark}/>)
    expect(screen.queryByText('看知识点')).toBeNull()
    click('写好了，对一对')
    expect(screen.getByText(/称呼写给小乐了吗/)).toBeInTheDocument()
    expect(screen.getByText('看知识点')).toBeInTheDocument()
    click('我会了')
    expect(mark).toHaveBeenCalledWith('self', false, false)
  })
})

describe('分项自测本机草稿', () => {
  beforeEach(() => {
    const drafts = new Map<string, string>()
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => drafts.get(key) ?? null,
      setItem: (key: string, value: string) => drafts.set(key, value),
      removeItem: (key: string) => drafts.delete(key),
    })
  })

  it('切换账号或题目不显示原来的写话，回到本题可以续写', () => {
    const props = { item: item('read-express-note'), remaining: 2, completed: 3, saving: false, onMark: vi.fn() }
    const view = render(<ReviewPractice {...props} draftKey="test:a:note" />)
    const input = () => screen.getByRole('textbox', { name: '我的答案' })
    click('打字')
    expect(screen.getByText('已完成 3 / 5 题')).toBeInTheDocument()
    fireEvent.change(input(), { target: { value: '小乐，明天一起读书。' } })
    view.rerender(<ReviewPractice {...props} draftKey="test:b:note" />)
    click('打字')
    expect(input()).toHaveValue('')
    fireEvent.change(input(), { target: { value: '我们去操场吧。' } })
    view.rerender(<ReviewPractice {...props} item={item('read-express-note-repair')} draftKey="test:a:note" />)
    click('打字')
    expect(input()).toHaveValue('')
    view.rerender(<ReviewPractice {...props} draftKey="test:a:note" />)
    click('打字')
    expect(input()).toHaveValue('小乐，明天一起读书。')
    expect(input()).not.toHaveAttribute('readonly')
    expect(props.onMark).not.toHaveBeenCalled()
  })

  it('退出后从未填的空继续，核对后重新进入也不会自动提交', () => {
    vi.useFakeTimers()
    const props = { item: item('ex-lang-sentence-u6-l16-same-time'), draftKey: 'test:a:fill',
      remaining: 1, saving: false, onMark: vi.fn() }
    const first = render(<ReviewPractice {...props} />)
    click('一边')
    first.unmount()
    const resumed = render(<ReviewPractice {...props} />)
    expect(screen.getByRole('button', { name: '第1空，一边' })).toBeInTheDocument()
    click('一边')
    resumed.unmount()
    render(<ReviewPractice {...props} />)
    expect(screen.getByText('答对了！')).toBeInTheDocument()
    act(() => { vi.advanceTimersByTime(1000) })
    expect(props.onMark).not.toHaveBeenCalled()
    click('完成')
    expect(props.onMark).toHaveBeenCalledWith('correct')
  })

  it('单选按选中的内容恢复，确认后才标记答错', () => {
    const props = { item: item('read-express-ask'), draftKey: 'test:a:ask', remaining: 1, saving: false, onMark: vi.fn() }
    const first = render(<ReviewPractice {...props} />)
    const choice = '请问，你家的小乌龟有多大？'
    click(choice)
    first.unmount()
    render(<ReviewPractice {...props} />)
    expect(screen.getByRole('button', { name: choice })).toHaveAttribute('aria-pressed', 'true')
    expect(props.onMark).not.toHaveBeenCalled()
    click('留着再练 · 完成')
    expect(props.onMark).toHaveBeenCalledWith('wrong')
  })

  it('恢复笔迹后撤销，重新进入仍保留撤销结果', () => {
    const task = { ...item('read-express-note'), id: 'test-ink', ink: true, write: false, answer: '字' }
    const props = { item: task, draftKey: 'test:a:ink', remaining: 1, saving: false, onMark: vi.fn() }
    localStorage.setItem(props.draftKey, JSON.stringify({ id: task.id, ink: { 0: [[{ x: 20, y: 30 }]] } }))
    const first = render(<ReviewPractice {...props} />)
    click('撤销第1个字最后一笔')
    first.unmount()
    render(<ReviewPractice {...props} />)
    expect(screen.queryByRole('button', { name: '撤销第1个字最后一笔' })).toBeNull()
  })
})

describe('本机口语回听', () => {
  it('离开题目后才获得权限，也要立即释放麦克风', async () => {
    let resolve!: (stream: MediaStream) => void
    const pending = new Promise<MediaStream>(done => { resolve = done })
    const stop = vi.fn()
    vi.stubGlobal('navigator', { mediaDevices: { getUserMedia: () => pending } })
    vi.stubGlobal('MediaRecorder', class {})
    const view = render(<ExerciseRecorder finished={false}/>)
    click('录音听一听')
    view.unmount()
    await act(async () => {
      resolve({ getTracks: () => [{ stop }] } as unknown as MediaStream)
      await pending
    })
    expect(stop).toHaveBeenCalledOnce()
  })

  it.each(['手动停录', '直接对答案'])('%s后释放麦克风，离开本题后释放本地回放地址', async mode => {
    const stop = vi.fn()
    const revokeObjectURL = vi.fn()
    vi.stubGlobal('navigator', { mediaDevices: { getUserMedia: async () => ({ getTracks: () => [{ stop }] }) } })
    vi.stubGlobal('URL', class extends URL {
      static createObjectURL = () => 'blob:local-voice'
      static revokeObjectURL = revokeObjectURL
    })
    vi.stubGlobal('MediaRecorder', class {
      state = 'inactive'
      ondataavailable?: (e: { data: Blob }) => void
      onstop?: () => void
      start() { this.state = 'recording' }
      stop() {
        this.state = 'inactive'
        this.ondataavailable?.({ data: new Blob(['audio']) })
        this.onstop?.()
      }
    })
    const view = render(<ExerciseRecorder finished={false}/>)
    await act(async () => { click('录音听一听') })
    if (mode === '手动停录') fireEvent.click(screen.getByText(/停止录音/))
    else view.rerender(<ExerciseRecorder finished />)
    expect(stop).toHaveBeenCalledOnce()
    expect(screen.getByLabelText('我的录音')).toHaveAttribute('src', 'blob:local-voice')
    view.unmount()
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:local-voice')
  })
})
