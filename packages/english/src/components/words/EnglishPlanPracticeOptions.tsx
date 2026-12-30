import SpellingModePicker from './SpellingModePicker'
import type { EnglishPlanPractice } from '@rosie/core'
import { Button, Flex, Text } from '@rosie/ui/themes'
import { PLAN_TYPE_LABELS, PLAN_TYPES } from '../../utils/planQuestionMaterials'
import { levelFormatLabel } from '../../utils/planQuestionPairs'
import { EnglishPlanLevelRule } from './EnglishPlanProgressHelp'

export type TypeCoverage = { total: number; D: number; E: number; F: number }

export const DEFAULT_ENGLISH_PLAN_PRACTICE: EnglishPlanPractice = {
  mode: 'adaptive',
  consolidateTypes: ['C'],
  previewTypes: ['A'],
}

function Choice({ selected, disabled, onClick, children, size = '2' }: {
  selected: boolean
  disabled?: boolean
  onClick: () => void
  children: string
  size?: '1' | '2'
}) {
  return (
    <Button type="button" size={size} color={selected ? 'amber' : 'gray'}
      variant={selected ? 'solid' : 'outline'} style={selected ? { color: 'var(--amber-contrast)' } : undefined}
      disabled={disabled} aria-pressed={selected} onClick={onClick}>
      {selected && <span aria-hidden="true">✓</span>}{children}
    </Button>
  )
}

export default function EnglishPlanPracticeOptions({
  value, allowLegacy, hasRequired, hasPreview, needsMode, modeConfirmed, coverage, onChange, onConfirmMode,
}: {
  value: EnglishPlanPractice | undefined
  allowLegacy: boolean
  hasRequired: boolean
  hasPreview: boolean
  needsMode: boolean
  modeConfirmed: boolean
  coverage?: Record<'consolidateTypes' | 'previewTypes', TypeCoverage>
  onChange: (value: EnglishPlanPractice | undefined) => void
  onConfirmMode: (mode: 'all' | 'random') => void
}) {
  const manual = Boolean(value && value.mode !== 'adaptive')
  const settings = value ?? DEFAULT_ENGLISH_PLAN_PRACTICE
  const categories = [
    { key: 'consolidateTypes' as const, label: '必做词题型', visible: hasRequired },
    { key: 'previewTypes' as const, label: '预习词题型', visible: hasPreview },
  ]

  return <Flex direction="column" gap="3" mb="4">
    <Text size="2" weight="bold">出题方式</Text>
    <Flex gap="2" wrap="wrap" role="group" aria-label="出题方式">
      {allowLegacy && <Choice selected={!value} onClick={() => onChange(undefined)}>沿用原练法</Choice>}
      <Choice selected={value?.mode === 'adaptive'}
        onClick={() => onChange({ ...settings, mode: 'adaptive' })}>按掌握度进阶</Choice>
      <Choice selected={manual}
        onClick={() => onChange({ ...settings, mode: manual ? settings.mode : 'all' })}>手动题型</Choice>
    </Flex>
    {value?.mode === 'adaptive' && <Flex direction="column" gap="2">
      <Text size="2" weight="bold">必做词 · 进阶达标前每轮两题</Text>
      <Text as="div" size="2">
        {([0, 1, 2, 3, 4, 5] as const).map(level => (
          <div key={level}>
            {level === 0 ? '入门' : `Lv${level}`} · {levelFormatLabel(level)}{level === 5 && '（进阶达标）'}
          </div>
        ))}
      </Text>
      <Text size="2" weight="bold">预习词 · 每轮一题</Text>
      <Text size="2">认读选择 → 组合拼写 → 混合拼写 → 字母挖空 → 语境填空 → 独立默写</Text>
      <Text size="1" color="gray">课文和例句都不适用时改练字母挖空，无法挖空时改练混合拼写。</Text>
      <EnglishPlanLevelRule />
      <Text size="2" color="gray">独立默写从一格开始，拼好后点「提交答案」。</Text>
    </Flex>}
    {value && manual && [...value.consolidateTypes, ...value.previewTypes]
      .some(type => type === 'C' || type === 'D') && (
      <SpellingModePicker value={value.spellingMode} onChange={spellingMode => onChange({ ...value, spellingMode })} />
    )}
    {manual && <>
      <Text size="2" color="gray">
        分别勾选必做和预习的题型。只选「看释义默写单词」时，每词出一道题，按顺序点选字母拼出整词。
      </Text>
      {categories.filter(category => category.visible).map(({ key, label }) => (
        <Flex key={key} direction="column" gap="2">
          <Text size="2">{label}</Text>
          <Flex gap="2" wrap="wrap" role="group" aria-label={label}>
            {PLAN_TYPES.map(type => {
              const selected = settings[key].includes(type)
              const unavailable = !coverage?.[key].total ||
                ((type === 'D' || type === 'E' || type === 'F') && !coverage[key][type])
              return <Choice key={type} size="1" selected={selected}
                disabled={unavailable}
                onClick={() => onChange({ ...settings,
                  [key]: selected ? settings[key].filter(item => item !== type) : [...settings[key], type],
                })}>{`${type} · ${PLAN_TYPE_LABELS[type]}`}</Choice>
            })}
          </Flex>
          {!coverage?.[key].total && <Text size="1" color="gray">当前课程没有匹配到这组单词。</Text>}
          {(['D', 'E', 'F'] as const).map(type => {
            const count = coverage?.[key][type] ?? 0
            const total = coverage?.[key].total ?? 0
            const reason = type === 'E' ? '需要能匹配该词的课文原句。'
              : type === 'D' ? '当前单词没有可挖空的字母或拼读组合。' : '需要含目标词或其词形的词条例句。'
            const message = count === 0 ? reason : count < total ? `适用于 ${count}/${total} 个词。` : ''
            return message && <Flex key={type} gap="2" align="center">
              <Text size="1" color="gray">{type} · {message}</Text>
              {count === 0 && settings[key].includes(type) && <Button type="button" size="1" variant="outline"
                color="gray" aria-label={`移除${label}中的${PLAN_TYPE_LABELS[type]}`}
                onClick={() => onChange({ ...settings, [key]: settings[key].filter(item => item !== type) })}>
                移除 {type}
              </Button>}
            </Flex>
          })}
        </Flex>
      ))}
      {needsMode && <Flex gap="2" wrap="wrap" align="center" role="group" aria-label="多题型出题模式">
        <Text size="2">同一个词有多个题型</Text>
        <Choice size="1" selected={modeConfirmed && settings.mode === 'all'}
          onClick={() => onConfirmMode('all')}>全覆盖</Choice>
        <Choice size="1" selected={modeConfirmed && settings.mode === 'random'}
          onClick={() => onConfirmMode('random')}>随机出一种</Choice>
      </Flex>}
      {needsMode && <Text size="2" color="gray">
        全覆盖按词出题，D、F 只给有对应题目的词出题。E 需要每个词都有匹配的课文原句。随机模式优先抽练得少的题型。拼写难度不会增加题数。
      </Text>}
    </>}
  </Flex>
}
