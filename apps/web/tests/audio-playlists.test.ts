import { describe, expect, it, vi } from 'vitest'
import { audioPlaylistsStore } from '../../../packages/audio/src/hooks/useAudioPlaylists'

const db = vi.hoisted(() => ({ from: vi.fn() }))
vi.mock('@rosie/core', async original => ({
  ...await original<typeof import('@rosie/core')>(),
  supabase: db,
}))

function pages() {
  return {
    select: vi.fn().mockReturnThis(), eq: vi.fn().mockReturnThis(), order: vi.fn().mockReturnThis(),
    range: vi.fn().mockResolvedValue({ data: [], error: null, count: 0 }),
  }
}

describe('personal audio collections', () => {
  it('scopes both reads to the account and keeps fetching a short first page', async () => {
    const lists = pages()
    const items = pages()
    lists.range.mockResolvedValueOnce({ data: [{ id: 'a', user_id: 'child' }], error: null, count: 2 })
      .mockResolvedValueOnce({ data: [{ id: 'b', user_id: 'child' }], error: null, count: null })
    db.from.mockImplementation(table => table === 'audio_playlists' ? lists : items)
    await audioPlaylistsStore.ensureLoaded('child')
    expect(lists.eq).toHaveBeenCalledWith('user_id', 'child')
    expect(items.eq).toHaveBeenCalledWith('user_id', 'child')
    expect(lists.range).toHaveBeenLastCalledWith(1, 500)
    expect(audioPlaylistsStore.getSessionData('child')?.playlists.map(row => row.id)).toEqual(['a', 'b'])
    expect(audioPlaylistsStore.getSessionData('other')).toBeUndefined()
  })

  it('reports a failed item read instead of presenting an empty collection', async () => {
    const lists = pages()
    const items = pages()
    items.range.mockResolvedValueOnce({ data: null, error: new Error('offline') })
    db.from.mockImplementation(table => table === 'audio_playlists' ? lists : items)
    await expect(audioPlaylistsStore.ensureLoaded('unavailable')).rejects.toThrow('offline')
    expect(audioPlaylistsStore.getSnapshot('unavailable').status).toBe('error')
  })
})
