'use client'

import type { EnglishPlanQuizType, QuizType, WordEntry } from '@rosie/core'
import type { PracticeLevel } from '../../word-rounds/level-practice'
import { PLAN_QUESTION_PROFILES } from '../../utils/englishQuestionTypes'
import { useId, useMemo, useState, type ReactNode } from 'react'
import { PLAN_TYPES, supportsPlanType } from '../../utils/planQuestionMaterials'
import { levelFormatLabel } from '../../utils/planQuestionPairs'
import { hasPracticePassage } from '../../word-rounds/practice-questions'
import { DEFAULT_SPELL_BUTTON_STYLE, type SpellButtonStyle } from './spellButtonStyle'
import { Button, RadioGroup, Switch } from '@rosie/ui/themes'

const levels = ['auto', 0, 1, 2, 3, 4, 5] as const

const UNAVAILABLE_REASONS = {
  D: '当前范围没有可挖空的单词。',
  E: '当前范围没有匹配的课文原句。',
  F: '当前范围没有含目标词或其词形的例句。',
} as const
const CONDITIONAL_TYPES = ['D', 'E', 'F'] as const

type SettingRowProps = {
  label: ReactNode
  /** 开关类设置：标签与控件始终同行。其余设置在窄屏上标签在上、控件在下。 */
  inline?: boolean
  children: ReactNode
}

function SettingRow({ label, inline = false, children }: SettingRowProps) {
  return (
    <div className={inline ? 'flex items-center gap-3' : 'flex flex-col gap-1.5 sm:flex-row sm:gap-3'}>
      <div className="w-20 shrink-0 text-sm font-bold text-[var(--wm-text-dim)] sm:leading-8">{label}</div>
      <div className={inline ? 'flex min-h-8 items-center gap-2' : 'min-w-0 flex-1'}>{children}</div>
    </div>
  )
}

interface PracticeSetupProps {
  scopeLabel: string
  onStart: (
    types: EnglishPlanQuizType[],
    preview: boolean,
    buttonStyle: SpellButtonStyle,
  ) => void
  onStartByLevel?: (preview: boolean, buttonStyle: SpellButtonStyle, level: PracticeLevel) => void
  levelError?: string
  onPrint?: (types: QuizType[]) => void
  words: WordEntry[]
  loading?: boolean
  initialButtonStyle?: SpellButtonStyle
}

export default function PracticeSetup({
  scopeLabel,
  onStart,
  onStartByLevel,
  levelError,
  onPrint,
  words,
  loading = false,
  initialButtonStyle = DEFAULT_SPELL_BUTTON_STYLE,
}: PracticeSetupProps) {
  const [selected, setSelected] = useState<EnglishPlanQuizType[]>(['A', 'C', 'E'])
  const [byLevel, setByLevel] = useState(false)
  const [level, setLevel] = useState<PracticeLevel>('auto')
  const startByLevel = byLevel ? onStartByLevel : undefined
  const [preview, setPreview] = useState(false)
  const [buttonStyle, setButtonStyle] = useState<SpellButtonStyle>(initialButtonStyle)
  const available = useMemo(() => PLAN_TYPES.filter(type =>
    words.some(word => supportsPlanType(word, type, hasPracticePassage)),
  ), [words])
  const types = available.filter(type => selected.includes(type))
  const printable = types.filter((type): type is QuizType => type !== 'D' && type !== 'F')
  const canPrint = printable.length > 0 && printable.length === types.length
  const unavailable = CONDITIONAL_TYPES.filter(type => !available.includes(type))
  const levelSwitchId = useId()
  const previewSwitchId = useId()

  const labels = {
    A: '释义→选单词',
    B: '单词→选释义',
    C: '释义→默写',
    D: PLAN_QUESTION_PROFILES.D.label,
    E: PLAN_QUESTION_PROFILES.E.label,
    F: PLAN_QUESTION_PROFILES.F.label,
  }

  return (
    <div className="mb-5 rounded-[var(--wm-radius)] border border-[var(--wm-border)] bg-[var(--wm-surface)] p-4 sm:p-6">
      <div className="mb-4 flex flex-wrap items-baseline gap-x-4 gap-y-1">
        <h2 className="font-fredoka text-[1.35rem] text-[var(--wm-accent2)]">🎯 练习设置</h2>
        <p className="text-sm text-[var(--wm-text-dim)]">
          范围：<span className="font-extrabold text-[var(--wm-accent2)]">{scopeLabel}</span>
        </p>
      </div>

      <div className="flex flex-col gap-4">
        {onStartByLevel && (
          <SettingRow inline label={<label htmlFor={levelSwitchId}>按等级出题</label>}>
            <Switch id={levelSwitchId} checked={byLevel} onCheckedChange={setByLevel} disabled={loading} color="red" size="3" />
            <span aria-hidden className="text-sm text-[var(--wm-text-dim)]">{byLevel ? '开' : '关'}</span>
          </SettingRow>
        )}

        <SettingRow label={startByLevel ? '等级' : '题型'}>
          {startByLevel ? (
            <RadioGroup.Root
              aria-label="练习等级" color="red" orientation="horizontal" disabled={loading}
              value={String(level)}
              onValueChange={value => setLevel(levels.find(item => String(item) === value) ?? 'auto')}
            >
              <div className="flex flex-wrap items-center gap-x-4">
                {levels.map(item => (
                  <RadioGroup.Item className="min-h-11 sm:min-h-8" key={item} value={String(item)}>
                    {item === 'auto' ? '自动（Auto）' : item === 0 ? '入门' : `Lv${item}`}
                  </RadioGroup.Item>
                ))}
              </div>
            </RadioGroup.Root>
          ) : (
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
          )}
          <p className="mt-2 text-sm text-[var(--wm-text-dim)]" role="status">
            {loading ? (startByLevel && words.length ? '正在读取单词等级…' : '正在加载词库…')
              : !words.length ? '请先选择单词范围。'
              : startByLevel ? level === 'auto'
                ? '按每个词的当前等级出题，按首答和提示情况升降级。'
                : <><strong>{levelFormatLabel(level)}</strong>。达标后从原等级升一级，未达标不降级。</>
              : !types.length ? '请至少选择一种可用题型。'
              : '可多选。每个单词按勾选的题型出题，自动跳过不适用的题型。'}
          </p>
          {startByLevel && !loading && levelError && <p className="mt-1 text-sm" role="alert">{levelError}</p>}
          {!startByLevel && !loading && words.length > 0 && unavailable.length > 0 && (
            <div className="mt-1 text-sm text-[var(--wm-text-dim)]">
              {unavailable.map(type => <p key={type}>{type} · {UNAVAILABLE_REASONS[type]}</p>)}
            </div>
          )}
        </SettingRow>

        <SettingRow label={<span title="默写和挖空题的字母砖样式">字母砖</span>}>
          <div className="flex flex-wrap gap-2" role="group" aria-label="字母砖样式">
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
        </SettingRow>

        <SettingRow inline label={<label htmlFor={previewSwitchId}>预览卡片</label>}>
          <Switch id={previewSwitchId} checked={preview} onCheckedChange={setPreview} color="red" size="3" />
          <span aria-hidden className="text-sm text-[var(--wm-text-dim)]">{preview ? '开' : '关'}</span>
        </SettingRow>
      </div>

      <div className="mt-5 flex flex-wrap gap-3">
        <Button
          onClick={() => startByLevel ? startByLevel(preview, buttonStyle, level) : onStart(types, preview, buttonStyle)}
          loading={loading}
          disabled={loading || (startByLevel ? !words.length : !types.length)}
          variant="solid" color="red" size="3"
        >
          🚀 开始练习
        </Button>
        {!startByLevel && onPrint && canPrint && !loading && (
          <Button type="button" onClick={() => onPrint(printable)} variant="outline" color="gray" size="3">
            🖨️ 打印
          </Button>
        )}
      </div>
    </div>
  )
}
