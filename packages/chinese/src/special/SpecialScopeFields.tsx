'use client'

import Image from 'next/image'
import Link from 'next/link'
import { useId, type ReactNode } from 'react'
import { ArrowIcon, Check, LearningIcon, StickerCard } from '@rosie/ui'
import { Badge, Button, SegmentedControl, Switch } from '@rosie/ui/themes'
import { ReviewIllustration } from '../final-review/ReviewIllustration'
import { sectionKeys, sections, type SectionKey } from '../final-review/sections'
import { getChineseBook } from '../utils/chinese-books'
import { specialLessonOptions, specialOrderLabels, specialUnitLabel, type SpecialScope } from './selection'
import { specialKindLabels, specialKindsForBook } from './types'

export const kindIllustrations = {
  pinyin: '/english-adventure/practice.webp',
  character: '/math-adventure/notes.webp',
  radical: '/english-adventure/words.webp',
  'stroke-order': '/chinese-adventure/rosie-writing.webp',
  word: '/english-adventure/notebook.webp',
  extension: '/english-adventure/reading.webp',
  accumulation: '/english-adventure/library.webp',
  poem: '/home-stickers/calligraphy.webp',
}

export type ReviewMode = 'formal' | 'training' | 'picture'
type ReviewSelection = {
  mode: ReviewMode
  sections: SectionKey[]
  onSelect: (mode: ReviewMode, sections: SectionKey[]) => void
  controls?: ReactNode
}

const illustrationClass = 'size-10 object-contain motion-safe:transition-transform motion-safe:duration-200 motion-safe:ease-spring motion-safe:group-hover:-rotate-6 sm:size-12'
const trainingOptions = sectionKeys.map(value => ({
  value, label: sections[value][0], illustration: <ReviewIllustration name={value} className={illustrationClass} />,
}))

export function StartPracticeButton({ disabled, loading, onClick, resume = false }: {
  disabled: boolean; loading: boolean; onClick: () => void; resume?: boolean
}) {
  return <Button size="4" color="orange" loading={loading} disabled={disabled} onClick={onClick}>
    {resume ? '继续练习' : '开始练习'} <ArrowIcon size={20} />
  </Button>
}

function PracticeSelection<T extends string | number>({ title, options, selected, onChange, disabled, grid, pair }: {
  title: string
  options: { value: T; label: string; illustration?: ReactNode }[]
  selected: T[]
  onChange: (selection: T[]) => void
  disabled: boolean
  grid?: 'units' | 'kinds'
  pair?: { value: T; left: ReactNode }
}) {
  const values = options.map(option => option.value)
  const allSelected = values.every(value => selected.includes(value))
  const action = allSelected ? '取消全选' : '全选'
  return <fieldset className="min-w-0" disabled={disabled} aria-label={title}>
    <legend className="mb-3 w-full">
      <span className="flex items-center justify-between gap-2">
        {grid ? <span className="flex flex-wrap items-center gap-2 text-lg font-extrabold">
          <LearningIcon name={grid === 'units' ? 'focus' : 'learn'} size={24} />
          {title}
          <Badge color="orange" radius="full">已选 {selected.length}/{values.length}</Badge>
        </span> : <span className="text-lg font-extrabold">{title} <span className="text-sm font-normal text-text-secondary">可多选</span></span>}
        <Button type="button" size={grid ? '2' : '3'} variant={grid ? 'soft' : 'outline'} color={grid ? 'orange' : undefined}
          className={grid ? 'min-h-11' : undefined} disabled={disabled} aria-label={`${title}，${action}`}
          onClick={() => onChange(allSelected ? [] : values)}>{action}</Button>
      </span>
    </legend>
    <div className={grid === 'units' ? 'grid grid-cols-4 gap-2 sm:gap-3'
      : grid === 'kinds' ? 'flex flex-wrap gap-3' : 'flex flex-wrap gap-2'}>
      {options.map(({ value, label, illustration }) => {
        const checked = selected.includes(value)
        const toggle = () => onChange(values.filter(item => item === value ? !checked : selected.includes(item)))
        if (!grid) return <Button type="button" key={value} size="3" aria-pressed={checked}
          variant={checked ? 'solid' : 'soft'} onClick={toggle}>{label}</Button>
        const option = <Button type="button" key={value} size="2" radius="large" aria-label={label} aria-pressed={checked}
          color={checked ? 'orange' : 'gray'} variant={checked ? 'soft' : 'surface'} disabled={disabled}
          className={illustration ? 'group relative h-auto min-w-0 grow basis-2/5 sm:basis-[30%]' : 'relative min-h-12 min-w-0'}
          onClick={toggle}>
          {checked && <Check aria-hidden size={16} strokeWidth={3} className="absolute top-1 right-1" />}
          {illustration ? <span className="flex min-w-0 flex-col items-center gap-1.5 py-3 text-center whitespace-normal sm:text-base">
            {illustration}
            {label}
          </span> : <>
            <span className="text-lg sm:hidden">{value}</span>
            <span className="hidden text-base sm:inline">{label}</span>
          </>}
        </Button>
        return pair?.value === value ? <div key={value} className="grid min-w-0 basis-full grid-cols-2 gap-3">
          {pair.left}
          {option}
        </div> : option
      })}
    </div>
  </fieldset>
}

export function LessonRangeFields<T extends Pick<SpecialScope, 'book' | 'units' | 'lessonKeys'>>({
  scope, disabled: scopeDisabled, onChange, isPage = true, picture = false,
}: {
  scope: T
  disabled: boolean
  onChange: (scope: T) => void
  isPage?: boolean
  picture?: boolean
}) {
  const { book, units, lessonKeys } = scope
  const meta = getChineseBook(book)!
  const lessonOptions = specialLessonOptions(book, units)
  return (
    <>
      <PracticeSelection title="选择单元" grid={isPage ? 'units' : undefined} disabled={scopeDisabled} selected={units}
        options={meta.units.map(unit => ({ value: unit.unit, label: unit.title.split(/[·・]/)[0] }))}
        onChange={next => {
          const available = new Set(specialLessonOptions(book, next).map(lesson => lesson.value))
          onChange({ ...scope, units: next, lessonKeys: lessonKeys?.filter(key => available.has(key)) })
        }} />
      <div className="space-y-3">
        <label className="flex min-h-11 items-center justify-between gap-3">
          <span className="text-base font-extrabold">指定课次</span>
          <Switch size="2" color="orange" checked={lessonKeys !== undefined} disabled={scopeDisabled || !units.length}
            onCheckedChange={enabled => onChange({ ...scope, lessonKeys: enabled ? [] : undefined })} />
        </label>
        {lessonKeys && units.map(unit => {
          const options = lessonOptions.filter(lesson => lesson.unit === unit)
          const selected = lessonKeys.filter(key => options.some(option => option.value === key))
          return <PracticeSelection key={unit} title={specialUnitLabel(unit)} options={options}
            selected={selected} disabled={scopeDisabled} onChange={next => {
              const keys = new Set([...lessonKeys.filter(key => !selected.includes(key)), ...next])
              onChange({ ...scope, lessonKeys: lessonOptions.map(lesson => lesson.value).filter(key => keys.has(key)) })
            }} />
        })}
        {picture ? <p className="text-sm text-text-secondary" role="status">看图写话不限单元和课次，已保留原来的选择。</p>
        : lessonKeys?.length === 0 && units.length > 0 && (
          <p className="text-sm text-text-secondary">请至少选一课。</p>
        )}
      </div>
    </>
  )
}

export default function SpecialScopeFields({ scope, disabled, onChange, pageFooter, review: reviewOptions }: {
  scope: SpecialScope
  disabled: boolean
  onChange: (scope: SpecialScope) => void
  pageFooter?: ReactNode
  review?: ReviewSelection
}) {
  const { book, kinds, order } = scope
  const kindOptions = specialKindsForBook(book).map(value => ({
    value, label: specialKindLabels[value],
    illustration: <Image src={kindIllustrations[value]} alt="" width={48} height={48} unoptimized className={illustrationClass} />,
  }))
  const isPage = pageFooter !== undefined
  const review = isPage && book === 'g2a' ? reviewOptions : undefined
  const picture = review?.mode === 'picture'
  const scopeDisabled = disabled || picture
  const skipPracticed = scope.skipPracticed !== false
  const skipDescription = useId()

  const selection = (
    <>
      <LessonRangeFields scope={scope} disabled={scopeDisabled} onChange={onChange} isPage={isPage} picture={picture} />
      <div className={isPage ? 'space-y-3 border-t border-kid-line pt-4' : 'space-y-2'}>
        {review && <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-xl font-black">练习内容</h2>
            <p className="mt-1 text-sm text-text-secondary">每次选一组，手写和自测组内可多选。</p>
          </div>
          <Button asChild size="2" variant="soft" color="orange" className="min-h-11">
            <Link href="/chinese/g2a/special?view=summary" prefetch={false}>全册总结</Link>
          </Button>
        </div>}
        <PracticeSelection title={review ? '手写练习' : '练习内容'} grid={isPage ? 'kinds' : undefined} disabled={disabled}
          selected={!review || review.mode === 'formal' ? kinds : []} options={kindOptions}
          onChange={next => {
            onChange({ ...scope, kinds: next })
            review?.onSelect('formal', [])
          }} />
        {book === 'g2a' && <p className="text-sm text-text-secondary">
          会写词包括教材和老师要求的词语。拓展词可以单独选练。
        </p>}
        {review && <div className="border-t border-kid-line pt-4">
          <PracticeSelection title="分项自测" grid="kinds" disabled={disabled} options={trainingOptions}
            selected={review.mode === 'training' ? review.sections : []}
            onChange={next => review.onSelect('training', next)}
            pair={{ value: 'expression', left: (
              <Button type="button" radius="large" size="2" aria-label="看图写话" aria-pressed={picture}
                title="14 道四幅图写话，支持拍照和 AI 批改。"
                color={picture ? 'orange' : 'gray'} variant={picture ? 'soft' : 'surface'} disabled={disabled}
                className="group relative h-auto min-w-0" onClick={() => review.onSelect('picture', [])}>
                <span className="flex min-w-0 flex-col items-center gap-1.5 py-3 text-center whitespace-normal sm:text-base">
                  <ReviewIllustration name="picture" className={illustrationClass} />
                  看图写话
                </span>
                {picture && <Check aria-hidden size={16} strokeWidth={3} className="absolute top-1 right-1" />}
              </Button>
            ) }} />
        </div>}
      </div>
    </>
  )
  const settings = (
    <>
      <fieldset disabled={disabled} className="min-w-0 space-y-2">
        <legend className="mb-2 text-lg font-extrabold">
          {isPage && <span className="mr-2 inline-block align-middle"><LearningIcon name="wordCards" size={24} /></span>}
          练习顺序
        </legend>
        <SegmentedControl.Root size="3" value={order} disabled={disabled} aria-label="练习顺序"
          className={isPage ? 'w-full' : undefined}
          onValueChange={value => {
            if (value === 'lesson' || value === 'kind') onChange({ ...scope, order: value })
          }}>
          <SegmentedControl.Item value="lesson">{specialOrderLabels.lesson}</SegmentedControl.Item>
          <SegmentedControl.Item value="kind">{specialOrderLabels.kind}</SegmentedControl.Item>
        </SegmentedControl.Root>
        <p className="text-sm text-text-secondary" aria-live="polite">
          {order === 'lesson' ? '练完一课选中的题型，再进入下一课。' : '练完所有选中课次的同一题型，再换下一种题型。'}
        </p>
      </fieldset>
      <label className="flex min-h-11 items-center justify-between gap-3 border-t border-kid-line pt-3">
        <span className="space-y-1">
          <span className="block text-base font-extrabold">跳过已练</span>
          <span className="block text-sm text-text-secondary" id={skipDescription}>
            {skipPracticed ? scope.book === 'g2a' ? '跳过已提交的题和自测中练过的相同题目。' :
              '只练本轮还没提交的题，打开过但没写完的题也会保留。' : '从头练习所选题目，本次单独计数，保留原有进度。'}
          </span>
        </span>
        <Switch size="2" color="orange" checked={skipPracticed} disabled={disabled}
          aria-label="跳过已练" aria-describedby={skipDescription}
          onCheckedChange={enabled => onChange({ ...scope, skipPracticed: enabled })} />
      </label>
    </>
  )

  if (!isPage) return <>{selection}{settings}</>
  return (
    <div className="grid items-start gap-5 min-[900px]:grid-cols-[minmax(0,1fr)_20rem]">
      <StickerCard className="min-w-0 space-y-4">{selection}</StickerCard>
      <StickerCard className={review ? 'min-w-0 space-y-4 min-[900px]:sticky min-[900px]:top-[calc(5rem+var(--app-top-inset,0px))]' : 'min-w-0 space-y-4'}>
        {review && review.mode !== 'formal' ? review.controls : settings}
        {pageFooter}
      </StickerCard>
    </div>
  )
}
