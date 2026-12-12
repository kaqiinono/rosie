import type { AgentResponse } from '@rosie/ai'
import type { SupabaseClient } from '@supabase/supabase-js'
import {
  getLessonReadingWords,
  isCharHeld,
  isTextHeld,
} from '../../../../packages/chinese/src/utils/chinese-book-content'
import {
  knownReadings,
  passageReadingAt,
  readingPhrases,
} from '../../../../packages/chinese/src/utils/chinese-character-reading'

type Placement = {
  lesson_key: string
  pinyin_in_lesson: string
  chinese_lessons: { grade: number; semester: string; unit: number; lesson_title: string }
  chinese_char_entries: {
    char_key: string
    char: string
    pinyin: string
    pinyin_alt: string[]
    phrases: string[]
    radical: string
    radical_name: string
    structure: string | null
    stroke_count: number
  }
}

function ask(text: string): AgentResponse {
  return { text, blocks: [{ type: 'text', content: text }], actions: [], sources: [] }
}

export async function resolveChineseCharacters(
  db: SupabaseClient,
  chars: string[],
  phrase?: string,
  bookSlug?: string,
  lessonKey?: string,
  message = '',
): Promise<AgentResponse> {
  const targets = [...new Set(chars)]
  if (!targets.length || targets.length > 2 || targets.some(c => !/^[\u3400-\u9fff]$/.test(c))) {
    return ask('你想查哪一两个字？')
  }
  const [positions, reviews] = await Promise.all([
    db.from('chinese_lesson_chars').select(`
      lesson_key,pinyin_in_lesson,
      chinese_lessons!inner(grade,semester,unit,lesson_title),
      chinese_char_entries!inner(char_key,char,pinyin,pinyin_alt,phrases,radical,radical_name,structure,stroke_count)
    `).in('chinese_char_entries.char', targets).order('lesson_key').order('track').returns<Placement[]>(),
    db.rpc('chinese_review_holds'),
  ])
  if (positions.error || reviews.error || !reviews.data) {
    return ask('暂时读不到生字表，等一下再试试吧。')
  }

  const holds: Record<string, string[]> = reviews.data
  const book = bookSlug ?? (lessonKey?.includes('::') ? lessonKey.split('::')[0] : undefined)
  const lesson = lessonKey?.split('::').pop()
  const rows = positions.data.flatMap(row => {
    const { grade, semester } = row.chinese_lessons
    const slug = `g${grade}${semester === '上' ? 'a' : 'b'}`
    if (!['g1b', 'g2a', 'g2b'].includes(slug)) return []
    const localKey = row.lesson_key.split('::').pop()
    const priority = slug !== book ? 0 : localKey === lesson ? 2 : 1
    return [{ ...row, slug, priority, profile: row.chinese_char_entries }]
  }).sort((a, b) => b.priority - a.priority)

  const cards = []
  for (const char of targets) {
    const matches = rows.filter(row => row.profile.char === char)
    const available = matches.filter(row =>
      row.pinyin_in_lesson && !isCharHeld(holds[row.slug], row.lesson_key, char),
    )
    const first = available[0]
    // A held placement in the requested lesson must not silently fall back to another book.
    if (!first || first.priority < matches[0].priority) {
      return ask(`还没找到“${char}”的可用字卡。能告诉我课文名吗？`)
    }

    const words = getLessonReadingWords(first.lesson_key, holds[first.slug])
    const allow = (word: string) => !isTextHeld(holds[first.slug], first.lesson_key, word)
    const readings = available.flatMap(row => [
      row.pinyin_in_lesson, row.profile.pinyin, ...row.profile.pinyin_alt,
    ]).filter(Boolean)
    const inLesson = available.filter(row => row.priority === 2).map(row => row.pinyin_in_lesson)
    const word = phrase?.replace(new RegExp(`(?:里|中)的${char}$`), '')
    const context = word?.includes(char) ? word : undefined
    let pinyin: string
    if (context) {
      const index = context.indexOf(char)
      if (index !== context.lastIndexOf(char)) return ask(`你问的是哪个“${char}”？请把它所在的词发给我。`)
      pinyin = passageReadingAt(context, index, words, [first.pinyin_in_lesson], readings, allow).pinyin
      if (!pinyin) return ask(`还不能确定“${char}”在这里的读音。能把课文原句发给我吗？`)
    } else {
      const possible = new Set(inLesson.length ? inLesson : [...readings, ...knownReadings(char)])
      if (possible.size !== 1) return ask(`“${char}”有不同的读音。你想问哪个词里的“${char}”？`)
      pinyin = first.pinyin_in_lesson
    }

    const { profile, chinese_lessons: meta } = first
    const candidates = context ? [context, ...profile.phrases] : profile.phrases
    const phrases = readingPhrases(char, pinyin, candidates, words, allow)
    const confirmed = context && phrases.includes(context) ? context : undefined
    // A word can select a different reading from the one taught in the character's lesson.
    const taughtHere = first.pinyin_in_lesson === pinyin
    cards.push({
      type: 'char_card' as const,
      sourceRef: `chinese_char_entries:${profile.char_key}`,
      bookSlug: first.slug,
      lessonKey: first.lesson_key,
      unit: taughtHere ? meta.unit : undefined,
      lessonTitle: taughtHere ? meta.lesson_title : undefined,
      char,
      pinyin,
      phrase: confirmed,
      phrases: confirmed ? [confirmed, ...phrases.filter(p => p !== confirmed)].slice(0, 3) : phrases.slice(0, 3),
      radical: profile.radical,
      radicalName: profile.radical_name || undefined,
      structure: profile.structure ?? undefined,
      strokeCount: profile.stroke_count,
    })
  }
  const text = cards.map(card => {
    const subject = `“${card.char}”`
    if (/笔顺|怎么写|怎样写|如何写|笔画顺序/.test(message)) {
      return `${subject}一共 ${card.strokeCount} 画。点「看笔顺」，再跟着写一遍。`
    }
    if (/几[笔画]|多少[笔画]|笔画/.test(message)) return `${subject}一共 ${card.strokeCount} 画。`
    if (/结构/.test(message) && card.structure) return `${subject}是${card.structure}结构。`
    if (/组词|组什么词|组哪些词/.test(message) && card.phrases.length) {
      return `${subject}可以组词：${card.phrases.join('、')}。`
    }
    if (/部首|偏旁/.test(message) && card.radical) return `${subject}的部首是${card.radical}。`
    if (card.phrase) return `“${card.phrase}”里的“${card.char}”读 ${card.pinyin}。`
    const details = [card.radical && `部首是${card.radical}`, card.phrases[0] && `组词“${card.phrases[0]}”`]
    return [`“${card.char}”读 ${card.pinyin}`, ...details].filter(Boolean).join('，') + '。'
  }).join('\n')
  return {
    text,
    blocks: [{ type: 'text', content: text }, ...cards],
    actions: [],
    sources: cards.map(card => ({
      sourceRef: card.sourceRef, subject: 'chinese', title: `生字“${card.char}”`, snippet: card.pinyin,
    })),
  }
}
