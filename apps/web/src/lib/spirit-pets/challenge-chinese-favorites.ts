import type { SupabaseClient } from '@supabase/supabase-js'
import type { Question } from './questions'

// Only match identifiers against the current bank. Saved snapshots never supply questions or answers.
export async function chineseFavorites(db: SupabaseClient, owner: string) {
  const keys = new Set<string>()
  const sounds = new Set<string>()
  const strokes = new Map<string, number[]>()
  const size = 500
  for (let offset = 0; ; offset += size) {
    const { data, error } = await db.from('chinese_question_favorites').select('book,question_key')
      .eq('user_id', owner).order('book').order('question_key').range(offset, offset + size - 1)
      .returns<{ book: string; question_key: string }[]>()
    if (error) throw error
    for (const { book, question_key: key } of data) {
      if (key.startsWith('special:' + book + ':')) {
        const stroke = /^(special:[^:]+:stroke-order:[^:]+):(\d+)$/.exec(key)
        if (stroke) {
          const list = strokes.get(stroke[1]) ?? []
          list.push(Number(stroke[2]))
          strokes.set(stroke[1], list)
        } else keys.add(key)
      } else if (key.startsWith('workbook:' + book + '-cn-')) {
        keys.add(key)
      } else if (key.startsWith('word:')) {
        keys.add('special:' + book + ':' + key)
      } else if (book === 'g2a' && key.startsWith('review:')) {
        keys.add(key.replace(/^review:ex-/, 'review:'))
      } else if (key.startsWith('recognize:')) {
        sounds.add((book + ':' + key.slice('recognize:'.length)).normalize())
      } else if (key.startsWith('choice:')) {
        // Lesson IDs may themselves contain "::". Match the word and the exact missing character.
        const [source, word, position] = key.split('::').slice(-4)
        if ((source !== 'compound' && source !== 'recall') || !word || !/^\d+$/.test(position)) continue
        const chars = Array.from(word)
        const char = chars[Number(position)]
        if (!char || chars.indexOf(char) !== Number(position)) continue
        const suffix = char + '::phrase:' + word
        keys.add(book + '::' + suffix)
        if (book === 'g1b') {
          keys.add(suffix)
          keys.add('g1-下::' + suffix)
        }
      }
    }
    if (data.length < size) break
  }
  function matchSounds(items: Question[]) {
    for (const q of items) {
      if (!q.key.endsWith('::pinyin')) continue
      const parts = q.key.split('::')
      const book = parts.length === 2 || parts[0] === 'g1-下' ? 'g1b' : parts[0]
      if (sounds.has([book, parts.at(-2), q.answer].join(':').normalize())) keys.add(q.key)
    }
  }
  return { keys, strokes, matchSounds }
}

export type ChineseFavorites = Awaited<ReturnType<typeof chineseFavorites>>
