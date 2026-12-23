import { describe, expect, it } from 'vitest'
import { buildCatalog } from '../src/components/task-entries/catalog'
import { SAMPLE_WORDS_5A } from '../../../packages/english/src/utils/english-data-5a'
import { listeningClipsFor, playableListeningClips, readingSegments } from '../../../packages/english/src/utils/listening-clips'
import { lessonAudioUrl } from '../../../packages/english/src/utils/reading-audio-types'
import { findPassage, findPassageByKey, readingPassages, resolveReadingWordRef } from '../../../packages/english/src/utils/reading-data'

const lessons = [
  { lesson: 1, paragraphs: 6, words: 21, clips: 25, pages: [56, 57], grammar: [52], writing: true },
  { lesson: 2, paragraphs: 7, words: 21, clips: 30, pages: [58, 59], grammar: [52], writing: false },
  { lesson: 3, paragraphs: 3, words: 8, clips: 26, pages: [60, 61], grammar: [91, 92], writing: true },
]

describe.each(lessons)('5A Unit 6 Lesson $lesson', (expected) => {
  const key = `5a-u6l${expected.lesson}`
  const lesson = `Lesson ${expected.lesson}`
  const passage = findPassageByKey(key)!

  it('keeps the textbook activities and words in their lesson', () => {
    expect(readingPassages.filter((item) => item.key === key)).toHaveLength(1)
    expect(findPassage('5A', 'Unit 6', lesson)).toBe(passage)
    expect(passage.paragraphs).toHaveLength(expected.paragraphs)
    const sections = passage.learningSections!
    expect(sections.map((s) => s.type)).toEqual([
      'exercises', 'grammar', 'exercises', ...(expected.writing ? ['writing'] : []),
    ])
    const refs = sections.flatMap((s) => s.type === 'exercises' ? s.wordRefs ?? [] : [])
    expect(new Set(refs.map((ref) => ref.word)).size).toBe(expected.words)
    for (const ref of refs) {
      expect(ref).toMatchObject({ stage: '5A', unit: 'Unit 6', lesson })
      expect(resolveReadingWordRef(ref, SAMPLE_WORDS_5A)?.word).toBe(ref.word)
    }
    const words = new Set(SAMPLE_WORDS_5A.map((word) => word.word.toLowerCase()))
    for (const entry of passage.glossary ?? []) expect(words.has(entry.word.toLowerCase())).toBe(false)
    const groups = sections.flatMap((s) => s.type === 'writing' ? [] : s.groups)
    expect(new Set(groups.map((group) => group.bookPage))).toEqual(new Set(expected.pages))
    for (const group of groups) {
      expect(new Set(group.items.map((item) => item.number)).size).toBe(group.items.length)
      for (const item of group.items) {
        if (item.type === 'multiple_choice' || item.type === 'matching') expect(item.options).toContain(item.answer)
        if (item.type === 'fill_blank') expect(item.answer.trim()).not.toBe('')
      }
    }
    const grammar = sections.find((s) => s.type === 'grammar')!
    expect(grammar.grammarRefs.filter((ref) => ref.role === 'primary' && ref.book === 'essential')
      .map((ref) => ref.unitNumber)).toEqual(expected.grammar)
    expect(grammar.summary.contrasts.length).toBeGreaterThan(0)
  })

  it('aligns each sentence and plays every translated clip once in recording order', () => {
    const clips = listeningClipsFor(passage)
    const targets = clips.map((clip) => clip.target)
    expect(clips).toHaveLength(expected.clips)
    expect(new Set(targets).size).toBe(expected.clips)
    expect(clips.every((clip) => clip.english.trim() && clip.chinese.trim())).toBe(true)
    let end = 0
    passage.paragraphs.forEach((_, index) => {
      const sentences = readingSegments(passage, index)
      const cues = passage.narrationCues![index]
      expect(cues).toHaveLength(sentences.length)
      cues.forEach(([start, stop], i) => {
        expect(start).toBeGreaterThanOrEqual(end)
        expect(stop).toBeGreaterThan(start)
        end = stop
        expect(targets.includes(`${index}-${i}`)).toBe(sentences[i] !== '#amazingkidscompetition')
      })
    })
    const slots = targets.map((target) => `${key}#clip:${target}`)
    const queue = playableListeningClips(passage, slots, lessonAudioUrl(key, 'narration'), {}, new Set())
    expect(queue.map((clip) => clip.target)).toEqual(targets)
    expect(queue.every((clip) => clip.sourceUrl === lessonAudioUrl(key, 'clip:' + clip.target))).toBe(true)
  })
})

it('keeps spoken headings outside the 5A Unit 6 body text', () => {
  expect(findPassageByKey('5a-u6l2')?.paragraphTitles?.[6]).toBe('Guess what!')
  const post = findPassageByKey('5a-u6l3')!
  expect(post.paragraphTitles).toEqual(['amazingkids', 'sofialoletti', 'coolrunner871'])
  expect(readingSegments(post, 1)[6]).toMatch(/^Gina’s food/)
  expect(readingSegments(post, 2)[7]).toMatch(/^His attitude/)
})

it('keeps the inline hashtag but skips standalone tags in sentence homework', async () => {
  const { groups } = await buildCatalog('englishSentences', '')
  const rows = groups.flatMap((group) => group.rows).filter((row) => row.values.key === '5a-u6l3')
  const targets = listeningClipsFor(findPassageByKey('5a-u6l3'))
    .filter((clip) => !clip.target.startsWith('heading-'))
    .map((clip) => clip.target)
  expect(rows.map((row) => row.values.sentenceId)).toEqual(targets)
  expect(rows.find((row) => row.values.sentenceId === '0-5')?.label).toContain('#amazingkidscompetition')
})
