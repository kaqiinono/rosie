'use client'

import type { ReactNode } from 'react'
import type { ChineseLessonRow } from '../../types/chineseCharData'
import type { CharQuizType } from '../../utils/chinese-chars-session-helpers'
import { ALL_CHAR_QUIZ_TYPES } from '../../utils/chinese-chars-session-helpers'
import type { UnitOption } from '../../utils/chinese-chars-session-helpers'
import { getLessonDisplayInfo } from '../../utils/chinese-lesson-display'
import { Badge, Button, SegmentedControl, Switch } from '@rosie/ui/themes'
import { ArrowIcon, Check, LearningIcon, StickerCard } from '@rosie/ui'

const QUIZ_TYPE_LABEL: Record<CharQuizType, string> = {
  recognize: '认字',
  stroke: '笔顺',
  phrase: '词语检测',
  blank: '填空题',
  passage: '阅读题',
  'pinyin-write': '看拼写字',
}

interface ChineseCharsFilterBarProps {
  units: UnitOption[]
  lessons: ChineseLessonRow[]
  selUnits: Set<number>
  selLessons: Set<string>
  selDisplayType: 'library' | 'cards' | 'all'
  quizTypes: Set<CharQuizType>
  contentCount: number
  hasTeacherWords: boolean
  teacherOnly: boolean
  onToggleTeacherOnly: () => void
  onToggleUnit: (unit: number) => void
  onToggleLesson: (lessonKey: string) => void
  onSelectDisplayType: (type: 'library' | 'cards' | 'all') => void
  onToggleQuizType: (type: CharQuizType) => void
  onStartPractice: () => void
  onPrintAll: () => void
  cardPreviewEnabled: boolean
  onToggleCardPreview: () => void
  canStart: boolean
  canPrint: boolean
}

function ChoiceButton({
  active,
  disabled,
  onClick,
  label,
  children,
}: {
  active: boolean
  disabled?: boolean
  onClick: () => void
  label?: string
  children: ReactNode
}) {
  return (
    <Button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={active}
      disabled={disabled}
      onClick={onClick}
      variant={active ? 'soft' : 'surface'}
      color={active ? 'orange' : 'gray'}
      size="2"
      radius="large"
      className="relative h-auto min-h-12 min-w-0"
    >
      {active && <Check aria-hidden size={14} strokeWidth={3} className="absolute top-1 right-1" />}
      <span className="py-2 text-balance leading-snug whitespace-normal sm:text-base">{children}</span>
    </Button>
  )
}

export default function ChineseCharsFilterBar({
  units,
  lessons,
  selUnits,
  selLessons,
  selDisplayType,
  quizTypes,
  contentCount,
  hasTeacherWords,
  teacherOnly,
  onToggleTeacherOnly,
  onToggleUnit,
  onToggleLesson,
  onSelectDisplayType,
  onToggleQuizType,
  onStartPractice,
  onPrintAll,
  cardPreviewEnabled,
  onToggleCardPreview,
  canStart,
  canPrint,
}: ChineseCharsFilterBarProps) {
  const lessonsByUnit = [...selUnits]
    .sort((a, b) => a - b)
    .map((unit) => ({
      unit,
      title: units.find((u) => u.unit === unit)?.title ?? `第${unit}单元`,
      lessons: lessons.filter((l) => l.unit === unit),
    }))

  const visibleLessons =
    selUnits.size > 0
      ? lessonsByUnit
      : units.map((u) => ({
          unit: u.unit,
          title: u.title,
          lessons: lessons.filter((l) => l.unit === u.unit),
        }))

  return (
    <div className="cn-filter-bar space-y-5">
      <div className="grid items-start gap-5 min-[940px]:grid-cols-[minmax(0,1fr)_minmax(22rem,36%)]">
        <StickerCard className="min-w-0 space-y-5">
          <fieldset className="min-w-0">
            <legend className="mb-3">
              <span className="flex flex-wrap items-center gap-2 text-lg font-extrabold">
                <LearningIcon name="focus" size={24} /> 选择单元
                <Badge color="orange" radius="full">
                  {selUnits.size ? `已选 ${selUnits.size}/${units.length}` : '全部单元'}
                </Badge>
              </span>
            </legend>
            <div className="grid grid-cols-4 gap-2 sm:gap-3">
              {units.map(({ unit, title }) => (
                <ChoiceButton key={unit} active={selUnits.has(unit)} label={title} onClick={() => onToggleUnit(unit)}>
                  <span className="text-lg sm:hidden">{unit}</span>
                  <span className="hidden sm:inline">{title.split(/[·・]/)[0]}</span>
                </ChoiceButton>
              ))}
            </div>
          </fieldset>

          <div className="border-t border-kid-line pt-4">
            <fieldset className="min-w-0">
              <legend className="mb-3">
                <span className="flex flex-wrap items-center gap-2 text-lg font-extrabold">
                  <LearningIcon name="bookmark" size={22} /> 选择课文
                  <Badge color="orange" radius="full">
                    {selLessons.size ? `已选 ${selLessons.size} 课` : '全部课文'}
                  </Badge>
                </span>
              </legend>
              <div className="max-h-80 space-y-4 overflow-y-auto p-1">
                {visibleLessons.map(({ unit, title, lessons: unitLessons }) => (
                  <div key={unit}>
                    {visibleLessons.length > 1 && <p className="mb-2 text-sm font-bold text-text-secondary">{title}</p>}
                    <div className="grid grid-cols-2 gap-2 sm:gap-3">
                      {unitLessons.map((lesson) => (
                        <ChoiceButton
                          key={lesson.lessonKey}
                          active={selLessons.has(lesson.lessonKey)}
                          onClick={() => onToggleLesson(lesson.lessonKey)}
                        >
                          {getLessonDisplayInfo(lesson, unitLessons).label}
                        </ChoiceButton>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </fieldset>
          </div>
        </StickerCard>

        <StickerCard className="min-w-0 space-y-4">
          <fieldset className="min-w-0">
            <legend className="mb-3">
              <span className="flex flex-wrap items-center gap-2 text-lg font-extrabold">
                <LearningIcon name="learn" size={24} /> 练习题型
                <Badge color="orange" radius="full">已选 {quizTypes.size} 种</Badge>
              </span>
            </legend>
            <div className="grid grid-cols-2 gap-2 min-[360px]:grid-cols-3">
              {ALL_CHAR_QUIZ_TYPES.map((type) => (
                <ChoiceButton
                  key={type}
                  active={quizTypes.has(type)}
                  disabled={type === 'blank' && quizTypes.has('passage')}
                  onClick={() => onToggleQuizType(type)}
                >
                  {QUIZ_TYPE_LABEL[type]}
                </ChoiceButton>
              ))}
            </div>
            {quizTypes.has('passage') && (
              <p className="mt-2 text-sm text-text-secondary">阅读题已包含填空题。</p>
            )}
          </fieldset>

          <div className="border-y border-kid-line py-2">
            {hasTeacherWords && (
              <>
                <label className="flex min-h-11 cursor-pointer items-center justify-between gap-3 font-bold">
                  老师词语
                  <Switch color="orange" size="2" checked={teacherOnly} onCheckedChange={onToggleTeacherOnly} />
                </label>
                {teacherOnly && (
                  <p className="mb-2 text-sm text-text-secondary">
                    看拼写字、词语卡和打印只用老师词表。建议题型只选「看拼写字」。
                  </p>
                )}
              </>
            )}
            <label className="flex min-h-11 cursor-pointer items-center justify-between gap-3 font-bold">
              卡片预览
              <Switch color="orange" size="2" checked={cardPreviewEnabled} onCheckedChange={onToggleCardPreview} />
            </label>
          </div>

          <p role="status" className="text-center text-sm font-bold text-orange-800">共 {contentCount} 项内容</p>
          <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-3">
            <Button type="button" disabled={!canStart} onClick={onStartPractice} color="orange" size="4">
              开始练习 <ArrowIcon size={18} />
            </Button>
            <Button type="button" disabled={!canPrint} onClick={onPrintAll} variant="soft" color="orange" size="3" className="min-h-12">
              <LearningIcon name="print" size={18} /> 打印
            </Button>
          </div>
        </StickerCard>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-lg font-extrabold text-text-primary">
          <LearningIcon name="wordCards" size={24} /> 学习内容
        </h2>
        <SegmentedControl.Root
          size="3"
          className="min-h-11 w-full sm:w-auto"
          aria-label="展示学习内容"
          value={selDisplayType}
          onValueChange={(value) => {
            if (value === 'cards' || value === 'library' || value === 'all') onSelectDisplayType(value)
          }}
        >
          <SegmentedControl.Item value="library">生字库</SegmentedControl.Item>
          <SegmentedControl.Item value="cards">生字卡</SegmentedControl.Item>
          <SegmentedControl.Item value="all">全部</SegmentedControl.Item>
        </SegmentedControl.Root>
      </div>
    </div>
  )
}
