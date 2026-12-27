'use client'

import { useEffect, useState } from 'react'
import { loadFormalHistory, specialKindLabels, type FormalMistake } from '../special/client'
import type { WorkbookRange } from '../special/selection'
import type { WritingBook } from '../special/types'
import { dailyWordScope } from './dailyScope'
import type { ReviewItem } from './types'

type FormalHistory = {
  books?: WritingBook[]
  sharedIds?: string[]
  pendingCount: number
  resumeId?: string
  completed: number
  mistakes: ReviewItem[]
  missed: ReviewItem[]
  loading?: boolean
  error?: string
}
const empty: FormalHistory = { pendingCount: 0, completed: 0, mistakes: [], missed: [] }

/** 进度按作答编号和实际待写位置保存，分次批改增加的错格不会沿用先前的自评。 */
export function formalRetry({ id, question, indices }: FormalMistake): ReviewItem | undefined {
  const { kind, unit, lessonKey, answer, answerText, before, after, hint, title, choice } = question
  const rewardTarget = choice ? kind + ':' + answer
    : kind === 'character' || kind === 'pinyin' ? 'write:' + answer
    : kind === 'word' || kind === 'extension' ? 'word:' + answer : question.key
  const base = { id: 'retry-' + id, unit, lessonKey, rewardTarget, group: '正式专项 · ' + specialKindLabels[kind] }
  if (choice) {
    const part = choice.strokeNumber ? '第' + choice.strokeNumber + '笔' : '部首'
    return {
      ...base, topic: 'writing', title: answer,
      prompt: '“' + answer + '”的' + part + '是什么？', choices: choice.options, answer: choice.correct,
      study: '“' + answer + '”的' + part + '是“' + choice.correct + '”。',
      tip: choice.strokeNumber ? '按笔顺在空中写一遍，边写边数。' : '指出部首，再数一数去掉部首还剩几画。',
    }
  }
  const { outside } = dailyWordScope(answer, 0)
  const chars = Array.from(answer)
  const positions = chars.flatMap((char, i) => indices.includes(i) && !outside.includes(char) ? [i] : [])
  const retry = positions.map(i => chars[i]).join('')
  if (!retry) return
  const original = answerText ?? answer
  let index = 0
  const masked = original.replace(/[\u3400-\u9fff]/g, char => positions.includes(index++) ? '□' : char)
  const passage = before + original + after
  const recite = kind === 'poem' || kind === 'accumulation'
  const instruction = recite ? title + ' · 补写方框里的字。' : hint ? '看拼音，补写方框里的字。' : '把方框里的字补完整。'
  const prompt = !recite && !hint && !before && !after
    ? '照样子只写方框里的字。\n' + answer + '\n' + masked
    : [instruction, hint, before + masked + after].filter(Boolean).join('\n')
  return {
    ...base, id: base.id + '-' + positions.join('-'),
    topic: recite ? 'recite' : kind === 'character' ? 'writing' : 'words',
    title: recite ? title : answer, prompt, answer: retry, ink: true,
    study: retry,
    tip: (recite ? '对照原句读一遍。' : '写完再连起来读一读。') + passage,
  }
}

export function useFormalHistory(userId: string, revision = 0, range?: WorkbookRange) {
  const [snapshot, setSnapshot] = useState<{ owner: string; revision: number; range?: WorkbookRange; history: FormalHistory }>()
  const [request, reload] = useState(0)
  useEffect(() => {
    if (!userId) return
    const controller = new AbortController()
    void loadFormalHistory(userId, controller.signal, range).then(({ mistakes, missed = [], ...summary }) => {
      if (controller.signal.aborted) return
      const items = mistakes.map(formalRetry).filter((item): item is ReviewItem => !!item)
      const catchUp = missed.flatMap(row => {
        const item = formalRetry({ ...row, id: 'missed-' + row.id })
        return item ? [{ ...item, group: '补写漏练字' }] : []
      })
      setSnapshot({ owner: userId, revision, range, history: { ...summary, mistakes: items, missed: catchUp } })
    }).catch(() => {
      if (!controller.signal.aborted) setSnapshot({
        owner: userId, revision, range, history: { ...empty, error: '暂时没能读取正式专项记录。可以先复习清单，稍后再试。' },
      })
    })
    return () => controller.abort()
  }, [userId, request, revision, range])
  const history = snapshot?.owner === userId && snapshot.revision === revision && snapshot.range === range ? snapshot.history : { ...empty, loading: true }
  return { ...history, retry: () => { setSnapshot(undefined); reload(n => n + 1) } }
}
