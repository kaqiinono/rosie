'use client'

import { loadWorksheetLesson } from './catalog'
import { loadWorksheetBank } from './banks'
import { originalContent } from './original'
import { groupCount, questionCount, readSettings, seededRandom, settingsQuery, shuffled, type Original, type QuestionContent, type WorksheetQuestion } from './model'

export async function generateWorksheet(seq: number, code: string, query: string) {
  const lesson = await loadWorksheetLesson(seq)
  const options = readSettings(lesson, new URLSearchParams(query))
  const total = questionCount(options)
  if (total < 1 || total > 200) throw new Error('每卷请选择 1～200 道题。')
  const random = seededRandom(parseInt(code, 16))
  const bank = options.source === 'bank' ? await loadWorksheetBank(seq) : null
  const unavailable = new Set<string>()
  const usedOriginals = new Set<string>()
  const usedContent = new Set<string>()
  const questions: WorksheetQuestion[] = []
  const originalId = (entry: Original) => '2-' + seq + '-' + (typeof entry === 'string' ? entry : entry.id)
  const fingerprint = (q: QuestionContent) => q.text.replace(/\s/g, '') + JSON.stringify(q.figure ?? null)

  for (const group of lesson.groups) {
    const selection = options.groups[group.id]
    const variants = group.variants.filter(v => selection.variants.includes(v.id))
    const count = groupCount(options.mode, selection)
    let cycle = shuffled(variants, random)
    for (let i = 0; i < count; i++) {
      if (!cycle.length) cycle = shuffled(variants, random)
      // When only part of a group is requested, prefer a variant which still has an original.
      const available = bank && options.mode !== 'variants' && options.mode !== 'classic'
        ? cycle.findIndex(v => v.originals.some(entry => bank.has(originalId(entry)) && !usedOriginals.has(originalId(entry)) && !unavailable.has(originalId(entry))))
        : -1
      const variant = available < 0 ? cycle.pop()! : cycle.splice(available, 1)[0]
      const labels = { type: group.label, variant: variant.label }
      let question: WorksheetQuestion | undefined
      if (bank) {
        for (const entry of shuffled(variant.originals, random)) {
          const id = originalId(entry)
          const p = bank.get(id)
          if (!p || usedOriginals.has(id) || unavailable.has(id)) continue
          const content = await originalContent(p, typeof entry === 'string' ? undefined : entry.answer)
          if (!content) {
            unavailable.add(id)
            continue
          }
          if (usedContent.has(fingerprint(content))) continue
          usedOriginals.add(id)
          question = { ...content, ...labels, originalId: id, source: '题库原题' }
          break
        }
      }
      if (!question) {
        let content = variant.generate(random)
        // A small finite variant may intentionally have fewer possible questions than a custom quota.
        for (let retry = 0; retry < 20 && usedContent.has(fingerprint(content)); retry++) content = variant.generate(random)
        question = { ...content, ...labels, source: '生成新题' }
      }
      usedContent.add(fingerprint(question))
      questions.push(question)
    }
  }
  const ordered = shuffled(questions, random)
  ordered[0].settings = settingsQuery(lesson, options, true)
  return { title: '第' + seq + '讲 · ' + lesson.title, questions: ordered }
}
