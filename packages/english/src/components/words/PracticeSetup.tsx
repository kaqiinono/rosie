'use client'

import type { EnglishPlanQuizType, QuizType, WordEntry } from '@rosie/core'
import { PLAN_QUESTION_PROFILES } from '../../utils/englishQuestionTypes'
import { useMemo, useState } from 'react'
import { PLAN_TYPES, supportsPlanType } from '../../utils/planQuestionMaterials'
import { hasPracticePassage } from '../../word-rounds/practice-questions'
import { DEFAULT_SPELL_BUTTON_STYLE, type SpellButtonStyle } from './spellButtonStyle'
import { Button } from '@rosie/ui/themes'

interface PracticeSetupProps {
  scopeLabel: string
  onStart: (
    types: EnglishPlanQuizType[],
    preview: boolean,
    buttonStyle: SpellButtonStyle,
  ) => void
  onPrint?: (types: QuizType[]) => void
  words: WordEntry[]
  loading?: boolean
  initialButtonStyle?: SpellButtonStyle
}

export default function PracticeSetup({
  scopeLabel,
  onStart,
  onPrint,
  words,
  loading = false,
  initialButtonStyle = DEFAULT_SPELL_BUTTON_STYLE,
}: PracticeSetupProps) {
  const [selected, setSelected] = useState<EnglishPlanQuizType[]>(['A', 'C', 'E'])
  const [preview, setPreview] = useState(false)
  const [buttonStyle, setButtonStyle] = useState<SpellButtonStyle>(initialButtonStyle)
  const available = useMemo(() => PLAN_TYPES.filter(type =>
    words.some(word => supportsPlanType(word, type, hasPracticePassage)),
  ), [words])
  const types = available.filter(type => selected.includes(type))
  const printable = types.filter((type): type is QuizType => type !== 'D' && type !== 'F')
  const canPrint = printable.length > 0 && printable.length === types.length

  const labels = {
    A: '释义→选单词',
    B: '单词→选释义',
    C: '释义→默写',
    D: PLAN_QUESTION_PROFILES.D.label,
    E: PLAN_QUESTION_PROFILES.E.label,
    F: PLAN_QUESTION_PROFILES.F.label,
  }

  return (
    <div className="mb-5 rounded-[var(--wm-radius)] border border-[var(--wm-border)] bg-[var(--wm-surface)] p-6">
      <h2 className="font-fredoka mb-3.5 text-[1.35rem] text-[var(--wm-accent2)]">🎯 练习设置</h2>

      <div className="mb-3 flex flex-wrap items-center gap-2">
        <span className="min-w-[60px] text-[0.875rem] font-bold text-[var(--wm-text-dim)]">
          题型（可多选）
        </span>
        <div className="flex flex-wrap gap-2" role="group" aria-label="练习题型">
          {PLAN_TYPES.map(type => {
            const checked = types.includes(type)
            return (
              <Button
                key={type}
                type="button"
                disabled={loading || !available.includes(type)}
                onClick={() => setSelected(prev => prev.includes(type)
                  ? prev.filter(item => item !== type) : [...prev, type])}
                aria-pressed={checked}
                variant={checked ? 'solid' : 'soft'}
                color={checked ? 'red' : 'gray'}
                size="2"
              >
                {type}. {labels[type]}
              </Button>
            )
          })}
        </div>
      </div>
      <p className="mb-3 text-sm text-[var(--wm-text-dim)]" role="status">
        {loading ? '正在加载词库…' : !words.length ? '请先选择单词范围。'
          : !types.length ? '请至少选择一种可用题型。'
          : '每个单词按勾选的题型出题，自动跳过不适用的题型。'}
      </p>
      {!loading && words.length > 0 && (
        <div className="mb-3 text-sm text-[var(--wm-text-dim)]">
          {!available.includes('D') && <p>D · 当前范围没有可挖空的单词。</p>}
          {!available.includes('E') && <p>E · 当前范围没有匹配的课文原句。</p>}
          {!available.includes('F') && <p>F · 当前范围没有含目标词或其词形的例句。</p>}
        </div>
      )}

      <div className="mb-3 flex flex-wrap items-center gap-2">
        <span
          className="min-w-[60px] text-[0.875rem] font-bold text-[var(--wm-text-dim)]"
          title="默写和挖空题的字母砖样式"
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

      <div className="mb-3 flex flex-wrap items-center gap-2">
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
        <Button onClick={() => onStart(types, preview, buttonStyle)} loading={loading} disabled={loading || !types.length} variant="solid" color="red" size="3">
          🚀 开始练习
        </Button>
        {onPrint && canPrint && !loading && (
          <Button type="button" onClick={() => onPrint(printable)} variant="outline" color="gray" size="3">
            🖨️ 打印
          </Button>
        )}
      </div>
    </div>
  )
}
