'use client'

import { useState } from 'react'
import { useAuth } from '@rosie/core'
import { StickerCard } from '@rosie/ui'
import { Badge, Button, Spinner, TextField } from '@rosie/ui/themes'
import { SettingsArtwork } from './SettingsArtwork'
import {
  changePool,
  entriesStore,
  poolLabels,
  wheelStore,
  type PoolEntry,
  type PoolKind,
} from '@rosie/rewards'

function PoolEditor({
  userId,
  kind,
  entries,
}: {
  userId: string
  kind: PoolKind
  entries: PoolEntry[]
}) {
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const label = poolLabels[kind]

  async function save(removeId?: string) {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      if (removeId) {
        await changePool(kind, 'delete', { p_id: removeId })
        entriesStore.patchSessionData(userId, (rows) => rows.filter((row) => row.id !== removeId))
      } else {
        const entry = await changePool(kind, 'add', { p_name: name.trim() })
        if (entry) entriesStore.patchSessionData(userId, (rows) => [...rows, entry])
        setName('')
      }
      wheelStore.invalidate(userId)
    } catch (err) {
      setError(err instanceof Error ? err.message : '操作失败，请重试。')
    } finally {
      setBusy(false)
    }
  }

  return (
    <StickerCard as="section" tone="white" size="md" elevation="sm">
      <div className="flex items-center gap-2.5">
        <SettingsArtwork name={kind === 'reward' ? 'awards' : 'draw'} size={44} />
        <h2 className="text-text-primary text-lg font-black">{label}池</h2>
        <Badge variant="soft" radius="full" color={kind === 'reward' ? 'amber' : 'violet'}>
          {entries.length} 项
        </Badge>
      </div>
      <p className="text-text-secondary mt-1 text-sm">
        {kind === 'reward'
          ? '启用的奖励自动用于转盘和生命树盲盒。开启「抽后移出」后，抽中的奖励会停用。'
          : '按转盘权重随机抽取；默认可重复，开启“抽后移出”则停用。'}
      </p>
      <form
        className="my-4 flex gap-2"
        onSubmit={(event) => {
          event.preventDefault()
          void save()
        }}
      >
        <TextField.Root
          aria-label={label + '名称'}
          placeholder={label + '名称'}
          maxLength={100}
          value={name}
          disabled={busy}
          onChange={(event) => setName(event.target.value)}
          className="min-w-0 flex-1"
          size="3"
        />
        <Button type="submit" size="3" disabled={busy || !name.trim()}>
          添加
        </Button>
      </form>
      {error && (
        <p role="alert" className="text-sm text-rose-700">
          {error}
        </p>
      )}
      {entries.length === 0 && <p className="text-text-muted text-sm">还没有{label}</p>}
      <ul className="divide-border-light divide-y">
        {entries.map((entry) => (
          <li key={entry.id} className="flex items-center justify-between gap-4 py-2">
            <div className="min-w-0 wrap-anywhere">
              {entry.name}
              {entry.enabled === false && (
                <div className="mt-1">
                  <Badge variant="soft" color="gray">
                    已停用，可在转盘点亮
                  </Badge>
                </div>
              )}
            </div>
            <Button
              type="button"
              variant="soft"
              color="red"
              size="2"
              disabled={busy}
              aria-label={'删除' + entry.name}
              className="shrink-0"
              onClick={() => void save(entry.id)}
            >
              删除
            </Button>
          </li>
        ))}
      </ul>
    </StickerCard>
  )
}

export function DrawPoolManager() {
  const { user } = useAuth()
  const { data, isLoading, error } = entriesStore.useSessionData(user)
  if (!user || isLoading)
    return (
      <p role="status" className="text-text-secondary flex items-center gap-2">
        <Spinner />
        正在读取奖惩池…
      </p>
    )
  if (error)
    return (
      <Button
        variant="soft"
        onClick={() => {
          entriesStore.invalidate(user.id)
          void entriesStore.ensureLoaded(user.id)
        }}
      >
        读取失败，点击重试
      </Button>
    )
  return (
    <div className="grid items-start gap-4 sm:grid-cols-2">
      {(['reward', 'penalty'] as const).map((kind) => (
        <PoolEditor
          key={user.id + kind}
          kind={kind}
          userId={user.id}
          entries={data.filter((row) => row.kind === kind)}
        />
      ))}
    </div>
  )
}
