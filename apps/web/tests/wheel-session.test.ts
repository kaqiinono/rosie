import { afterEach, describe, expect, it, vi } from 'vitest'
import type { WorkshopSnapshot } from '@rosie/rewards'
import type { DrawWheelCommand, DrawWheelProps, DrawWheelResponse } from '@/components/draw-wheel/DrawWheel'
import { createWheelSession, initialView } from '@/components/draw-wheel/wheelSession'

const canvas = vi.hoisted(() => ({
  finish: () => {},
  items: (): WorkshopSnapshot['entries'] => [],
  startSpin: vi.fn(() => true),
}))

vi.mock('@/components/draw-wheel/wheelCanvas', () => ({
  createWheelCanvas(options: { onFinish: () => void; getActiveItems: typeof canvas.items }) {
    canvas.finish = options.onFinish
    canvas.items = options.getActiveItems
    return {
      getState: () => 'idle', startSpin: canvas.startSpin, start: vi.fn(), stop: vi.fn(),
      resize: vi.fn(), launchConfetti: vi.fn(),
    }
  },
}))

const before: WorkshopSnapshot = {
  revision: 4,
  preferences: { mode: 'reward', soundOn: false, voiceOn: false, noRepeatMode: true, mysteryMode: false },
  entries: [{
    id: 'winner', kind: 'reward', text: '绘本', emoji: '📚', color: '#ff8800', weight: 1,
    enabled: true, reserved: false, treeEligible: true, position: 0,
  }],
  history: [],
}

const receipt = {
  id: 'ticket', entryId: 'winner', mode: 'reward' as const, text: '绘本', emoji: '📚',
  done: false, pct: 100, createdAt: '2026-12-01T10:00:00Z', items: before.entries,
}

function mount(variant: DrawWheelProps['variant']) {
  const request = vi.fn(async (command: DrawWheelCommand): Promise<DrawWheelResponse> => {
    if (command.action === 'read') return { snapshot: before, result: null, startSpin: variant === 'tree' }
    if (command.action !== 'draw') throw new Error('Unexpected action')
    return { snapshot: { ...before, revision: 5, entries: [], history: [receipt] }, result: receipt }
  })
  const onSpinFinished = vi.fn()
  const surface = {
    root: document.createElement('div'), wheelStage: document.createElement('div'),
    wheelCanvas: document.createElement('canvas'), confettiCanvas: document.createElement('canvas'),
  }
  for (const node of [surface.wheelCanvas, surface.confettiCanvas]) {
    Object.defineProperty(node, 'getContext', { value: () => ({}) })
  }
  let view = initialView
  const session = createWheelSession(surface, {
    variant, request, onSpinFinished, onReady: vi.fn(), onError: vi.fn(), onHome: vi.fn(),
    confirmAction: async () => false,
  }, value => { view = value })
  if (!session) throw new Error('Wheel initialization failed')
  dispose = session.dispose
  return { session, view: () => view, request, onSpinFinished }
}

let dispose: (() => void) | undefined
afterEach(() => {
  dispose?.()
  vi.clearAllMocks()
})

describe('wheel session', () => {
  it('keeps the winning layout through result dismissal and ignores concurrent gestures', async () => {
    const { session, view, request } = mount('workshop')
    await vi.waitFor(() => expect(view().catalog?.entries).toHaveLength(1))
    await Promise.all([session.launch(), session.launch()])
    expect(request).toHaveBeenCalledTimes(2)
    expect(request).toHaveBeenLastCalledWith(expect.objectContaining({ action: 'draw', revision: 4 }))
    canvas.finish()
    expect(view().result?.receipt.id).toBe('ticket')
    expect(view().catalog?.entries).toHaveLength(0)
    expect(canvas.items()).toEqual(before.entries)
    session.closeResult()
    expect(canvas.items()).toHaveLength(0)
    expect(view().result).toBeNull()
  })

  it('auto-spins a tree ticket and reports it once without a workshop dialog', async () => {
    const { view, onSpinFinished } = mount('tree')
    await vi.waitFor(() => expect(canvas.startSpin).toHaveBeenCalledOnce())
    canvas.finish()
    canvas.finish()
    expect(onSpinFinished).toHaveBeenCalledOnce()
    expect(onSpinFinished).toHaveBeenCalledWith('ticket')
    expect(view().result).toBeNull()
  })
})
