'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import type { User } from '@supabase/supabase-js'
import { projectMediaUrl, supabase } from '@rosie/core'
import { useReadingPassageMedia } from '@rosie/english'
import { useAudioPlaylists } from './useAudioPlaylists'
import { readingPassages } from '@rosie/english'
import { READING_AUDIO_BUCKET } from '@rosie/english'
import {
  trackKey,
  type AddPlaylistItemInput,
  type AudioCollection,
  type AudioPlaylistItem,
  type PlayerTrack,
} from '@rosie/player'

const FAVORITES_NAME = '我的最爱'

function itemToTrack(item: AudioPlaylistItem): PlayerTrack {
  const url = projectMediaUrl(READING_AUDIO_BUCKET, item.storagePath)
  return {
    url,
    label: item.label,
    refLink: item.refLink,
    mediaType: item.mediaType,
    source: {
      itemType: item.itemType,
      mediaType: item.mediaType,
      label: item.label,
      storageBucket: item.storageBucket,
      storagePath: item.storagePath,
      refLink: item.refLink,
      assetId: item.assetId,
    },
  }
}

export type CollectionMembership = {
  collectionId: string
  collectionName: string
  kind: string
  item: AudioPlaylistItem
}

export function useAudioCollections(user: User | null) {
  const reading = useReadingPassageMedia(user)
  const playlists = useAudioPlaylists(user)
  const favoriteId = playlists.playlists.find(p => p.isFavorite)?.id ?? null
  const [favoriteAttemptOwner, setFavoriteAttemptOwner] = useState<string | null>(null)
  const reload = playlists.reload
  const owner = user?.id

  // Only create the default after a successful read for this account.
  useEffect(() => {
    if (!owner || playlists.isLoading || playlists.loadError || favoriteId || favoriteAttemptOwner === owner) return
    let active = true
    void (async () => {
      const { error } = await supabase.from('audio_playlists')
        .insert({ user_id: owner, name: FAVORITES_NAME, is_favorite: true, sort_order: -1 })
      if (error && error.code !== '23505') throw error
      if (active) {
        // A successful reload without a visible favorite must not loop on insert.
        setFavoriteAttemptOwner(owner)
        await reload()
      }
    })().catch(() => { if (active) setFavoriteAttemptOwner(owner) })
    return () => { active = false }
  }, [owner, playlists.isLoading, playlists.loadError, favoriteId, favoriteAttemptOwner, reload])

  const reloadPlaylists = useCallback(async () => {
    setFavoriteAttemptOwner(null)
    await reload().catch(() => undefined)
  }, [reload])

  // reading 虚拟收藏夹
  const readingTracks = useMemo<PlayerTrack[]>(() => {
    return readingPassages
      .filter((p) => reading.hasAudio(p.key))
      .map((p): PlayerTrack | null => {
        const url = reading.getUrlForPassage(p.key)
        const media = reading.mediaByKey[p.key]
        if (!url || !media) return null
        const refLink = `/english/words/reading/${p.key}`
        const source: AddPlaylistItemInput = {
          itemType: 'reading',
          mediaType: 'audio',
          label: p.title,
          storageBucket: READING_AUDIO_BUCKET,
          storagePath: media.audioPath,
          refLink,
          assetId: null,
        }
        return { url, label: p.title, refLink, mediaType: 'audio' as const, source }
      })
      .filter((t): t is PlayerTrack => t !== null)
  }, [reading])

  const collections = useMemo<AudioCollection[]>(() => {
    const favItems = favoriteId ? playlists.itemsByPlaylist[favoriteId] ?? [] : []
    const presets: AudioCollection[] = [
      {
        id: 'favorites',
        name: FAVORITES_NAME,
        kind: 'favorites',
        removable: false,
        acceptsItems: true,
        tracks: favItems.map(itemToTrack),
      },
      {
        id: 'reading',
        name: '阅读',
        kind: 'reading',
        removable: false,
        acceptsItems: false,
        tracks: readingTracks,
      },
    ]
    const userPls: AudioCollection[] = playlists.playlists
      .filter((p) => !p.isFavorite)
      .map((p) => ({
        id: `pl:${p.id}` as const,
        name: p.name,
        kind: 'playlist' as const,
        removable: true,
        acceptsItems: true,
        tracks: (playlists.itemsByPlaylist[p.id] ?? []).map(itemToTrack),
      }))
    return [...presets, ...userPls]
  }, [favoriteId, playlists.playlists, playlists.itemsByPlaylist, readingTracks])

  const favoriteKeySet = useMemo<Set<string>>(() => {
    if (!favoriteId) return new Set()
    const items = playlists.itemsByPlaylist[favoriteId] ?? []
    return new Set(items.map((i) => trackKey(i.storageBucket, i.storagePath)))
  }, [favoriteId, playlists.itemsByPlaylist])

  const toggleFavorite = useCallback(
    async (track: PlayerTrack): Promise<void> => {
      if (!favoriteId || !track.source) return
      const key = trackKey(track.source.storageBucket, track.source.storagePath)
      const items = playlists.itemsByPlaylist[favoriteId] ?? []
      const existing = items.find((i) => trackKey(i.storageBucket, i.storagePath) === key)
      if (existing) await playlists.removeItem(existing)
      else await playlists.addItem(favoriteId, track.source)
    },
    [favoriteId, playlists],
  )

  const membership = useCallback(
    (bucket: string, path: string): CollectionMembership[] => {
      const key = trackKey(bucket, path)
      const out: CollectionMembership[] = []
      for (const p of playlists.playlists) {
        const items = playlists.itemsByPlaylist[p.id] ?? []
        const item = items.find((i) => trackKey(i.storageBucket, i.storagePath) === key)
        if (item) {
          out.push({
            collectionId: p.id,
            collectionName: p.isFavorite ? FAVORITES_NAME : p.name,
            kind: p.isFavorite ? 'favorites' : 'playlist',
            item,
          })
        }
      }
      return out
    },
    [playlists.playlists, playlists.itemsByPlaylist],
  )

  const isLoading = reading.isLoading || playlists.isLoading

  return {
    collections,
    isLoading,
    loadFailed: !!playlists.loadError || (!playlists.isLoading && !!owner && owner === favoriteAttemptOwner && !favoriteId),
    favoriteId,
    favoriteKeySet,
    toggleFavorite,
    membership,
    createPlaylist: playlists.createPlaylist,
    renamePlaylist: playlists.renamePlaylist,
    deletePlaylist: playlists.deletePlaylist,
    addItem: playlists.addItem,
    removeItem: playlists.removeItem,
    reloadPlaylists,
  }
}
