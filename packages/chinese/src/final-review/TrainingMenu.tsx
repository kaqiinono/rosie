import Link from 'next/link'
import { AppDialog, StickerCard } from '@rosie/ui'
import { Badge, Button } from '@rosie/ui/themes'
import { specialPracticeHref } from '../special/selection'
import { specialKindLabels } from '../special/types'
import type { SpecialKind } from '../special/bank'
import { WritingOptionsButton } from '../writing-options'
import { allUnits } from './guide'
import { needsRetry, resultOf, sections, trainingGroups, type SectionKey } from './sections'
import type { ReviewItem } from './types'
import type { Results } from './useReviewProgress'
import { ReviewSources, UnitChecklist } from './ReviewDirectory'
import { WordAudit } from './WordAudit'
import type { buildWordReview } from './wordBank'

export type Settings = { units: number[] }
export const defaultSettings: Settings = { units: allUnits }
const formal: Partial<Record<SectionKey, SpecialKind[]>> = {
  writing: ['pinyin', 'character', 'radical', 'stroke-order'],
  words: ['word', 'extension'],
  recite: ['poem', 'accumulation'],
}

export function SettingsMenu({ settings, update, words, results }: {
  settings: Settings; update: (s: Settings) => void
  words: ReturnType<typeof buildWordReview>; results: Results
}) {
  const { units } = settings
  return <AppDialog title="练习设置" presentation="bottom-drawer" compactBottomDrawer
    trigger={<Button type="button" variant="soft" color="gray">范围与设置</Button>}>
    <div className="mx-auto max-w-xl space-y-4 pb-4">
      <h3 className="font-bold">复习范围</h3>
      <div className="flex flex-wrap gap-2">
        <Button color="teal" variant={units.length === 8 ? 'solid' : 'soft'}
          onClick={() => update({ units: allUnits })}>全册</Button>
        {allUnits.map(unit => {
          const selected = units.length < 8 && units.includes(unit)
          return <Button key={unit} color="teal" variant={selected ? 'solid' : 'soft'} aria-pressed={selected}
            onClick={() => update({ units: units.length === 8 ? [unit] : selected ?
              units.length === 1 ? allUnits : units.filter(n => n !== unit) : [...units, unit].sort() })}>
            {unit} 单元
          </Button>
        })}
      </div>
      <p className="text-sm leading-6 text-text-secondary">按所选范围连续练习，默认跳过已练题，进度自动保存。错题和不确定的题可单独重练。</p>
      <WritingOptionsButton />
      <h3 className="border-t border-kid-line pt-4 font-bold">家长查阅</h3>
      <div className="flex flex-wrap gap-2">
        <WordAudit rows={words.rows} coverage={words.coverage} results={results} />
        <UnitChecklist units={units} />
        <ReviewSources />
      </div>
    </div>
  </AppDialog>
}

type MenuProps = {
  section: SectionKey
  list: ReviewItem[]
  results: Results
  units: number[]
  practice: (items: ReviewItem[]) => void
  disabled: boolean
  searching: boolean
}

export function formalLink(units: number[], kind: SpecialKind) {
  return specialPracticeHref({ book: 'g2a', units, kinds: [kind], order: 'lesson' }, { start: true })
}

export function TrainingMenu({ section, list, results, units, practice, disabled, searching }: MenuProps) {
  const groups = trainingGroups(section, list)
  return <div className="space-y-4">
    {!searching && formal[section] && <StickerCard variant="soft" tone="mint" className="space-y-2">
      <h3 className="font-bold">手写与批改</h3>
      <div className="flex flex-wrap gap-2">
        {formal[section].map(kind => <Button key={kind} color="teal" variant="soft" asChild>
          <Link prefetch={false} href={formalLink(units, kind)}>{specialKindLabels[kind]}</Link>
        </Button>)}
      </div>
      <p className="text-sm text-text-secondary">选写字默认给出，不计分。想重练已提交的题，可返回专项关闭“跳过已练”。</p>
    </StickerCard>}
    {!!groups.length && <StickerCard size="sm" elevation="flat">
      <h3 className="px-2 py-1 font-bold">{sections[section][0]} · 选择题组</h3>
      <ul className="divide-y divide-kid-line">{groups.map(([name, group]) => {
        const weak = group.filter(item => needsRetry(item, results))
        const done = group.filter(item => resultOf(item.id, results)).length
        return <li key={name} className="flex items-center gap-3 px-2 py-3">
          <div className="min-w-0 flex-1">
            <h4 className="font-bold">{name}</h4>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-text-secondary">
              {done ? '已练 ' + done + ' / ' + group.length : group.length + ' 项'}
              {!!weak.length && <Badge color="orange">再练 {weak.length}</Badge>}
            </div>
          </div>
          <Button aria-label={'练习' + name} color="orange" variant="soft" disabled={disabled}
            onClick={() => practice(group)}>练习</Button>
        </li>
      })}</ul>
    </StickerCard>}
    {!searching && (section === 'sounds' || section === 'writing') && units.length === 8 &&
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm font-bold text-text-secondary">练习册原题</span>
        {(section === 'sounds' ? [1,2] : [3,4]).map(page => <Button asChild key={page} color="gray" variant="soft">
          <Link href={'/workbook/g2a-cn-special-' + page} prefetch={false}>{page < 3 ? '字音' : '字形'} {page % 2 ? '一' : '二'}</Link>
        </Button>)}
      </div>}
  </div>
}
