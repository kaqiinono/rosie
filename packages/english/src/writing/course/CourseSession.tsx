'use client'

import { useEffect, useRef, useState } from 'react'
import { useTodayStr } from '@rosie/core'
import { AnswerChoiceGroup, BookOpen, Check, LearningIcon, StickerCard } from '@rosie/ui'
import { Badge, Button, Checkbox, TextArea, TextField } from '@rosie/ui/themes'
import { speakWord } from '../../utils/speak'
import { withSupport } from '../tasks'
import type { WritingContent } from '../types'
import type { ManuscriptPatch } from '../useManuscript'
import CoachPanel from '../coach/CoachPanel'
import { MaterialButton } from '../materials/MaterialShelf'
import { changeResponse } from '../coach/useCoach'
import { Publication } from '../WritingReview'
import { dayAt } from './catalog'
import CourseHistory, { EarlierWork, type EarlierWorkProps } from './CourseHistory'
import { completeDay, lessonState } from './journal'
import { dayKinds, type CourseJournal, type Warmup } from './types'

// Only published English lesson text is passed to speech synthesis.
function Listen({ text, label }: { text: string; label: string }) {
  const started = useRef(false)
  useEffect(() => () => {
    if (started.current) window.speechSynthesis?.cancel()
  }, [text])
  if (typeof window === 'undefined' || !window.speechSynthesis) return null
  return (
    <Button
      color="green" variant="soft"
      onClick={() => { started.current = true; speakWord(text, 0.8) }}
    >
      <LearningIcon name="listen" size={16} />{label}
    </Button>
  )
}

function LanguageWarmup({ exercise, choices, onAnswer }: {
  exercise: Warmup
  choices: number[]
  onAnswer: (index: number) => void
}) {
  const [retry, setRetry] = useState(false)
  const [source, question, options, answer, why] = exercise
  const selected = choices.at(-1)
  const submitted = selected !== undefined && !retry
  const correct = answer === selected
  return (
    <StickerCard tone="sky" as="section" className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-black text-sky-950">本周热身</h3>
        <span className="text-text-secondary text-xs">{source}</span>
      </div>
      <p className="font-bold">{question}</p>
      <AnswerChoiceGroup
        compact reserveFeedbackSpace={false}
        label={question} optionLang="en"
        options={options.map((label, i) => ({ id: String(i), label }))}
        value={submitted ? String(selected) : ''}
        readOnly={submitted}
        onValueChange={value => { setRetry(false); onAnswer(Number(value)) }}
        feedback={submitted ? {
          status: correct ? 'correct' : 'incorrect',
          correctOptionId: String(answer),
          message: why,
        } : undefined}
      />
      {submitted && !correct && (
        <Button variant="soft" color="blue" onClick={() => setRetry(true)}>再想一次</Button>
      )}
    </StickerCard>
  )
}

interface Props extends EarlierWorkProps {
  owner: string
  content: WritingContent
  journal: CourseJournal
  busy: boolean
  update: (patch: ManuscriptPatch) => void
  onComplete: (last: boolean, patch: Partial<WritingContent>) => Promise<boolean>
  onExit: () => void
}

export default function CourseSession({
  owner, content, project, journal, works, onRead, busy, update, onComplete, onExit,
}: Props) {
  const today = useTodayStr()
  // A retry from the editor header can also confirm this lesson.
  const [activePosition, setActivePosition] = useState(journal.entries.length)
  const [showModel, setShowModel] = useState(false)
  const [keep, setKeep] = useState(false)
  const state = lessonState(content, project, journal)
  const { position, number, dayIndex, offset, week, day, kind, choices, response, separate, last } = state
  const dates = content.lessonDates ?? []
  const preview = content.stage === 'publish' && last
  const previous = journal.entries.filter((_, i) => {
    const earlier = dayAt(project, i).day[3]
    return earlier !== 'note' && earlier !== 'reflect'
  }).at(-1)
  const unchanged = !separate && previous !== undefined && response.trim() === previous.trim()
  const canKeep = kind === 'edit' || kind === 'revise'
  const canFinish = state.ready && (!unchanged || (canKeep && keep) || preview)
  const [title, tip, prompt, , lookBack] = day
  const lastEntry = journal.entries.at(-1)
  const showNote = lastEntry && dayAt(project, position - 1).day[3] === 'note'
  const weekLabel = `G${project.grade} · 第 ${number} 周 · 第 ${dayIndex + 1} 天`

  async function finish() {
    if (!canFinish || busy) return
    if (last && !preview) {
      update({ stage: 'publish' })
    } else {
      await onComplete(last, completeDay(content, project, journal, today))
    }
    window.scrollTo(0, 0)
  }

  if (position > activePosition) {
    const done = dayAt(project, position - 1)
    return (
      <StickerCard tone="mint" elevation="lg" className="space-y-4">
        <LearningIcon name="crown" size={44} />
        <div>
          <p role="status" className="text-sm font-bold text-emerald-900">第 {done.number} 周 · 第 {done.dayIndex + 1} 天已保存</p>
          <h2 className="mt-1 text-2xl font-black">完成了《{done.day[0]}》</h2>
        </div>
        <p>下次接着学《{title}》。你的想法和正文都留在这本作文本里。</p>
        <div className="flex flex-wrap gap-3">
          <Button size="3" color="green" onClick={onExit}>今天就到这里</Button>
          <Button size="3" color="green" variant="soft" onClick={() => {
            setShowModel(false)
            setKeep(false)
            setActivePosition(position)
          }}>继续下一课</Button>
        </div>
        <CourseHistory project={project} journal={journal} dates={dates} />
      </StickerCard>
    )
  }

  if (preview) {
    return (
      <div className="space-y-4">
        <Publication content={content} update={update} />
        <div className="flex flex-wrap justify-end gap-3">
          <Button size="3" variant="soft" color="gray" disabled={busy}
            onClick={() => update({ stage: kind === 'edit' ? 'edit' : 'draft' })}>
            回去修改
          </Button>
          <Button size="3" color="green" loading={busy} disabled={busy || !canFinish} onClick={finish}>
            完成本课并收录
          </Button>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <StickerCard tone="mint" as="section" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Badge color="green" radius="full" size="2">{weekLabel}</Badge>
          <span className="text-text-secondary text-xs">Write Source · {week.pages}</span>
        </div>
        <div>
          <p className="text-sm font-bold text-emerald-800">{week.title} · {dayKinds[kind]}</p>
          <h2 className="mt-1 text-2xl font-black text-emerald-950">{title}</h2>
        </div>
        <ol className="grid grid-cols-5 gap-1.5" aria-label="本周进度">
          {week.days.map(([label], i) => (
            <li key={i} aria-current={i === dayIndex ? 'step' : undefined}>
              <span className="sr-only">{label}{i < dayIndex ? ' 已学' : ''}</span>
              <Badge color={i > dayIndex ? 'gray' : 'green'} variant={i === dayIndex ? 'solid' : 'soft'}
                radius="full" className="w-full justify-center">
                {i < dayIndex && <Check aria-hidden size={12} />}{i + 1}
              </Badge>
            </li>
          ))}
        </ol>
        <p className="text-base leading-7">{tip}</p>
        {!week.reading && (
          <Button
            variant="soft" color="green" aria-expanded={showModel}
            onClick={() => {
              setShowModel(!showModel)
              if (!showModel && !journal.examples.includes(position)) {
                update({
                  support: withSupport(content.support, 'model'),
                  journal: { ...journal, examples: [...journal.examples, position] },
                })
              }
            }}
          >
            <BookOpen size={16} aria-hidden />{showModel ? '收起示例' : '读一读本周示例'}
          </Button>
        )}
        {(week.reading || showModel) && (
          <StickerCard variant="soft" radius="md" className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              {week.reading && <h3 className="font-black">{week.reading}</h3>}
              <Listen text={week.model} label={week.reading ? '听材料' : '听示例'} />
            </div>
            <p lang="en" className="text-lg leading-8 whitespace-pre-wrap">{week.model}</p>
            <p className="text-sm leading-6 text-emerald-950">{week.notice}</p>
          </StickerCard>
        )}
      </StickerCard>
      {dayIndex === 0 && (
        <LanguageWarmup key={number} exercise={week.warmup} choices={choices}
          onAnswer={value => update({
            journal: { ...journal, choices: { ...journal.choices, [offset]: [...choices, value] } },
          })}
        />
      )}
      <StickerCard as="section" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-lg font-black">《{week.project}》</h3>
          <Badge color={separate ? 'violet' : 'orange'} radius="full">
            {separate ? '我的小纸条' : '作品正文'}
          </Badge>
        </div>
        {lookBack && (
          <EarlierWork key={position} project={project} works={works} onRead={onRead} lookBack={lookBack} />
        )}
        {showNote && (
          <div className="space-y-1 text-sm">
            <h4 className="font-bold text-emerald-900">上一课的小纸条</h4>
            <p className="leading-6 whitespace-pre-wrap wrap-anywhere">{lastEntry}</p>
          </div>
        )}
        <CourseHistory project={project} journal={journal} dates={dates} />
        {separate && content.body && !last && (
          <details>
            <summary className="cursor-pointer py-1 text-sm font-bold text-emerald-900">看现在的正文</summary>
            <p lang="en" className="leading-7 whitespace-pre-wrap wrap-anywhere">{content.body}</p>
          </details>
        )}
        <div className="flex flex-wrap items-center gap-2">
          <p lang="en" className="min-w-0 flex-1 basis-52 text-lg leading-7 font-bold">{prompt}</p>
          <Listen text={prompt} label="听题目" />
        </div>
        {(!separate || last) && (
          <TextField.Root
            size="3" maxLength={120} aria-label="作品标题" value={content.title}
            placeholder="起个标题（选填）" disabled={busy}
            onChange={event => update({ title: event.target.value })}
          />
        )}
        <TextArea
          key={position} aria-label={prompt} value={response} size="3" resize="vertical"
          rows={separate ? 4 : 9} maxLength={separate ? 1200 : 4000}
          lang="en" spellCheck={kind === 'edit'} autoCorrect={kind === 'edit' ? 'on' : 'off'}
          disabled={busy}
          placeholder={separate ? '把今天的想法记在这里…' : 'Start writing here…'}
          onChange={event => {
            setKeep(false)
            const value = event.target.value
            update(changeResponse(journal, position, separate, value))
          }}
        />
        <p className="text-text-secondary text-sm">
          {separate ? '小纸条会保留在这篇作品里，不会替换正文。' : '这是同一份正文。请在原文上接着写或修改。'}
        </p>
        {unchanged && canKeep && (
          <label className="flex cursor-pointer items-start gap-2 py-1">
            <Checkbox color="green" size="3" checked={keep} onCheckedChange={value => setKeep(value === true)} />
            <span>我按今天的要求读过了，决定保留原文。</span>
          </label>
        )}
        {unchanged && !canKeep && (
          <p className="text-sm text-amber-900">接着上次的正文写一点新内容，再完成今天的课。</p>
        )}
        {separate && last && (
          <details>
            <summary className="cursor-pointer py-2 font-bold text-emerald-900">最后读一遍，也可以修改正文</summary>
            <TextArea
              aria-label="作品正文" size="3" rows={8} resize="vertical" value={content.body}
              lang="en" spellCheck maxLength={4000} disabled={busy}
              onChange={event => update({ body: event.target.value })}
            />
          </details>
        )}
      </StickerCard>
      <MaterialButton key={'material-' + position} owner={owner} disabled={busy} onView={() => {
        update(latest => {
          const log = latest.journal
          if (!log || log.entries.length !== position || log.materialViews?.includes(position)) return
          return {
            support: withSupport(latest.support, 'material'),
            journal: { ...log, materialViews: [...(log.materialViews ?? []), position] },
          }
        })
      }} />
      <CoachPanel key={position} owner={owner} project={project} journal={journal}
        text={response} busy={busy} update={update} />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-text-secondary text-sm" role="status">
          {state.needsWarmup ? '先选一个热身答案。' : !response.trim() ? '写完今天的小任务就可以完成本课。' : '作品进度 · 第 ' + (position + 1) + ' / ' + state.total + ' 课'}
        </p>
        <Button size="3" color="green" disabled={busy || !canFinish} loading={busy} onClick={finish}>
          {last ? '预览我的作品' : '完成今天这课'}
        </Button>
      </div>
    </div>
  )
}
