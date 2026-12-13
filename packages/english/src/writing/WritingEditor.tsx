'use client'

import { useState } from 'react'
import { AppDialog, PageShell, StickerCard } from '@rosie/ui'
import { Button, TextArea, TextField } from '@rosie/ui/themes'
import { moveTo } from './tasks'
import { stages, type Stage, type WorkSummary, type WritingTask, type WritingWork } from './types'
import { useManuscript } from './useManuscript'
import { loadWork } from './works'
import { FinishedWork, Publication } from './WritingReview'
import { Checklist, Planner, TaskCard, WritingHints } from './WritingTools'
import CourseSession from './course/CourseSession'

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
  saved: '已保存', error: '未保存', conflict: '有更新版本',
}

export default function WritingEditor({ initial, works, owner, onExit, onLibrary, onWrite }: Props) {
  const { work, status, busy, update, commit, discard } = useManuscript(owner, initial)
  const [leaving, setLeaving] = useState(false)
  const { content } = work
  const { task, title, body, stage, firstDraft } = content
  const index = stepOrder.indexOf(stage)
  const hasText = Boolean(body.trim())
  const guided = task.mode === 'lesson' || task.mode === 'houhai'
  const quick = !guided && task.mode !== 'transfer'
  const failed = status === 'error' || status === 'conflict'
  const ready = hasText && (task.mode !== 'baseline' || content.placement !== null)
  const words = body.match(/[A-Za-z]+(?:['’-][A-Za-z]+)*/g)?.length ?? 0
  const countSentences = task.mode === 'houhai' && /\bwrite five sentences\b/i.test(task.prompt)

  function go(next: Stage) {
    if (busy || (stepOrder.indexOf(next) > 1 && !hasText)) return
    update(moveTo(content, next))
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
      width="narrow" title={task.course ? '每日写作' : '我的作文本'} onBack={leave} backLabel="保存并返回"
      subtitle={<span role="status">{saveLabel[status]}</span>}
      actions={
        <Button
          color="green" variant="soft" loading={busy}
          disabled={status === 'empty' || status === 'conflict' || busy}
          onClick={() => void commit('save')}
        >
          {status === 'error' ? '重试保存' : '保存草稿'}
        </Button>
      }
    >
      <div className="space-y-4">
        {failed && (
          <StickerCard tone="warning" role="alert" className="space-y-2">
            {status === 'conflict' ? (
              <>
                <p>别处已经保存了新的版本。这里的文字还在，可以另存为一篇新草稿。</p>
                <Button color="green" disabled={busy} onClick={() => void commit('copy')}>另存草稿</Button>
              </>
            ) : <p>这次没有保存成功。请先留在这一页，网络恢复后点「重试保存」。</p>}
          </StickerCard>
        )}
        {task.course && content.journal ? (
          <CourseSession
            project={task.course} content={content} journal={content.journal}
            works={works} onRead={id => loadWork(owner, id)}
            update={update} busy={busy || status === 'conflict'}
            onComplete={(last, patch) => commit(last ? 'publish' : 'lesson', patch)}
            onExit={onExit}
          />
        ) : (
          <>
            {stage !== 'publish' && <TaskCard task={task} />}
            <div className="grid grid-cols-5 gap-1.5" role="group" aria-label="写作步骤">
              {stepOrder.map((step, i) => (
                <Button
                  key={step} size="2" variant={step === stage ? 'solid' : 'soft'}
                  color={step === stage ? 'green' : 'gray'} aria-current={step === stage ? 'step' : undefined}
                  disabled={busy || (i > 1 && !hasText)}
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
                {(stage === 'plan' || stage === 'draft') && (
                  <WritingHints key={stage} content={content} update={update} />
                )}
                {stage === 'plan' ? (
                  <Planner content={content} update={update} />
                ) : (
                  <>
                    {(stage === 'revise' || stage === 'edit') && <Checklist content={content} update={update} />}
                    <StickerCard as="section" className="space-y-3">
                      <TextField.Root
                        size="3" aria-label="作品标题" placeholder="给作品起个名字（选填）"
                        maxLength={120} value={title} disabled={busy}
                        onChange={event => update({ title: event.target.value })}
                      />
                      <TextArea
                        size="3" rows={10} resize="vertical" lang="en" aria-label="作文正文"
                        spellCheck={stage === 'edit'} autoCorrect={stage === 'edit' ? 'on' : 'off'}
                        placeholder="Start writing here…" value={body} maxLength={20000} disabled={busy}
                        onChange={event => update({ body: event.target.value })}
                      />
                      <div className="text-text-secondary flex flex-wrap items-center justify-between gap-2 text-sm">
                        <span>{stage === 'edit' ? '拼写提示取决于设备设置' : '分段时按两次回车'}</span>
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

            {stage === 'publish' && !ready && task.mode === 'baseline' && (
              <p className="text-sm font-bold text-amber-900">先选一项试写自评，就能看到下一课建议。</p>
            )}
            <div className="flex flex-wrap items-center justify-end gap-3">
              {index > 0 && (
                <Button size="3" color="gray" variant="soft" disabled={busy} onClick={() => go(stepOrder[index - 1])}>
                  {index === 1 ? '去构思' : '上一步'}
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
                  onClick={() => go(stepOrder[index + 1])}
                >
                  {{ plan: '开始起草', draft: '修改内容', revise: '检查语言', edit: '预览作品' }[stage]}
                </Button>
              )}
            </div>
          </>
        )}
      </div>
      <AppDialog title="还有文字没保存" open={leaving} onOpenChange={setLeaving}>
        <p>这次修改还没有保存成功。离开后，未保存的部分会丢失。</p>
        <div className="mt-4 flex flex-wrap justify-end gap-3">
          <Button variant="soft" color="red" onClick={() => { discard(); onExit() }}>放弃本次修改</Button>
          <Button color="green" onClick={() => setLeaving(false)}>留下继续写</Button>
        </div>
      </AppDialog>
    </PageShell>
  )
}
