'use client'

import Image from 'next/image'
import { StickerCard } from '@rosie/ui'
import { Progress, Spinner } from '@rosie/ui/themes'
import { useId, useMemo, useState } from 'react'
import { useAuth } from '@rosie/core'
import { compareStages, useWordData, useWordMastery, wordKey } from '@rosie/english'

type StageProgress = {
  stage: string
  practiced: number
  total: number
}

export default function EnglishStatsPanel() {
  const { user } = useAuth()
  const [expanded, setExpanded] = useState(false)
  const panelId = useId()
  const requestUser = expanded ? user : null
  const { vocab, isLoading: isVocabLoading } = useWordData(requestUser)
  const { masteryMap, isLoading: isMasteryLoading } = useWordMastery(requestUser)
  const isLoading = isVocabLoading || isMasteryLoading

  const progress = useMemo((): StageProgress[] => {
    const wordsByStage = new Map<string, Set<string>>()

    for (const entry of vocab) {
      const stage = entry.stage?.trim()
      if (!stage) continue
      const keys = wordsByStage.get(stage) ?? new Set<string>()
      keys.add(wordKey(entry))
      wordsByStage.set(stage, keys)
    }

    return [...wordsByStage.entries()]
      .sort(([a], [b]) => compareStages(a, b))
      .map(([stage, keys]) => ({
        stage,
        total: keys.size,
        practiced: [...keys].filter((key) => {
          const mastery = masteryMap[key]
          return Boolean(
            mastery && ((mastery.correct ?? 0) + (mastery.incorrect ?? 0) > 0 || mastery.lastSeen),
          )
        }).length,
      }))
  }, [vocab, masteryMap])

  if (!user) return null

  return (
    <StickerCard as="section" size="none" elevation="sm">
      <button // native-ok: 整行展开学习概览，内容包含图标、标题与副标题
        type="button"
        onClick={() => setExpanded((value) => !value)}
        aria-expanded={expanded}
        aria-controls={panelId}
        className="flex min-h-16 w-full cursor-pointer items-center gap-3 rounded-3xl px-3.5 py-2.5 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700 sm:px-4"
      >
        <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-amber-50">
          <Image
            src="/english-adventure/progress.webp"
            alt=""
            width={34}
            height={34}
            unoptimized
          />
        </span>
        <span className="grid min-w-0 grow gap-0.5 sm:flex sm:items-baseline sm:gap-3">
          <span className="text-text-primary text-[15px] leading-tight font-black">学习概览</span>
          <span className="text-text-secondary text-xs leading-snug font-semibold">查看各词库进度</span>
        </span>
        <span
          aria-hidden
          className="grid size-7 shrink-0 place-items-center rounded-full bg-amber-100 text-amber-900"
        >
          <span
            className={`size-2 rounded-[1px] border-r-2 border-b-2 border-current transition-transform motion-reduce:transition-none ${expanded ? 'mt-1 -rotate-135' : '-mt-1 rotate-45'}`}
          />
        </span>
      </button>

      <div id={panelId} hidden={!expanded}>
        {expanded && (
          <div className="grid grid-cols-2 gap-2.5 px-3.5 pb-3.5 sm:grid-cols-3 sm:px-4 lg:grid-cols-4">
            {isLoading ? (
              <div
                role="status"
                className="text-text-secondary col-span-full flex items-center justify-center gap-2 py-3 text-xs font-semibold"
              >
                <Spinner />
                正在加载词库进度…
              </div>
            ) : progress.length > 0 ? (
              progress.map((item) => (
                <StickerCard key={item.stage} variant="soft" tone="mint" size="sm" radius="md">
                  <div className="mb-2 flex items-center gap-1.5">
                    <Image
                      src="/english-adventure/reading.webp"
                      alt=""
                      width={24}
                      height={24}
                      unoptimized
                    />
                    <span className="text-xs font-extrabold text-emerald-950">{item.stage} 词库</span>
                  </div>
                  <div className="mb-1.5 font-fredoka text-xl leading-none font-black text-emerald-900 tabular-nums">
                    {item.practiced}/{item.total}
                  </div>
                  <Progress
                    size="1"
                    color="green"
                    value={(item.practiced / item.total) * 100}
                    aria-label={`${item.stage} 词库练习进度`}
                  />
                  <div className="text-text-secondary mt-1.5 text-[11px] leading-snug font-semibold">
                    已练习 / 总单词
                  </div>
                </StickerCard>
              ))
            ) : (
              <div className="text-text-secondary col-span-full py-3 text-center text-xs font-semibold">
                暂无词库数据
              </div>
            )}
          </div>
        )}
      </div>
    </StickerCard>
  )
}
