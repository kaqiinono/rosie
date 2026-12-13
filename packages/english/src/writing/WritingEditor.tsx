'use client'

import { useState } from 'react'
import { AppDialog, PageShell, StickerCard } from '@rosie/ui'
import { Button, TextArea, TextField } from '@rosie/ui/themes'
import { moveTo, withSupport } from './tasks'
import { isChallenge } from './independence/challenges'
import { MaterialButton } from './materials/MaterialShelf'
import { stages, type Stage, type WorkSummary, type WritingTask, type WritingWork } from './types'
import { useManuscript } from './useManuscript'
import { loadWork } from './works'
import { FinishedWork, Publication } from './WritingReview'
import { Checklist, Planner, TaskCard, WritingHints } from './WritingTools'
import CourseSession from './course/CourseSession'
import { WritingSupport } from './independence/WritingSupport'

interface Props {
  initial: WritingWork
  works: WorkSummary[]
  owner: string
  onExit: () => void
  onLibrary: () => void
  onWrite: (task: WritingTask) => void
}

const stepOrder = Object.keys(stages) as Stage[]
const saveLabel = {
  empty: '动笔后自动保存', pending: '等待保存', saving: '正在保存…',
  saved: '已保存', error: '保存未确认', conflict: '有更新版本',
}
const retryLabel = { lesson: '重试完成本课', publish: '重试收录', copy: '重试另存' }

export default function WritingEditor({ initial, works, owner, onExit, onLibrary, onWrite }: Props) {
  const { work, status, busy, retry, update, commit, discard } = useManuscript(owner, initial)
  const [leaving, setLeaving] = useState(false)
  const { content } = work
  const { task, title, body, stage, firstDraft } = content
  const challenge = isChallenge(task.id)
  const steps: Stage[] = challenge ? stepOrder.filter(step => step !== 'plan') : stepOrder
  const index = steps.indexOf(stage)
  const hasText = Boolean(body.trim())
  const guided = task.mode === 'lesson' || task.mode === 'houhai'
  const quick = !guided && task.mode !== 'transfer'
  const failed = status === 'error' || status === 'conflict'
  const saveAction = retry ? 'retry' : status === 'conflict' ? 'copy' : 'save'
  const saveText = retry ? retryLabel[retry] : status === 'conflict' ? '另存草稿' : failed ? '重试保存' : '保存草稿'
  const ready = hasText && (!challenge || /[A-Za-z]/.test(body)) && (task.mode !== 'baseline' || content.placement !== null)
  const words = body.match(/[A-Za-z]+(?:['’-][A-Za-z]+)*/g)?.length ?? 0
  const countSentences = task.mode === 'houhai' && /\bwrite five sentences\b/i.test(task.prompt)

  function go(next: Stage) {
    if (busy || (stepOrder.indexOf(next) > 1 && !hasText)) return
    const patch = moveTo(content, next)
    update(next === 'plan' && content.approach === 4 ? { ...patch, approach: 2, nextHelp: null } : patch)
    window.scrollTo(0, 0)
  }

  async function leave() {
    if (busy) return
    if (await commit('leave')) onExit()
    else setLeaving(true)
  }

  if (work.finished) {
    return <FinishedWork content={content} onExit={onExit} onLibrary={onLibrary} onWrite={onWrite} />
  }

  return (
    <PageShell
      width="narrow" title={task.course ? '每日写作' : '我的作文本'} onBack={leave}
      backLabel={retry || status === 'conflict' ? '返回' : '保存并返回'}
      subtitle={<span role="status">{saveLabel[status]}</span>}
      actions={
        <Button
          color="green" variant="soft" loading={busy}
          disabled={status === 'empty' || busy}
          onClick={async () => {
            const ok = await commit(saveAction)
            if (!ok || saveAction !== 'save') window.scrollTo(0, 0)
          }}
        >
          {saveText}
        </Button>
      }
    >
      {failed && (
        <StickerCard tone="warning" role="alert" className="mb-4 space-y-2">
          {status === 'conflict' ? (
            <p>别处已经保存了新版本。点「另存草稿」保留这里的文字。副本是自由写作，不会打卡。</p>
          ) : (
            <p>还没收到云端确认。文字还在这一页，请先别离开。网络恢复后点「{saveText}」。
              {retry && task.course && retry !== 'copy' && '确认完成后才会打卡。'}
            </p>
          )}
        </StickerCard>
      )}
      <fieldset disabled={busy || Boolean(retry) || status === 'conflict'} className="min-w-0 space-y-4">
        {task.course && content.journal ? (
          <CourseSession
            owner={owner} project={task.course} content={content} journal={content.journal}
            works={works} onRead={id => loadWork(owner, id)}
            update={update} busy={busy}
            onComplete={(last, patch) => commit(last ? 'publish' : 'lesson', patch)}
            onExit={onExit}
          />
        ) : (
          <>
            {stage !== 'publish' && <TaskCard task={task} />}
            {(stage === 'plan' || stage === 'draft') && <WritingSupport content={content} update={update} />}
            <div className={challenge ? 'grid grid-cols-4 gap-1.5' : 'grid grid-cols-5 gap-1.5'} role="group" aria-label="写作步骤">
              {steps.map(step => (
                <Button
                  key={step} size="2" variant={step === stage ? 'solid' : 'soft'}
                  color={step === stage ? 'green' : 'gray'} aria-current={step === stage ? 'step' : undefined}
                  disabled={busy || (stepOrder.indexOf(step) > 1 && !hasText)}
                  onClick={() => { if (step !== stage) go(step) }}
                >
                  {stages[step]}
                </Button>
              ))}
            </div>

            {stage === 'publish' ? (
              <Publication content={content} update={update} />
            ) : (
              <>
                {!challenge && (stage === 'plan' || stage === 'draft') && (
                  <WritingHints key={stage + (content.approach ?? '')} content={content} update={update} />
                )}
                {!challenge && !task.assessment && task.mode !== 'baseline' && content.approach !== 4 &&
                  (stage === 'plan' || stage === 'draft') && (
                    <MaterialButton owner={owner} disabled={busy} onView={() => {
                      if (!content.support.includes('material')) update({ support: withSupport(content.support, 'material') })
                    }} />
                  )}
                {stage === 'plan' ? (
                  <Planner content={content} update={update} />
                ) : (
                  <>
                    {!challenge && (stage === 'revise' || stage === 'edit') && <Checklist content={content} update={update} />}
                    <StickerCard as="section" className="space-y-3">
                      <TextField.Root
                        size="3" aria-label="作品标题" placeholder="给作品起个名字（选填）"
                        maxLength={120} value={title} disabled={busy}
                        onChange={event => update({ title: event.target.value })}
                      />
                      <TextArea
                        size="3" rows={10} resize="vertical" lang="en" aria-label="作文正文"
                        spellCheck={!challenge && stage === 'edit'} autoCorrect={!challenge && stage === 'edit' ? 'on' : 'off'}
                        placeholder="Start writing here…" value={body} maxLength={20000} disabled={busy}
                        onChange={event => update({ body: event.target.value })}
                      />
                      <div className="text-text-secondary flex flex-wrap items-center justify-between gap-2 text-sm">
                        <span>{challenge ? '自己读一遍，随时可以改。' : stage === 'edit' ? '拼写提示取决于设备设置' : '分段时按两次回车'}</span>
                        <span className="tabular-nums">
                          {countSentences && <span>约 {body.match(/[.!?]+/g)?.length ?? 0} / 5 句 · </span>}
                          {words} 个英文单词
                        </span>
                      </div>
                      {firstDraft && (
                        <details>
                          <summary className="cursor-pointer py-2 text-sm font-bold text-emerald-900">对照我的初稿</summary>
                          <p lang="en" className="leading-7 whitespace-pre-wrap wrap-anywhere">{firstDraft}</p>
                        </details>
                      )}
                    </StickerCard>
                  </>
                )}
              </>
            )}

            {stage === 'publish' && !ready && challenge && <p role="status">回到正文，先写一点英语。</p>}
            {stage === 'publish' && !ready && task.mode === 'baseline' && (
              <p className="text-sm font-bold text-amber-900">先选一项试写自评，就能看到下一课建议。</p>
            )}
            <div className="flex flex-wrap items-center justify-end gap-3">
              {index > 0 && (
                <Button size="3" color="gray" variant="soft" disabled={busy} onClick={() => go(steps[index - 1])}>
                  {steps[index - 1] === 'plan' ? '去构思' : '上一步'}
                </Button>
              )}
              {quick && stage === 'draft' && (
                <Button size="3" color="green" variant="soft" disabled={!hasText || busy} onClick={() => go('publish')}>
                  直接预览
                </Button>
              )}
              {stage === 'publish' ? (
                <Button
                  color="green" size="3" loading={busy} disabled={!ready || busy || status === 'conflict'}
                  onClick={async () => {
                    await commit('publish')
                    window.scrollTo(0, 0)
                  }}
                >
                  收进作品集
                </Button>
              ) : (
                <Button
                  color="green" size="3" disabled={busy || (stage !== 'plan' && !hasText)}
                  onClick={() => go(steps[index + 1])}
                >
                  {{ plan: '开始起草', draft: '修改内容', revise: '检查语言', edit: '预览作品' }[stage]}
                </Button>
              )}
            </div>
          </>
        )}
      </fieldset>
      <AppDialog title="还有修改没确认" open={leaving} onOpenChange={setLeaving}>
        <p>离开后，没保存的文字会丢失。可以留在这一页，点「{saveText}」。</p>
        <div className="mt-4 flex flex-wrap justify-end gap-3">
          <Button variant="soft" color="red" onClick={() => { discard(); onExit() }}>仍然离开</Button>
          <Button color="green" onClick={() => setLeaving(false)}>留在这里</Button>
        </div>
      </AppDialog>
    </PageShell>
  )
}
