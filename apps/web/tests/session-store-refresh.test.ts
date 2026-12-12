import { describe, it, expect, vi } from 'vitest'
import { act, renderHook, waitFor } from '@testing-library/react'
import type { User } from '@supabase/supabase-js'
import { createUserSessionStore, refreshSessionStore } from '@rosie/core'

describe('createUserSessionStore.refreshInBackground', () => {
  it('reloads an invalidated mounted subscription once and stops after an error', async () => {
    const fetch = vi.fn(async () => ['initial']).mockRejectedValueOnce(new Error('unavailable'))
    const store = createUserSessionStore<string[]>('mounted', { empty: [], fetch })
    const view = renderHook(() => store.useSessionData({ id: 'child' } as User))
    await waitFor(() => expect(view.result.current.error).toBeInstanceOf(Error))
    expect(fetch).toHaveBeenCalledTimes(1)
    act(() => store.invalidate('child'))
    await waitFor(() => expect(view.result.current.data).toEqual(['initial']))
    expect(fetch).toHaveBeenCalledTimes(2)
    view.unmount()
  })

  it.each(['patch', 'replace'])('keeps a newer %s when a background request finishes late', async (action) => {
    let finish!: (value: string[]) => void
    const store = createUserSessionStore<string[]>('race_' + action, {
      empty: [], fetch: () => new Promise(resolve => { finish = resolve }),
    })
    store.replaceSessionData('child', ['old'])
    const refresh = store.refreshInBackground('child')
    if (action === 'patch') store.patchSessionData('child', () => ['saved'])
    else store.replaceSessionData('child', ['saved'])
    finish(['stale'])
    await refresh
    expect(store.getSessionData('child')).toEqual(['saved'])
  })

  it('refreshes after a mutation even when the derived store is still initially loading', async () => {
    let finishInitial!: (value: string[]) => void
    const key = 'test_mutation_loading_' + Math.random()
    const fetch = vi.fn(async () => ['new homework'])
    fetch.mockImplementationOnce(() => new Promise(resolve => { finishInitial = resolve }))
    const store = createUserSessionStore<string[]>(key, { empty: [], fetch })
    const initial = store.ensureLoaded('child')
    const refreshed = refreshSessionStore(key, 'child')
    finishInitial(['old homework'])
    await initial
    await refreshed
    expect(store.getSessionData('child')).toEqual(['new homework'])
    expect(store.getSnapshot('another-child').status).toBe('idle')
  })

  it('keeps ready data visible while a background refresh runs', async () => {
    let resolveFetch!: (v: string[]) => void
    const fetch = vi.fn(
      () =>
        new Promise<string[]>((resolve) => {
          resolveFetch = resolve
        }),
    )
    const store = createUserSessionStore<string[]>('test_bg_refresh_' + Math.random(), {
      fetch,
      empty: [],
    })

    // Prime to ready with first fetch via ensureLoaded path:
    const p1 = store.ensureLoaded('u1')
    resolveFetch(['a'])
    await p1
    expect(store.getSnapshot('u1').status).toBe('ready')
    expect(store.getSessionData('u1')).toEqual(['a'])

    let resolve2!: (v: string[]) => void
    fetch.mockImplementationOnce(
      () =>
        new Promise<string[]>((resolve) => {
          resolve2 = resolve
        }),
    )

    const bg = store.refreshInBackground('u1')
    expect(store.getSnapshot('u1').status).toBe('ready')
    expect(store.getSessionData('u1')).toEqual(['a'])

    resolve2(['b'])
    await bg
    expect(store.getSessionData('u1')).toEqual(['b'])
    expect(store.getSnapshot('u1').status).toBe('ready')
  })

  it('coalesces into ensureLoaded when still idle', async () => {
    const fetch = vi.fn(async () => ['x'])
    const store = createUserSessionStore<string[]>('test_bg_idle_' + Math.random(), {
      fetch,
      empty: [],
    })
    await store.refreshInBackground('u1')
    expect(fetch).toHaveBeenCalledTimes(1)
    expect(store.getSessionData('u1')).toEqual(['x'])
  })
})
