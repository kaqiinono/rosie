'use client'

import { useState } from 'react'
import Link from 'next/link'
import { LearningIcon, PageShell, StickerCard } from '@rosie/ui'
import { Badge } from '@rosie/ui/themes'
import type { User } from '@supabase/supabase-js'
import { useAudioCollections } from '../hooks/useAudioCollections'
import { usePlaylistPlayer } from '@rosie/player'
import PlaylistSidebar from './PlaylistSidebar'
import CollectionView from './CollectionView'
import { PlayerDock } from '@rosie/player'
import {
  trackKey,
  type AudioCollection,
  type AudioPlaylistItem,
  type PlayerTrack,
} from '@rosie/player'

/** 把 `pl:uuid` / `favorites` 解析成真实 audio_playlists 行 id（虚拟收藏夹返回 null）。 */
function resolvePlaylistId(c: AudioCollection, favoriteId: string | null): string | null {
  if (c.id === 'favorites') return favoriteId
  if (c.id.startsWith('pl:')) return c.id.slice(3)
  return null
}

export default function AudioManagerPage({ user }: { user: User | null }) {
  const [selectedId, setSelectedId] = useState('favorites')
  const [flash, setFlash] = useState<string | null>(null)

  const col = useAudioCollections(user)
  const player = usePlaylistPlayer()

  function showFlash(msg: string) {
    setFlash(msg)
    window.setTimeout(() => setFlash(null), 1800)
  }

  const selected = col.collections.find((c) => c.id === selectedId) ?? null

  const current = player.current
  const currentKey = current?.source
    ? trackKey(current.source.storageBucket, current.source.storagePath)
    : null
  const currentIsFavorite = currentKey !== null && col.favoriteKeySet.has(currentKey)

  // 选中收藏夹视图里某曲目对应的 item（虚拟收藏夹不可移除）
  function itemInSelected(track: PlayerTrack): AudioPlaylistItem | null {
    if (!selected || !selected.acceptsItems || !track.source) return null
    const realId = resolvePlaylistId(selected, col.favoriteId)
    if (!realId) return null
    const entry = col
      .membership(track.source.storageBucket, track.source.storagePath)
      .find((e) => e.collectionId === realId)
    return entry?.item ?? null
  }

  if (!user) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3">
        <div className="text-4xl opacity-30">🔐</div>
        <div className="text-sm text-slate-500">请先登录</div>
        <Link
          href="/auth"
          className="rounded-full px-4 py-2 text-[13px] font-bold text-white"
          style={{ background: '#6366f1' }}
        >
          去登录
        </Link>
      </div>
    )
  }

  return (
    <PageShell
      icon={<LearningIcon name="readAloud" size={28} />}
      title="媒体收藏夹"
      backHref="/setting"
      backLabel="返回个人配置"
      width="default"
      headerFeedback={
        flash && (
          <Badge color="green" variant="soft" role="status">
            {flash}
          </Badge>
        )
      }
    >
      <div className="flex flex-col items-start gap-4 pb-12 md:flex-row">
        <StickerCard size="sm" elevation="sm" className="w-full shrink-0 md:w-auto">
          <PlaylistSidebar
            collections={col.collections}
            selectedId={selectedId}
            onSelect={setSelectedId}
            onCreate={async (name) => {
              await col.createPlaylist(name)
              showFlash(`已创建「${name}」`)
            }}
            onRename={async (c, name) => {
              const plId = resolvePlaylistId(c, col.favoriteId)
              if (plId) await col.renamePlaylist(plId, name)
            }}
            onDelete={async (c) => {
              const plId = resolvePlaylistId(c, col.favoriteId)
              if (!plId) return
              if (!window.confirm(`确定删除收藏夹「${c.name}」？`)) return
              await col.deletePlaylist(plId)
              if (selectedId === c.id) setSelectedId('favorites')
            }}
            onPlay={(c) => {
              if (c.tracks.length === 0) {
                showFlash('收藏夹为空')
                return
              }
              player.play(c.tracks)
            }}
            onEnqueue={(c) => {
              if (c.tracks.length === 0) {
                showFlash('收藏夹为空')
                return
              }
              player.enqueue(c.tracks)
              showFlash(`已加入播放列表（${c.tracks.length}）`)
            }}
          />
        </StickerCard>

        <StickerCard size="md" elevation="sm" className="w-full min-w-0 flex-1">
          {selected ? (
            <CollectionView
              collection={selected}
              currentKey={currentKey}
              onPlayTrack={(track) => player.play([track])}
              onPlayAll={() => player.play(selected.tracks)}
              onEnqueueAll={() => {
                player.enqueue(selected.tracks)
                showFlash(`已加入播放列表（${selected.tracks.length}）`)
              }}
              getItem={itemInSelected}
              onRemove={(item) => void col.removeItem(item)}
            />
          ) : null}
        </StickerCard>
      </div>

      <PlayerDock
        player={player}
        theme="light"
        isFavorite={currentIsFavorite}
        onToggleFavorite={() => {
          if (player.current) void col.toggleFavorite(player.current)
        }}
      />
    </PageShell>
  )
}
