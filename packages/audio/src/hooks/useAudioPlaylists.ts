'use client'

import { useCallback } from 'react'
import type { User } from '@supabase/supabase-js'
import { createUserSessionStore, supabase } from '@rosie/core'
import type {
  AddPlaylistItemInput,
  AudioPlaylist,
  AudioPlaylistItem,
  MediaType,
} from '@rosie/player'

type RawPlaylist = {
  id: string
  user_id: string
  name: string
  is_favorite: boolean
  sort_order: number
  created_at: string
  updated_at: string
}

type RawItem = {
  id: string
  playlist_id: string
  user_id: string
  item_type: string
  media_type: string
  label: string
  storage_bucket: string
  storage_path: string
  ref_link: string | null
  asset_id: string | null
  sort_order: number
  created_at: string
}

type AudioPlaylistsData = {
  playlists: AudioPlaylist[]
  itemsByPlaylist: Record<string, AudioPlaylistItem[]>
}

function rowToPlaylist(r: RawPlaylist): AudioPlaylist {
  return {
    id: r.id,
    userId: r.user_id,
    name: r.name,
    isFavorite: r.is_favorite ?? false,
    sortOrder: r.sort_order,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  }
}

function rowToItem(r: RawItem): AudioPlaylistItem {
  return {
    id: r.id,
    playlistId: r.playlist_id,
    userId: r.user_id,
    itemType: r.item_type as AudioPlaylistItem['itemType'],
    mediaType: (r.media_type ?? 'audio') as MediaType,
    label: r.label,
    storageBucket: r.storage_bucket,
    storagePath: r.storage_path,
    refLink: r.ref_link,
    assetId: r.asset_id,
    sortOrder: r.sort_order,
    createdAt: r.created_at,
  }
}

async function loadPlaylistRows<T>(userId: string, table: 'audio_playlists' | 'audio_playlist_items') {
  const rows: T[] = []
  let total: number | null = null
  for (;;) {
    const query = supabase.from(table).select('*', rows.length ? {} : { count: 'exact' }).eq('user_id', userId)
    if (table === 'audio_playlist_items') query.eq('item_type', 'reading').eq('storage_bucket', 'reading')
    const { data, count, error } = await query.order('sort_order').order('created_at').order('id')
      .range(rows.length, rows.length + 499)
    if (error) throw error
    total ??= count ?? null
    if (!data.length && total !== null && rows.length < total) throw new Error('收藏夹未读完，请重试。')
    rows.push(...(data as T[]))
    if (total === null ? data.length < 500 : rows.length >= total) return rows
  }
}

async function fetchAudioPlaylists(userId: string): Promise<AudioPlaylistsData> {
  const [pRows, iRows] = await Promise.all([
    loadPlaylistRows<RawPlaylist>(userId, 'audio_playlists'),
    loadPlaylistRows<RawItem>(userId, 'audio_playlist_items'),
  ])
  const playlists = pRows.map(rowToPlaylist)
  const itemsByPlaylist: Record<string, AudioPlaylistItem[]> = {}
  for (const r of iRows) {
    const item = rowToItem(r)
    ;(itemsByPlaylist[item.playlistId] ??= []).push(item)
  }
  return { playlists, itemsByPlaylist }
}

export const audioPlaylistsStore = createUserSessionStore<AudioPlaylistsData>('audio_playlists', {
  fetch: fetchAudioPlaylists,
  empty: { playlists: [], itemsByPlaylist: {} },
})

export function useAudioPlaylists(user: User | null) {
  const { data, isLoading, error: loadError } = audioPlaylistsStore.useSessionData(user)
  const playlists = data.playlists
  const itemsByPlaylist = data.itemsByPlaylist

  const reload = useCallback(async () => {
    if (!user) return
    audioPlaylistsStore.invalidate(user.id)
    await audioPlaylistsStore.ensureLoaded(user.id)
  }, [user])

  const createPlaylist = useCallback(
    async (name: string): Promise<AudioPlaylist | null> => {
      if (!user) return null
      const { data, error } = await supabase
        .from('audio_playlists')
        .insert({ user_id: user.id, name, sort_order: playlists.length })
        .select()
        .single()
      if (error || !data) return null
      const p = rowToPlaylist(data as RawPlaylist)
      audioPlaylistsStore.patchSessionData(user.id, (prev) => ({
        playlists: [...prev.playlists, p],
        itemsByPlaylist: { ...prev.itemsByPlaylist, [p.id]: [] },
      }))
      return p
    },
    [user, playlists.length],
  )

  const renamePlaylist = useCallback(
    async (id: string, name: string): Promise<boolean> => {
      if (!user) return false
      const { data, error } = await supabase
        .from('audio_playlists')
        .update({ name, updated_at: new Date().toISOString() })
        .eq('user_id', user.id).eq('id', id).eq('is_favorite', false).select('id').maybeSingle()
      if (error || !data) return false
      audioPlaylistsStore.patchSessionData(user.id, (prev) => ({
        ...prev,
        playlists: prev.playlists.map((p) => (p.id === id ? { ...p, name } : p)),
      }))
      return true
    },
    [user],
  )

  const deletePlaylist = useCallback(
    async (id: string): Promise<boolean> => {
      if (!user) return false
      const { data, error } = await supabase.from('audio_playlists').delete()
        .eq('user_id', user.id).eq('id', id).eq('is_favorite', false).select('id').maybeSingle()
      if (error || !data) return false
      audioPlaylistsStore.patchSessionData(user.id, (prev) => {
        const nextItems = { ...prev.itemsByPlaylist }
        delete nextItems[id]
        return {
          playlists: prev.playlists.filter((p) => p.id !== id),
          itemsByPlaylist: nextItems,
        }
      })
      return true
    },
    [user],
  )

  const addItem = useCallback(
    async (playlistId: string, input: AddPlaylistItemInput): Promise<boolean> => {
      if (!user || !playlists.some(p => p.id === playlistId)) return false
      const existing = itemsByPlaylist[playlistId] ?? []
      // Prevent duplicate in the same playlist (same bucket + path)
      if (
        existing.some(
          (i) => i.storageBucket === input.storageBucket && i.storagePath === input.storagePath,
        )
      ) {
        return true
      }
      const { data, error } = await supabase
        .from('audio_playlist_items')
        .insert({
          playlist_id: playlistId,
          user_id: user.id,
          item_type: input.itemType,
          media_type: input.mediaType,
          label: input.label,
          storage_bucket: input.storageBucket,
          storage_path: input.storagePath,
          ref_link: input.refLink,
          asset_id: input.assetId,
          sort_order: existing.length,
        })
        .select()
        .single()
      if (error || !data) return false
      const item = rowToItem(data as RawItem)
      audioPlaylistsStore.patchSessionData(user.id, (prev) => ({
        ...prev,
        itemsByPlaylist: {
          ...prev.itemsByPlaylist,
          [playlistId]: [...(prev.itemsByPlaylist[playlistId] ?? []), item],
        },
      }))
      return true
    },
    [user, itemsByPlaylist, playlists],
  )

  const removeItem = useCallback(
    async (item: AudioPlaylistItem): Promise<boolean> => {
      if (!user) return false
      const { data, error } = await supabase.from('audio_playlist_items').delete()
        .eq('user_id', user.id).eq('id', item.id).eq('playlist_id', item.playlistId).select('id').maybeSingle()
      if (error || !data) return false
      audioPlaylistsStore.patchSessionData(user.id, (prev) => ({
        ...prev,
        itemsByPlaylist: {
          ...prev.itemsByPlaylist,
          [item.playlistId]: (prev.itemsByPlaylist[item.playlistId] ?? []).filter(
            (i) => i.id !== item.id,
          ),
        },
      }))
      return true
    },
    [user],
  )

  return {
    playlists,
    itemsByPlaylist,
    isLoading,
    loadError,
    reload,
    createPlaylist,
    renamePlaylist,
    deletePlaylist,
    addItem,
    removeItem,
  }
}
