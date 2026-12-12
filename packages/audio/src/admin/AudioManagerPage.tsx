'use client'

import { useState } from 'react'
import Link from 'next/link'
import { LearningIcon, PageShell, StickerCard } from '@rosie/ui'
import { Badge, Button } from '@rosie/ui/themes'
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
  const [flash, setFlash] = useState<{ msg: string; failed: boolean } | null>(null)

  const col = useAudioCollections(user)
  const player = usePlaylistPlayer()

  function showFlash(msg: string, failed = false) {
    const notice = { msg, failed }
    setFlash(notice)
    window.setTimeout(() => setFlash(current => current === notice ? null : current), 2500)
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
          <Badge color={flash.failed ? 'red' : 'green'} variant="soft" role="status">
            {flash.msg}
          </Badge>
        )
      }
    >
      {col.loadFailed && <p role="alert">暂时无法读取收藏夹。 <Button onClick={col.reloadPlaylists}>重试</Button></p>}
      <div className="flex flex-col items-start gap-4 pb-12 md:flex-row">
        <StickerCard size="sm" elevation="sm" className="w-full shrink-0 md:w-auto">
          <PlaylistSidebar
            collections={col.collections}
            selectedId={selectedId}
            onSelect={setSelectedId}
            onCreate={async (name) => {
              const created = await col.createPlaylist(name)
              if (!created) {
                showFlash('创建失败，请重试', true)
                return false
              }
              showFlash(`已创建「${name}」`)
              return true
            }}
            onRename={async (c, name) => {
              const plId = resolvePlaylistId(c, col.favoriteId)
              if (!plId || !(await col.renamePlaylist(plId, name))) showFlash('改名失败，请重试', true)
            }}
            onDelete={async (c) => {
              const plId = resolvePlaylistId(c, col.favoriteId)
              if (!plId) return
              if (!window.confirm(`确定删除收藏夹「${c.name}」？`)) return
              if (!(await col.deletePlaylist(plId))) {
                showFlash('删除失败，请重试', true)
                return
              }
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
              destinations={col.collections.filter(c =>
                c.acceptsItems && c.id !== selected.id && resolvePlaylistId(c, col.favoriteId))}
              onAdd={async (track, destination) => {
                const id = resolvePlaylistId(destination, col.favoriteId)
                if (!id || !track.source) return
                const saved = await col.addItem(id, track.source)
                showFlash(saved ? `已收藏到「${destination.name}」` : '收藏失败，请重试', !saved)
              }}
              onRemove={async (item) => {
                if (!(await col.removeItem(item))) showFlash('移除失败，请重试', true)
              }}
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
