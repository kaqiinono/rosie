'use client'

import Link from 'next/link'
import { useChineseContext } from '../context/ChineseContext'
import { StickerCard } from '@rosie/ui'
import { useChineseCharData } from '../hooks/useChineseCharData'
import { FavoriteButton } from '../favorites/FavoriteButton'
import { wrongFavorite } from '../favorites/wrongFavorite'
import { OptionalWritingHint } from '../writing-options'

const KIND_LABEL: Record<string, string> = {
  pinyin: '拼音',
  stroke: '笔顺',
  phrase: '词语',
  recite: '背诵',
  accumulation: '日积月累',
}

export default function ChineseWrongPage() {
  const { unresolvedWrong, bookSlug, user } = useChineseContext()
  const { charByKey, holds } = useChineseCharData(user)

  return (
    <div className="mx-auto max-w-lg px-4 py-6">
      <header>
        <h1 className="text-xl font-extrabold text-text-primary">错题本</h1>
        <p className="mt-1 text-sm text-text-secondary">练错的字词会出现在这里</p>
      </header>

      {unresolvedWrong.length === 0 ? (
        <p className="mt-8 text-center text-sm text-text-secondary">暂无错题，继续保持！</p>
      ) : (
        <ul className="mt-6 space-y-2">
          {unresolvedWrong.map((row) => {
            const favorite = wrongFavorite(row,bookSlug,charByKey,holds)
            const label =
              row.itemType === 'char'
                ? (() => {
                    const parts = row.itemKey.split('::')
                    return parts.length >= 2 ? parts[parts.length - 2]! : row.itemKey
                  })()
                : favorite?.title ?? row.itemKey.split('::').find((p) => /[\u4e00-\u9fff]{2,}/.test(p)) ??
                  row.itemKey
            return (
              <StickerCard
                as="li"
                tone="danger"
                size="sm"
                radius="md"
                elevation="sm"
                key={`${row.itemKey}-${row.wrongKind}`}
                className="flex items-center justify-between"
              >
                <div>
                  <span className="text-lg font-bold text-rose-900">{label}</span>
                  <span className="ml-2 text-xs font-semibold text-rose-600">
                    {KIND_LABEL[row.wrongKind] ?? row.wrongKind}
                  </span>
                </div>
                {favorite && <FavoriteButton compact question={favorite} />}
                {row.itemType === 'char' && row.wrongKind === 'pinyin' && (
                  <Link
                    href="/chinese/chars/quiz"
                    className="text-xs font-bold text-rose-700 no-underline"
                  >
                    再练
                  </Link>
                )}
                {row.itemType === 'char' && row.wrongKind === 'stroke' && row.itemKey.endsWith('::challenge') && (
                  <OptionalWritingHint char={label} />
                )}
                {row.itemType === 'char' && row.wrongKind === 'stroke' && !row.itemKey.endsWith('::challenge') && (
                  <Link
                    href="/chinese/chars/writing"
                    className="text-xs font-bold text-rose-700 no-underline"
                  >
                    再练
                  </Link>
                )}
                {row.itemType === 'phrase' && (
                  <Link
                    href="/chinese/chars"
                    className="text-xs font-bold text-rose-700 no-underline"
                  >
                    再练
                  </Link>
                )}
                {row.itemType === 'accumulation' && (
                  <Link
                    href="/chinese/accumulation"
                    className="text-xs font-bold text-rose-700 no-underline"
                  >
                    再练
                  </Link>
                )}
              </StickerCard>
            )
          })}
        </ul>
      )}

      <Link
        href="/chinese/daily"
        className="mt-8 block text-center text-xs font-semibold text-text-secondary no-underline hover:underline"
      >
        返回今日语文 →
      </Link>
    </div>
  )
}
