'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { useWordsContext } from '../../WordsContext'
import { useEnglishWrong } from '../../hooks/useEnglishWrong'
import { useHardWords } from '../../hooks/useHardWords'
import { findWordByKey, practiceHrefForWord, wordKey } from '../../utils/english-helpers'
import { getWordMasteryLevel } from '@rosie/core'
import SpeakButton from './SpeakButton'
import HardWordDetails from './HardWordDetails'
import type { HardWordSource } from '../../utils/hard-words'
import { StickerCard } from '@rosie/ui'
import { Badge, Button, IconButton, Tabs } from '@rosie/ui/themes'

const sourceNames = { film: '电影', story: '故事屋', reading: '课文阅读' }

function filmTime(positionMs: number) {
  const seconds = Math.floor(positionMs / 1000)
  const hours = Math.floor(seconds / 3600)
  const minutes = Math.floor(seconds / 60) % 60
  const remainder = String(seconds % 60).padStart(2, '0')
  return hours ? hours + ':' + String(minutes).padStart(2, '0') + ':' + remainder : minutes + ':' + remainder
}

function HardWordSources({ sources }: { sources: HardWordSource[] }) {
  return <ul className="space-y-2">
    {sources.map((source) => <li key={source.id}>
      <div className="flex flex-wrap items-center gap-2">
        <Badge variant="soft" radius="full" color="amber">{sourceNames[source.kind]}</Badge>
        <Link className="text-sm font-bold underline underline-offset-2" href={source.href}>
          {source.title}{source.positionMs !== undefined ? ' · ' + filmTime(source.positionMs) : ''}
        </Link>
      </div>
      <p className="mt-1 whitespace-pre-line text-sm text-text-secondary" lang={source.kind === 'film' ? undefined : 'en'}>
        {source.sentence}
      </p>
    </li>)}
  </ul>
}

type StatusFilter = 'unresolved' | 'resolved' | 'all'

const STATUS_TABS: { key: StatusFilter; label: string }[] = [
  { key: 'unresolved', label: '未改正' },
  { key: 'resolved', label: '已改正' },
  { key: 'all', label: '全部' },
]

function formatWhen(iso: string): string {
  if (!iso) return ''
  const t = new Date(iso).getTime()
  if (!Number.isFinite(t)) return ''
  const diff = (Date.now() - t) / 1000
  if (diff < 86400) return '今天'
  if (diff < 86400 * 2) return '昨天'
  const d = new Date(iso)
  return `${d.getMonth() + 1}/${d.getDate()}`
}

export default function EnglishHardWordsPage() {
  const { user, vocab, masteryMap, selStage, isVocabLoading } = useWordsContext()
  const { rows, removeWrong, refetch } = useEnglishWrong(user)
  const { savedWords, isLoading: savedWordsLoading, error: savedWordsError, retry } = useHardWords()
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('unresolved')
  const [selectedSavedKey, setSelectedSavedKey] = useState<string>()
  const savedEntries = useMemo(() => [...savedWords.entries()].sort(([a], [b]) => a.localeCompare(b, 'en')), [savedWords])
  const selectedSaved = selectedSavedKey ? savedWords.get(selectedSavedKey) : undefined

  // Single-textbook: only words that resolve in the active stage's vocab.
  const items = useMemo(() => {
    return rows
      .map((row) => {
        const entry = findWordByKey(vocab, row.wordKey)
        if (!entry) return null
        return { row, entry }
      })
      .filter((x): x is NonNullable<typeof x> => x != null)
      .filter(({ row }) => {
        if (statusFilter === 'unresolved') return !row.resolved
        if (statusFilter === 'resolved') return row.resolved
        return true
      })
  }, [rows, vocab, statusFilter])

  const stageRows = useMemo(() => {
    const keys = new Set(vocab.map((w) => wordKey(w)))
    return rows.filter((r) => keys.has(r.wordKey))
  }, [rows, vocab])

  const unresolvedCount = stageRows.filter((r) => !r.resolved).length
  const resolvedCount = stageRows.filter((r) => r.resolved).length

  return (
    <div className="relative z-1 mx-auto max-w-[720px] px-4 py-6 pb-16">
      <div
        className="mb-5 rounded-[16px] px-5 py-4"
        style={{
          background: 'rgba(233,69,96,.12)',
          border: '1.5px solid var(--wm-border)',
        }}
      >
        <div className="flex items-center gap-2">
          <span className="text-2xl">📕</span>
          <h1 className="font-fredoka text-[20px] font-extrabold text-[var(--wm-text)]">难词本</h1>
        </div>
        <p className="mt-1.5 text-[13px] leading-relaxed text-[var(--wm-text-dim)]">
          电影、故事、课文里的手动收藏，以及教材练习错词。
        </p>
      </div>

      <Tabs.Root defaultValue="saved">
        <Tabs.List size="2" className="mb-5">
          <Tabs.Trigger value="saved">手动收藏{savedWords.size > 0 ? ' · ' + savedWords.size : ''}</Tabs.Trigger>
          <Tabs.Trigger value="practice">练习错词{unresolvedCount > 0 ? ' · ' + unresolvedCount : ''}</Tabs.Trigger>
        </Tabs.List>
        <Tabs.Content value="saved">
          {savedWordsLoading && <p role="status" className="py-5 text-sm text-[var(--wm-text-dim)]">正在加载收藏…</p>}
          {Boolean(savedWordsError) && <div role="alert" className="mb-3 flex items-center gap-2 text-sm text-[var(--wm-text)]">
            暂时无法读取收藏。
            <Button type="button" variant="soft" onClick={retry}>重试</Button>
          </div>}
          {!savedWordsLoading && !savedWordsError && savedEntries.length === 0 && (
            <p className="py-5 text-sm text-[var(--wm-text-dim)]">在电影、故事或课文中手动添加的难词会出现在这里。</p>
          )}
          <ul className="space-y-2">
            {savedEntries.map(([key, { term }]) => <li key={key}>
              <StickerCard tone="paper" elevation="flat" size="sm">
                <div className="mb-2 flex items-center gap-2">
                  <Button type="button" variant="ghost" color="amber" className="font-bold"
                    onClick={() => setSelectedSavedKey(key)}>{term}</Button>
                  <SpeakButton word={term} size="1" />
                </div>
              </StickerCard>
            </li>)}
          </ul>
          {selectedSaved && <HardWordDetails term={selectedSaved.term}
            actions={selectedSaved.sources.length > 0 && <section aria-labelledby="hard-word-sources">
              <h4 id="hard-word-sources" className="mb-2 text-sm font-bold">收藏来源</h4>
              <HardWordSources sources={selectedSaved.sources} />
            </section>}
            onClose={() => setSelectedSavedKey(undefined)} />}
        </Tabs.Content>
        <Tabs.Content value="practice">
          <p className="mb-3 text-sm text-[var(--wm-text-dim)]">
            当前教材{selStage ? `（${selStage}）` : ''} · 再练答对后自动标记已改正
          </p>
      <div className="mb-5 flex flex-wrap gap-2">
        {STATUS_TABS.map((tab) => (
          <Button
            key={tab.key}
            type="button"
            onClick={() => setStatusFilter(tab.key)}
            variant={statusFilter === tab.key ? 'ghost' : 'outline'}
            color="gray"
            size="1"
          >
            {tab.label}
            <span className="ml-1 opacity-80">
              {tab.key === 'unresolved'
                ? unresolvedCount
                : tab.key === 'resolved'
                  ? resolvedCount
                  : stageRows.length}
            </span>
          </Button>
        ))}
      </div>

      {isVocabLoading ? (
        <div className="py-16 text-center text-[13px] text-[var(--wm-text-dim)]">加载词库中…</div>
      ) : items.length === 0 ? (
        <div
          className="flex flex-col items-center gap-3 rounded-[16px] border-2 border-dashed py-16 text-center"
          style={{ borderColor: 'var(--wm-border)' }}
        >
          <div className="text-5xl">{statusFilter === 'unresolved' ? '🎉' : '📭'}</div>
          <div className="text-[15px] font-bold text-[var(--wm-text)]">
            {statusFilter === 'unresolved'
              ? '没有待改正的难词'
              : statusFilter === 'resolved'
                ? '还没有已改正记录'
                : '难词本是空的'}
          </div>
          <p className="max-w-[280px] text-[12px] text-[var(--wm-text-dim)]">
            本册练习答错会收录于此；其它教材请先切换顶部教材
          </p>
          <Link
            href="/english/words/practice"
            className="mt-1 rounded-full px-4 py-2 text-[12px] font-bold text-white no-underline"
            style={{ background: 'var(--wm-accent)' }}
          >
            去练习 →
          </Link>
        </div>
      ) : (
        <div className="space-y-2">
          {items.map(({ row, entry }) => {
            const mastery = masteryMap[row.wordKey]
            const level = getWordMasteryLevel(mastery?.correct ?? 0)
            const isResolved = row.resolved
            return (
              <div
                key={row.wordKey}
                className="flex items-center gap-3 rounded-[14px] px-4 py-3"
                style={{
                  background: 'var(--wm-surface)',
                  border: `1.5px solid ${isResolved ? 'rgba(34,197,94,.25)' : 'rgba(233,69,96,.25)'}`,
                  opacity: isResolved ? 0.8 : 1,
                }}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span
                      className={`font-fredoka text-[17px] font-extrabold ${isResolved ? 'text-green-600 line-through' : 'text-[var(--wm-text)]'}`}
                    >
                      {entry.word}
                    </span>
                    <SpeakButton entry={entry} word={entry.word} size="1" />
                  </div>
                  <div className="mt-0.5 text-[12px] text-[var(--wm-text-dim)]">
                    {entry.explanation}
                  </div>
                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                    <span className="rounded-full bg-white/10 px-2 py-px text-[10px] font-semibold text-[var(--wm-text-dim)]">
                      {entry.unit} · {entry.lesson}
                    </span>
                    <span
                      className={`rounded-full px-2 py-px text-[10px] font-bold ${isResolved ? 'bg-green-500/15 text-green-400' : 'bg-red-500/15 text-red-400'}`}
                    >
                      {isResolved ? '已改正' : '未改正'}
                    </span>
                    <span className="text-[10px] text-[var(--wm-text-dim)]">
                      {isResolved ? formatWhen(row.resolvedAt ?? '') : formatWhen(row.addedAt)}
                    </span>
                    <span className="text-[10px] text-[var(--wm-text-dim)]">掌握 Lv.{level}</span>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  {!isResolved && (
                    <Link
                      href={practiceHrefForWord(row.wordKey)}
                      className="rounded-full px-3 py-1.5 text-[11px] font-extrabold text-white no-underline"
                      style={{ background: 'var(--wm-accent)' }}
                    >
                      再练 ✨
                    </Link>
                  )}
                  <IconButton
                    type="button"
                    onClick={() => void removeWrong(row.wordKey).then(() => refetch())}
                    title="从难词本移除"
                    variant="outline"
                    color="gray"
                    size="1"
                  >
                    ✕
                  </IconButton>
                </div>
              </div>
            )
          })}
        </div>
      )}
        </Tabs.Content>
      </Tabs.Root>
    </div>
  )
}
