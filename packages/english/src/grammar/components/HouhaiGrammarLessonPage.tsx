'use client'

import Link from 'next/link'
import { BookOpen, PageShell, StickerCard } from '@rosie/ui'
import { Badge, Button, Tabs } from '@rosie/ui/themes'
import { ReadingExercises } from '../../components/reading/ReadingExercises'
import { ReadingGrammarImages, ReadingGrammarNotes } from '../../components/reading/ReadingGrammarSummary'
import { HOUHAI_GRAMMAR_PATH, type HouhaiGrammarLesson } from '../houhai-grammar'
import CambridgeGrammarLinks from './CambridgeGrammarLinks'

interface Props {
  lesson: HouhaiGrammarLesson
  previous?: HouhaiGrammarLesson
  next?: HouhaiGrammarLesson
  suffix: string
  topic?: string
}

export function HouhaiGrammarLessonPage({ lesson, previous, next, suffix, topic }: Props) {
  const { passage, code, sections } = lesson
  const catalog = HOUHAI_GRAMMAR_PATH + suffix
  const lessonSuffix = topic ? `${suffix}&topic=${encodeURIComponent(topic)}` : suffix
  return (
    <PageShell
      title={`厚海语法 · ${code}`}
      subtitle={topic ?? passage.title}
      backHref={catalog}
      backLabel="返回厚海语法目录"
      width="narrow"
      actions={
        <Button asChild color="jade" variant="soft">
          <Link href={`/english/words/reading/${passage.key}`}>
            <BookOpen size={16} aria-hidden /> 看课文
          </Link>
        </Button>
      }
    >
      <div className="space-y-5">
        {sections.map((section) => {
          const { summary, groups, grammarRefs } = section
          return (
            <StickerCard key={section.id} as="article">
              <div className="mb-3">
                {section.topic && <Badge radius="full" color="jade">{section.topic}</Badge>}
                <h2 className="mt-2 text-xl font-black text-emerald-950 sm:text-2xl">
                  {section.titleZh || section.title}
                </h2>
                {section.titleZh && (
                  <p lang="en" className="text-text-secondary mt-1 text-sm font-semibold">{section.title}</p>
                )}
              </div>
              <Tabs.Root defaultValue="notes">
                <Tabs.List aria-label={`${section.title} 学习内容`} color="jade" className="mb-4">
                  <Tabs.Trigger value="notes">讲解</Tabs.Trigger>
                  {groups.length > 0 && <Tabs.Trigger value="practice">练习</Tabs.Trigger>}
                  {!!summary.images?.length && <Tabs.Trigger value="images">原图</Tabs.Trigger>}
                  {grammarRefs.length > 0 && <Tabs.Trigger value="cambridge">剑桥拓展</Tabs.Trigger>}
                </Tabs.List>
                <Tabs.Content value="notes">
                  <ReadingGrammarNotes summary={summary} />
                </Tabs.Content>
                {groups.length > 0 && (
                  <Tabs.Content value="practice" forceMount className="data-[state=inactive]:hidden">
                    <ReadingExercises groups={groups} />
                  </Tabs.Content>
                )}
                {!!summary.images?.length && (
                  <Tabs.Content value="images">
                    <ReadingGrammarImages images={summary.images} />
                  </Tabs.Content>
                )}
                {grammarRefs.length > 0 && (
                  <Tabs.Content value="cambridge">
                    <CambridgeGrammarLinks refs={grammarRefs} />
                  </Tabs.Content>
                )}
              </Tabs.Root>
            </StickerCard>
          )
        })}
        <nav aria-label="连续复习" className="flex flex-wrap items-center justify-between gap-2">
          {previous && (
            <Button asChild variant="soft" color="jade" size="3">
              <Link
                href={`${HOUHAI_GRAMMAR_PATH}/${previous.passage.key}${lessonSuffix}`}
                title={previous.sections[0].titleZh ?? previous.sections[0].title}
              >
                上一课 <span className="hidden sm:inline">{previous.code}</span>
              </Link>
            </Button>
          )}
          <Button asChild variant="soft" color="gray" size="3">
            <Link href={catalog}>回目录</Link>
          </Button>
          {next && (
            <Button asChild color="jade" size="3">
              <Link
                href={`${HOUHAI_GRAMMAR_PATH}/${next.passage.key}${lessonSuffix}`}
                title={next.sections[0].titleZh ?? next.sections[0].title}
              >
                下一课 <span className="hidden sm:inline">{next.code}</span>
              </Link>
            </Button>
          )}
        </nav>
      </div>
    </PageShell>
  )
}
