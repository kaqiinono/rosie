'use client'

import { useState } from 'react'
import type { SpellButtonStyle } from './SpellTiles'
import { Button } from '@rosie/ui/themes'

export type WordRoundsPracticeType = 'gap' | 'extensions'

interface PracticeSetupProps {
  scopeLabel: string
  onStart: (
    types: ('A' | 'B' | 'C' | 'D')[],
    preview: boolean,
    buttonStyle: SpellButtonStyle,
  ) => void
  onPrint?: (types: ('A' | 'B' | 'C' | 'D')[]) => void
  /** When true, the Type D toggle (课文语境填空) is shown — set when at least one
   *  filtered word comes from the focus lesson and has a passage sentence. */
  typeDAvailable?: boolean
  /** Initial button style (typically from context). Defaults to 'candy'. */
  initialButtonStyle?: SpellButtonStyle
  wordRounds?: {
    available: Record<WordRoundsPracticeType, boolean>
    loading: boolean
    onStart: (type: WordRoundsPracticeType, includeSpelling: boolean, style: SpellButtonStyle) => void
  }
}

export default function PracticeSetup({
  scopeLabel,
  onStart,
  onPrint,
  typeDAvailable,
  initialButtonStyle = 'candy',
  wordRounds,
}: PracticeSetupProps) {
  const [typeA, setTypeA] = useState(true)
  const [typeB, setTypeB] = useState(false)
  const [typeC, setTypeC] = useState(true)
  const [typeD, setTypeD] = useState(true)
  const [preview, setPreview] = useState(false)
  const [buttonStyle, setButtonStyle] = useState<SpellButtonStyle>(initialButtonStyle)
  const [wordRoundsType, setWordRoundsType] = useState<WordRoundsPracticeType | null>(null)
  const activeWordRoundsType = wordRounds ? wordRoundsType : null

  const collectTypes = (): ('A' | 'B' | 'C' | 'D')[] => {
    const types: ('A' | 'B' | 'C' | 'D')[] = []
    if (typeA) types.push('A')
    if (typeB) types.push('B')
    if (typeC) types.push('C')
    if (typeD && typeDAvailable) types.push('D')
    return types
  }

  const handleStart = () => {
    if (activeWordRoundsType && wordRounds) {
      wordRounds.onStart(activeWordRoundsType, activeWordRoundsType === 'gap' && typeC, buttonStyle)
      return
    }
    const types = collectTypes()
    if (!types.length) {
      alert('请至少选一种题型！')
      return
    }
    onStart(types, preview, buttonStyle)
  }

  const handlePrint = () => {
    const types = collectTypes()
    if (!types.length) {
      alert('请至少选一种题型！')
      return
    }
    onPrint?.(types)
  }

  const baseTypes = [
    { key: 'A', label: 'A. 释义→选单词', checked: typeA, toggle: setTypeA },
    { key: 'B', label: 'B. 单词→选释义', checked: typeB, toggle: setTypeB },
    { key: 'C', label: 'C. 释义→默写', checked: typeC, toggle: setTypeC },
  ] as const

  return (
    <div className="mb-5 rounded-[var(--wm-radius)] border border-[var(--wm-border)] bg-[var(--wm-surface)] p-6">
      <h2 className="font-fredoka mb-3.5 text-[1.35rem] text-[var(--wm-accent2)]">🎯 练习设置</h2>

      <div className="mb-3 flex flex-wrap items-center gap-2">
        <span className="min-w-[60px] text-[0.875rem] font-bold text-[var(--wm-text-dim)]">
          题型
        </span>
        <div className="flex flex-wrap gap-2">
          {baseTypes.map((t) => {
            const combinesWithGap = activeWordRoundsType === 'gap' && t.key === 'C'
            const checked = (!activeWordRoundsType || combinesWithGap) && t.checked
            return (
              <Button
                key={t.key}
                onClick={() => {
                  if (activeWordRoundsType && !combinesWithGap) setWordRoundsType(null)
                  t.toggle(!checked)
                }}
                aria-pressed={checked}
                variant={checked ? 'solid' : 'soft'}
                color={checked ? 'red' : 'gray'}
                size="2"
              >
                {t.label}
              </Button>
            )
          })}
          {typeDAvailable && (
            <Button
              key="D"
              onClick={() => {
                setWordRoundsType(null)
                setTypeD(activeWordRoundsType ? true : !typeD)
              }}
              title="本周重点课的词，挖空课文原句作答"
              aria-pressed={!activeWordRoundsType && typeD}
              variant={!activeWordRoundsType && typeD ? 'solid' : 'soft'}
              color={!activeWordRoundsType && typeD ? 'red' : 'gray'}
              size="2"
            >
              📖 D. 课文语境填空
            </Button>
          )}
          {wordRounds && ([
            { type: 'gap', label: 'E. 单词挖空' },
            { type: 'extensions', label: 'F. 扩展填空' },
          ] as const).map(({ type, label }) => (
            <Button
              key={type}
              type="button"
              onClick={() => setWordRoundsType(activeWordRoundsType === type ? null : type)}
              disabled={wordRounds.loading || !wordRounds.available[type]}
              aria-pressed={activeWordRoundsType === type}
              variant={activeWordRoundsType === type ? 'solid' : 'soft'}
              color={activeWordRoundsType === type ? 'red' : 'gray'}
              size="2"
            >
              {label}
            </Button>
          ))}
        </div>
      </div>
      {wordRounds && (wordRounds.loading ? <p role="status">正在加载词库…</p> : <>
        {!wordRounds.available.gap && <p className="mb-3 text-sm text-[var(--wm-text-dim)]">E · 当前范围没有可挖空的单词。</p>}
        {!wordRounds.available.extensions && <p className="mb-3 text-sm text-[var(--wm-text-dim)]">F · 当前范围没有含目标词或其词形的例句。</p>}
      </>)}
      {activeWordRoundsType && (
        <p className="mb-3 text-sm text-[var(--wm-text-dim)]">
          {activeWordRoundsType === 'gap' ? '按自然拼读补全字母组合，可搭配 C. 释义→默写。' : '根据词条例句，选出空位处的单词或词形。'}
          按当前筛选的单词出题。
        </p>
      )}

      {/* Spell tile style — only matters when Type C is in the mix, but we always show
          it here so the choice is visible at the entry. */}
      <div className={activeWordRoundsType === 'extensions' ? 'hidden' : 'mb-3 flex flex-wrap items-center gap-2'}>
        <span
          className="min-w-[60px] text-[0.875rem] font-bold text-[var(--wm-text-dim)]"
          title="默写题字母池按钮样式"
        >
          字母砖
        </span>
        <div className="flex flex-wrap gap-2">
          <Button
            onClick={() => setButtonStyle('candy')}
            title="SVG 水果造型（草莓 / 蓝莓 / 爱心 / 糖果 / 棉花糖）"
            aria-pressed={buttonStyle === 'candy'}
            variant={buttonStyle === 'candy' ? 'solid' : 'soft'}
            color={buttonStyle === 'candy' ? 'red' : 'gray'}
            size="2"
          >
            🍓 糖果造型
          </Button>
          <Button
            onClick={() => setButtonStyle('jelly')}
            title="圆角果冻砖（5 色彩虹）"
            aria-pressed={buttonStyle === 'jelly'}
            variant={buttonStyle === 'jelly' ? 'solid' : 'soft'}
            color={buttonStyle === 'jelly' ? 'red' : 'gray'}
            size="2"
          >
            💎 果冻砖
          </Button>
        </div>
      </div>

      <div className={activeWordRoundsType ? 'hidden' : 'mb-3 flex flex-wrap items-center gap-2'}>
        <span className="min-w-[60px] text-[0.875rem] font-bold text-[var(--wm-text-dim)]">
          预览卡片
        </span>
        <button // native-ok: 整块可点击容器（内含多行内容），Radix Button 是 inline-flex 居中，不适用
          onClick={() => setPreview(!preview)}
          className={`flex cursor-pointer items-center gap-2 rounded-lg border-2 px-3 py-2 text-[0.875rem] font-bold transition-all select-none ${
            preview
              ? 'border-[var(--wm-accent2)] bg-[rgba(100,160,255,.12)] text-[var(--wm-accent2)]'
              : 'border-[var(--wm-border)] bg-[var(--wm-surface2)] text-[var(--wm-text-dim)]'
          }`}
        >
          <div
            className={`relative h-3.5 w-7 rounded-[7px] transition-colors ${preview ? 'bg-[rgba(100,160,255,.45)]' : 'bg-[var(--wm-border)]'}`}
          >
            <div
              className={`absolute top-0.5 left-0.5 h-2.5 w-2.5 rounded-full transition-all ${preview ? 'translate-x-3.5 bg-[var(--wm-accent2)]' : 'bg-[var(--wm-text-dim)]'}`}
            />
          </div>
          {preview ? '开' : '关'}
        </button>
      </div>

      <div className="mb-3 flex flex-wrap items-center gap-2">
        <span className="text-[0.875rem] text-[var(--wm-text-dim)]">
          范围：<span className="font-extrabold text-[var(--wm-accent2)]">{scopeLabel}</span>
        </span>
      </div>

      <div className="flex flex-wrap gap-3">
        <Button onClick={handleStart} loading={Boolean(activeWordRoundsType && wordRounds?.loading)} disabled={Boolean(activeWordRoundsType && !wordRounds?.available[activeWordRoundsType])} variant="solid" color="red" size="3">
          🚀 开始练习
        </Button>
        {onPrint && !activeWordRoundsType && (
          <Button type="button" onClick={handlePrint} variant="outline" color="gray" size="3">
            🖨️ 打印
          </Button>
        )}
      </div>
    </div>
  )
}
