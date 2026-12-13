import Image from 'next/image'
import { LearningIcon, PageShell, StickerCard } from '@rosie/ui'
import { Badge, Button, Checkbox, RadioGroup, TextArea, TextField } from '@rosie/ui/themes'
import { lessons, lessonTask, placements, reviewTraits, traitQuestions } from './tasks'
import CourseHistory from './course/CourseHistory'
import { draftChange } from './coach/analysis'
import { NextChoices } from './independence/WritingSupport'
import { isChallenge } from './independence/challenges'
import {
  approaches, supports, traits, workLabel, type Placement, type WritingContent, type WritingTask,
} from './types'

function Manuscript({ content }: { content: WritingContent }) {
  const { task, title, body, firstDraft, revisedDraft, support } = content
  const change = task.course && firstDraft && firstDraft !== body ? draftChange(firstDraft, body) : null
  return (
    <StickerCard as="article" elevation="lg" className="space-y-5 sm:px-8 sm:py-7">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 space-y-2">
          <div className="flex flex-wrap gap-2">
            <Badge color="violet" radius="full">
              {task.grade && 'G' + task.grade + ' · '}{task.assessment ?? workLabel(task.id, task.mode)}
            </Badge>
            {content.approach && (
              <Badge color="blue" radius="full">L{content.approach} · {approaches[content.approach]}</Badge>
            )}
            <Badge color="green" radius="full">
              {task.course
                ? (support.includes('model') ? '读过示例' : '未打开示例')
                : (support.length ? '用过提示' : '未打开提示')}
            </Badge>
          </div>
          <h2 className="text-2xl leading-tight font-black wrap-anywhere text-emerald-950 sm:text-3xl">
            {title.trim() || task.title}
          </h2>
          {content.author?.trim() && <p className="font-semibold text-emerald-800">By {content.author.trim()}</p>}
        </div>
        <Image
          src={task.mode === 'picture' ? '/home-stickers/story-house.webp' : '/math-adventure/notes.webp'}
          width={76} height={76} unoptimized alt="" className="size-14 shrink-0 sm:size-19"
        />
      </div>
      <p lang="en" className="text-lg leading-9 whitespace-pre-wrap wrap-anywhere sm:text-xl sm:leading-10">
        {body}
      </p>
      {change && (
        <details className="text-sm print:hidden">
          <summary className="cursor-pointer py-1 font-bold text-emerald-900">和初稿比一比</summary>
          <div className="space-y-2 py-2 leading-6">
            <p>初稿有 {change.before} 个英文词，这一稿有 {change.after} 个。</p>
            {!!change.added.length && <p className="wrap-anywhere">新用到的词　{change.added.join(' · ')}</p>}
            {!!change.removed.length && <p className="wrap-anywhere">这一稿没再用的词　{change.removed.join(' · ')}</p>}
            <h3 className="font-bold">我的初稿</h3>
            <p className="text-base leading-7 whitespace-pre-wrap wrap-anywhere" lang="en">{firstDraft}</p>
          </div>
        </details>
      )}
      {task.course && content.journal && (
        <CourseHistory project={task.course} journal={content.journal} dates={content.lessonDates ?? []} />
      )}
      {!task.course && (
        <details className="border-kid-line border-t-2 pt-2 print:hidden">
          <summary className="cursor-pointer py-2 font-bold text-emerald-900">回看题目与修改过程</summary>
          <div className="space-y-3 text-sm leading-6">
            {task.inspiration && <p className="whitespace-pre-wrap wrap-anywhere">
              素材 · {task.inspiration.source} {task.inspiration.text}
            </p>}
            {task.prompt && <p lang="en">{task.prompt}</p>}
            {support.length > 0 && <p>使用过的帮助 · {support.map(key => supports[key]).join('、')}</p>}
            {content.notes.some(note => note.trim()) && (
              <ol>
                {content.notes.map((note, i) => note.trim() ? (
                  <li key={i} className="wrap-anywhere">{i + 1}. {note}</li>
                ) : null)}
              </ol>
            )}
            {firstDraft && (
              <StickerCard tone="paper" variant="soft" radius="md">
                <h3 className="mb-1 font-bold">我的初稿</h3>
                <p lang="en" className="whitespace-pre-wrap wrap-anywhere">{firstDraft}</p>
              </StickerCard>
            )}
            {revisedDraft && revisedDraft !== firstDraft && (
              <StickerCard tone="peach" variant="soft" radius="md">
                <h3 className="mb-1 font-bold">内容修改后</h3>
                <p lang="en" className="whitespace-pre-wrap wrap-anywhere">{revisedDraft}</p>
              </StickerCard>
            )}
          </div>
        </details>
      )}
    </StickerCard>
  )
}

export function Publication({
  content, update,
}: { content: WritingContent; update: (patch: Partial<WritingContent>) => void }) {
  const { task, placement, reflection } = content
  const baseline = task.mode === 'baseline'
  if (isChallenge(task.id)) return (
    <section className="space-y-3">
      <Manuscript content={content} />
      <TextArea aria-label="挑战感想" size="3" rows={2} value={reflection} maxLength={1500}
        placeholder="给下次挑战的自己留句话（选填）" onChange={event => update({ reflection: event.target.value })} />
      <p className="text-sm">收录后会保留这次的定稿。再写同一题会单独保存。</p>
    </section>
  )
  return (
    <section className="space-y-4">
      <Manuscript content={content} />
      <StickerCard tone="mint" className="space-y-3">
        <h3 className="text-lg font-black">{baseline ? '这一次，我写到了哪一步？' : '我做到了哪些？'}</h3>
        {baseline ? (
          <RadioGroup.Root
            aria-label="试写自评" value={placement ?? ''} size="3" color="green"
            onValueChange={value => update({ placement: value as Placement })}
          >
            {Object.entries(placements).map(([key, choice]) => (
              <RadioGroup.Item key={key} value={key}>{choice.label}</RadioGroup.Item>
            ))}
          </RadioGroup.Root>
        ) : (
          <div className="grid gap-x-3 sm:grid-cols-2">
            {reviewTraits(task).map(trait => (
              <label key={trait} className="flex min-h-11 cursor-pointer items-start gap-2 py-2">
                <Checkbox
                  color="green" size="3" checked={content.traits.includes(trait)}
                  onCheckedChange={value => update({
                    traits: value ? [...content.traits, trait] : content.traits.filter(item => item !== trait),
                  })}
                />
                <span>{traitQuestions[trait]}</span>
              </label>
            ))}
          </div>
        )}
        <NextChoices content={content} update={update} />
        <TextArea
          aria-label="给自己的留言" size="3" rows={2} resize="vertical" value={reflection}
          onChange={event => update({ reflection: event.target.value })} maxLength={1500}
          placeholder="给自己留个言，写写最满意的一句，或者刚才改了哪里。可以不填。"
        />
        <TextField.Root
          size="3" aria-label="作者署名" placeholder="给作品签个笔名（选填）"
          maxLength={40} value={content.author ?? ''}
          onChange={event => update({ author: event.target.value })}
        />
      </StickerCard>
      <p className="text-text-secondary text-sm">收录后保留这份定稿，只有你的账号可以看到。想再修改，可以先回到前一步。</p>
    </section>
  )
}

export function FinishedWork({
  content, onLibrary, onWrite, onExit,
}: {
  content: WritingContent
  onLibrary: () => void
  onExit: () => void
  onWrite: (task: WritingTask) => void
}) {
  const { task, placement, reflection } = content
  const suggestion = placement ? placements[placement] : undefined
  const next = lessons.find(lesson => lesson.id === (task.mode === 'lesson' ? task.lessonId : suggestion?.next))
  return (
    <PageShell
      title="已收录" width="narrow" onBack={onExit}
      actions={<Button variant="soft" color="green" onClick={onLibrary}>作品集</Button>}
    >
      <div className="space-y-4">
        <Manuscript content={content} />
        {Boolean(reflection.trim() || content.traits.length || suggestion) && (
          <StickerCard tone="mint" className="space-y-2">
            <h3 className="flex items-center gap-2 font-black"><LearningIcon name="crown" />我的自评</h3>
            {suggestion && <p>{suggestion.label}。{suggestion.reason}</p>}
            {content.traits.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {content.traits.map(trait => <Badge key={trait} color="green" radius="full">{traits[trait]}</Badge>)}
              </div>
            )}
            {reflection.trim() && <p className="whitespace-pre-wrap wrap-anywhere">{reflection}</p>}
          </StickerCard>
        )}
        <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
          {task.course ? (
            <Button size="3" color="green" onClick={onExit}>结束阅读</Button>
          ) : (
            <Button size="3" variant="soft" color="green" onClick={() => onWrite(task)}>再写一篇</Button>
          )}
          {next && (
            <Button size="3" color="green" onClick={() => onWrite(lessonTask(next, task.mode === 'lesson'))}>
              {task.mode === 'lesson' ? '换个题目自己写' : '试试 G' + next.grade + ' 推荐课'}
            </Button>
          )}
        </div>
      </div>
    </PageShell>
  )
}
