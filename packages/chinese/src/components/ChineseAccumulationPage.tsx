'use client'

import { useMemo, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import Image from 'next/image'
import Link from 'next/link'
import { getBookPoems, getBookAccumulation } from '../utils/chinese-book-content'
import { getChineseBook } from '../utils/chinese-books'
import {
  ACCUMULATION_KIND_LABEL,
  accumulationItemId,
  accumulationLessonKey,
  availableAccumulationItems,
  buildAccumulationQuizItems,
} from '../utils/chinese-accumulation-helpers'
import AccumulationQuizRunner from './accumulation/AccumulationQuizRunner'
import PoemList, { StudyHelpHint, StudyText, type StudyHelpProps } from './poems/PoemList'
import PoemRecite from './poems/PoemRecite'
import { getGardenLessonGroups } from '../utils/chinese-garden-helpers'
import { chineseRoute } from '../utils/chinese-routes'
import { useChineseContext } from '../context/ChineseContext'
import { ChineseHomeSectionTitle, ChinesePageShell } from './ChinesePageLayout'
import { Badge, Button } from '@rosie/ui/themes'
import { PracticeCompanion, ArrowIcon, PracticeScore, StickerCard } from '@rosie/ui'

const kindStickers = {
  idiom_4: '/english-adventure/library.webp',
  xiehouyu: '/home-stickers/lightning.webp',
  proverb: '/english-adventure/reading.webp',
  quote: '/math-adventure/notes.webp',
  poem: '/home-stickers/calligraphy.webp',
}

export default function ChineseAccumulationPage({ onExplain }: StudyHelpProps) {
  const searchParams = useSearchParams()
  const { bookSlug } = useChineseContext()
  const unitParam = searchParams.get('unit')
  const unitFilter = unitParam ? Number(unitParam) : undefined
  const target = searchParams.get('target') ?? searchParams.get('lesson')
  return <AccumulationPractice key={`${bookSlug}-${unitParam}-${target}`} unitFilter={unitFilter} target={target} onExplain={onExplain} />
}

function AccumulationPractice({ unitFilter, target, onExplain }: StudyHelpProps & { unitFilter?: number; target: string | null }) {
  const { addWrong, markWrongResolved, lessonGroups, bookSlug, reviewHolds, isCharDataLoading, charDataError } = useChineseContext()
  const accumulation = useMemo(() => getBookAccumulation(bookSlug), [bookSlug])
  const visibleBlocks = useMemo(
    () => accumulation.map(block => {
      const available = new Set(availableAccumulationItems(block, reviewHolds))
      const items = block.items.flatMap((item, index) => available.has(item)
        ? [{ ...item, id: accumulationItemId(block, index) }]
        : [])
      return { ...block, items }
    }).filter(block => block.items.length > 0),
    [accumulation, reviewHolds],
  )
  const gardenPoems = useMemo(
    () => getBookPoems(bookSlug, reviewHolds).filter((p) => p.source === 'garden'),
    [bookSlug, reviewHolds],
  )
  const gardenGroups = useMemo(() => getGardenLessonGroups(lessonGroups), [lessonGroups])

  const [activeUnit, setActiveUnit] = useState<number | 'all'>(unitFilter ?? 'all')
  const [activeLesson, setActiveLesson] = useState(target)
  const [quizzing, setQuizzing] = useState(unitFilter !== undefined)
  const [itemIndex, setItemIndex] = useState(0)
  const [answers, setAnswers] = useState<Record<string, boolean | null>>({})
  const [finished, setFinished] = useState(false)
  const poem = gardenPoems.find((entry) => entry.unit === activeUnit && entry.id === activeLesson)

  const items = useMemo(
    () => buildAccumulationQuizItems(accumulation, activeUnit === 'all' ? undefined : activeUnit, reviewHolds)
      .filter((item) => !activeLesson || activeLesson === accumulationLessonKey(item)),
    [activeUnit, activeLesson, accumulation, reviewHolds],
  )

  const returnToList = () => {
    setAnswers({})
    setFinished(false)
    setItemIndex(0)
    setQuizzing(false)
  }

  if (isCharDataLoading || charDataError) {
    return <p className="p-4 text-center">{charDataError ? '暂时无法读取审核状态，请稍后重试。' : '正在读取积累内容…'}</p>
  }

  if (finished) {
    const results = Object.values(answers)
    const graded = results.filter(result => result !== null)
    return <ChinesePageShell>
      <StickerCard tone="mint" className="mx-auto max-w-lg space-y-4 text-center">
        <h2 className="text-xl font-black">日积月累 · 完成 {results.length} 条</h2>
        <PracticeScore unit="条" correct={graded.filter(Boolean).length} graded={graded.length} />
        {results.length > graded.length && <p>另有 {results.length - graded.length} 条待批或仅练写，暂不计分。</p>}
        <Button color="teal" size="3" onClick={returnToList}>返回列表</Button>
      </StickerCard>
    </ChinesePageShell>
  }

  if (quizzing) {
    return (
      <ChinesePageShell className="max-md:py-3">
        <Button
          type="button"
          onClick={returnToList}
          variant="soft"
          color="teal"
          size="3"
          className="mb-4 min-h-11"
        >
          <ArrowIcon className="rotate-180" size={16} /> 返回列表
        </Button>
        {!poem && <PracticeCompanion subject="chinese" track="special" compact />}
        {poem ? <PoemRecite book={bookSlug} poem={poem} onComplete={returnToList} /> : (
          <AccumulationQuizRunner
            book={bookSlug}
            items={items}
            index={itemIndex}
            onIndexChange={setItemIndex}
            onAnswer={({ id }, correct) => {
              setAnswers(previous => ({ ...previous, [id]: correct }))
              if (correct === null) return
              const key = bookSlug + '::' + id
              if (correct) {
                void markWrongResolved(key, 'accumulation')
                void markWrongResolved(id, 'accumulation')
              } else void addWrong(key, 'accumulation', 'accumulation')
            }}
            onComplete={() => setFinished(true)}
          />
        )}
      </ChinesePageShell>
    )
  }

  return (
    <ChinesePageShell width="wide" className="space-y-6 sm:space-y-8">
      <h1 className="sr-only">{getChineseBook(bookSlug)?.label}日积月累</h1>
      {!visibleBlocks.length && !gardenGroups.length && !gardenPoems.length && (
        <StickerCard role="status">本册暂时没有可练习的内容。</StickerCard>
      )}

      {visibleBlocks.length > 0 && (
        <section aria-labelledby="accumulation-phrases">
          <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1">
            <ChineseHomeSectionTitle id="accumulation-phrases">
              词句积累 <Badge color="teal" radius="full">{visibleBlocks.length} 组</Badge>
            </ChineseHomeSectionTitle>
            <Button type="button" color="orange" size="3" className="min-h-11" onClick={() => {
              setActiveUnit('all')
              setActiveLesson(null)
              setQuizzing(true)
            }}>
              全部默写 · {visibleBlocks.reduce((sum, block) => sum + block.items.length, 0)} 条
            </Button>
            {onExplain && <div className="w-full"><StudyHelpHint subject="词句" /></div>}
          </div>
          <div className="grid gap-4 min-[560px]:grid-cols-2 lg:grid-cols-3 lg:gap-5">
            {visibleBlocks.map(block => (
              <StickerCard as="article" key={`${accumulationLessonKey(block)}-${block.kind}`}
                className="flex min-w-0 flex-col gap-3">
                <header className="flex items-center justify-between gap-2">
                  <h3 className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm font-bold text-text-secondary">
                    <Badge color="teal" radius="full" size="2">第 {block.unit} 单元</Badge>
                    <span>{block.lessonTitle ? `《${block.lessonTitle}》课后` : '语文园地'}</span>
                  </h3>
                  <Image src={block.lessonTitle ? '/home-stickers/life-tree.webp' : kindStickers[block.kind]}
                    alt="" width={48} height={48} unoptimized className="size-11 shrink-0 object-contain sm:size-12" />
                </header>
                <ul className={block.kind === 'idiom_4' ? 'grid grid-cols-2 gap-2' : 'divide-y divide-kid-line'}>
                  {block.items.map(item => (
                    <li key={item.id} className="min-w-0">
                      <StudyText onExplain={onExplain} target={{
                        bookSlug,
                        kind: 'accumulation',
                        id: item.id,
                        title: item.text.length > 16 ? item.text.slice(0, 16) + '…' : item.text,
                      }}>
                        <span className={`block w-full min-w-0 text-base leading-relaxed font-medium whitespace-normal text-text-primary lg:text-lg ${block.kind === 'idiom_4' ? 'text-center' : 'text-left'}`}>
                          {item.text}{item.answer && <span className="text-teal-800">——{item.answer}</span>}
                        </span>
                      </StudyText>
                    </li>
                  ))}
                </ul>
                <footer className="mt-auto flex items-center justify-between gap-2 border-t border-dashed border-kid-line pt-3">
                  <span className="text-sm font-bold text-text-secondary">
                    {ACCUMULATION_KIND_LABEL[block.kind]} · {block.items.length} 条
                  </span>
                  <Button type="button" color="orange" size="3" variant="soft" className="min-h-11"
                    aria-label={`默写第 ${block.unit} 单元${block.lessonTitle ?? '语文园地'}${ACCUMULATION_KIND_LABEL[block.kind]}`}
                    onClick={() => {
                      setActiveUnit(block.unit)
                      setActiveLesson(accumulationLessonKey(block))
                      setQuizzing(true)
                    }}>
                    默写 <ArrowIcon size={16} />
                  </Button>
                </footer>
              </StickerCard>
            ))}
          </div>
        </section>
      )}

      {gardenGroups.length > 0 && (
        <section aria-labelledby="accumulation-garden">
          <ChineseHomeSectionTitle id="accumulation-garden">
            识字加油站 <Badge color="sky" highContrast radius="full">{gardenGroups.length} 组</Badge>
          </ChineseHomeSectionTitle>
          <div className="grid gap-3 min-[560px]:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {gardenGroups.map(g => (
              <StickerCard asChild interactive key={g.lessonKey} size="sm" radius="md" elevation="sm">
                <Link href={`${chineseRoute(bookSlug, 'garden')}?lesson=${g.lessonKey}`}
                  className="flex items-center gap-2 no-underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-700">
                  <Badge color="sky" highContrast radius="full" className="shrink-0">第 {g.unit} 单元</Badge>
                  <span className="font-bold text-text-primary">{g.lessonTitle}</span>
                  <span className="ml-auto shrink-0 text-sm font-bold text-sky-800">{g.recognize.length} 字</span>
                  <ArrowIcon size={16} className="shrink-0 text-sky-800" />
                </Link>
              </StickerCard>
            ))}
          </div>
        </section>
      )}

      {gardenPoems.length > 0 && (
        <section aria-labelledby="accumulation-poems">
          <ChineseHomeSectionTitle id="accumulation-poems">
            园地古诗 <Badge color="violet" radius="full">{gardenPoems.length} 首</Badge>
          </ChineseHomeSectionTitle>
          {onExplain && !visibleBlocks.length && <StudyHelpHint subject="诗句" />}
          <PoemList poems={gardenPoems} bookSlug={bookSlug} basePath={chineseRoute(bookSlug, 'poems')} onExplain={onExplain} />
        </section>
      )}
    </ChinesePageShell>
  )
}
