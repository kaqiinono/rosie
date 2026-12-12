import type { PracticeContentBlock, PracticeEntryRow } from '@rosie/tasks'
import { supabase } from '@rosie/core'
import type { Catalog, CatalogGroup, CatalogKind } from './catalog'
import { readAll } from './catalogData'

interface Lesson { lesson_key: string; grade: number; semester: string; unit: number; lesson: number; lesson_kind: string; lesson_title: string; sort_order: number; recall_phrases: string[] | null }
interface LessonChar { lesson_key: string; char_key: string; track: string; sort_order: number; pinyin_in_lesson: string | null }
interface Char { char_key: string; char: string; phrases: string[] }

export async function chineseCatalog(kind: CatalogKind): Promise<Catalog> {
  const { CHINESE_BOOKS, getBookLessonPassages, getBookPoems, getBookAccumulation, getBookPinyinWriteWords,
    isCharHeld, isTextHeld, accumulationLessonKey, availableAccumulationItems } = await import('@rosie/chinese')
  const { data: reviews, error } = await supabase.rpc('chinese_review_holds')
  if (error || !reviews || typeof reviews !== 'object' || Array.isArray(reviews)) {
    throw new Error('暂时无法读取语文审核状态，请稍后重试。')
  }
  const forBook = (slug: string): string[] => {
    const holds = (reviews as Record<string, unknown>)[slug] ?? []
    if (!Array.isArray(holds) || holds.some(key => typeof key !== 'string')) throw new Error('语文审核数据异常。')
    return holds
  }
  const groups: CatalogGroup[] = []
  if (kind === 'chinesePoems' || kind === 'chineseAccumulation') {
    for (const book of CHINESE_BOOKS.filter((b) => b.isOpen)) {
      const holds = forBook(book.slug)
      const poems = getBookPoems(book.slug, holds)
      for (const unit of book.units) {
        const rows: PracticeEntryRow[] = kind === 'chinesePoems'
          ? poems.filter((poem) => poem.unit === unit.unit).map((poem) => ({
            id: `poem:${book.slug}:${poem.id}`, label: `${book.label} · ${poem.title}`,
            values: { bookSlug: book.slug, poemId: poem.id, unit: String(unit.unit) },
            content: [{ title: poem.title, text: `${poem.dynasty} · ${poem.author}\n${poem.lines.join('\n')}` }],
          }))
          : getBookAccumulation(book.slug).filter((item) => item.unit === unit.unit).flatMap((item, index) => {
            const visible = availableAccumulationItems(item, holds)
            if (!visible.length) return []
            const lessonKey = accumulationLessonKey(item)
            return [{
              id: `accumulation:${book.slug}:${unit.unit}:${index}`,
              label: `${book.label} · 第${unit.unit}单元${item.lessonTitle ? `《${item.lessonTitle}》课后积累` : '日积月累'}`,
              values: { bookSlug: book.slug, unit: String(unit.unit), lessonKey, target: lessonKey },
              content: [{ title: item.lessonTitle ? '课后积累' : '日积月累', text: visible.map((line) => [line.text, line.answer, line.source].filter(Boolean).join(' ')).join('\n') }],
            }]
          })
        if (kind === 'chineseAccumulation') {
          rows.push(...poems.filter((poem) => poem.unit === unit.unit && poem.source === 'garden').map((poem) => ({
            id: `accumulation-poem:${book.slug}:${poem.id}`, label: `${book.label} · 第${unit.unit}单元日积月累 · ${poem.title}`,
            values: { bookSlug: book.slug, unit: String(unit.unit), poemId: poem.id, target: poem.id },
            content: [{ title: poem.title, text: `${poem.dynasty} · ${poem.author}\n${poem.lines.join('\n')}` }],
          })))
        }
        if (rows.length) groups.push({ id: `${book.slug}:${unit.unit}`, label: `${book.label} · ${unit.title}`, rows: rows.map((row) => ({ ...row, selectionPath: [{ level: '教材', id: book.slug, label: book.label }, { level: '单元', id: String(unit.unit), label: unit.title }] })) })
      }
    }
    return { subject: 'chinese', path: kind === 'chinesePoems' ? '/chinese/{bookSlug}/poems/{poemId}' : '/chinese/{bookSlug}/accumulation?unit={unit}&target={target}', groups }
  }
  const [lessons, lessonChars, chars] = await Promise.all([
    readAll<Lesson>('chinese_lessons', 'lesson_key,grade,semester,unit,lesson,lesson_kind,lesson_title,sort_order,recall_phrases', 'lesson_key'),
    readAll<LessonChar>('chinese_lesson_chars', 'lesson_key,char_key,track,sort_order,pinyin_in_lesson', 'lesson_key,sort_order,char_key,track'),
    readAll<Char>('chinese_char_entries', 'char_key,char,phrases', 'char_key'),
  ])
  const byChar = new Map(chars.map((c) => [c.char_key, c]))
  for (const book of CHINESE_BOOKS.filter((b) => b.isOpen)) {
    const holds = forBook(book.slug)
    const bookWords = getBookPinyinWriteWords(book.slug, holds)
    const bookPoems = getBookPoems(book.slug, holds)
    const heldPoemLessons = new Set(getBookPoems(book.slug)
      .filter(p => p.source === 'lesson' && holds.includes('poem:' + p.id))
      .map(p => `u${p.unit}-l${p.lesson}`))
    const passages = new Map(getBookLessonPassages(book.slug).map((p) => [p.lessonKey, p]))
    for (const unit of book.units) {
      const rows: PracticeEntryRow[] = []
      const unitLessons = lessons.filter(l => l.grade === book.grade && l.semester === book.semester && l.unit === unit.unit)
      const localLessonKey = (item: typeof unit.lessons[number]) => item.kind === 'garden' ? `u${unit.unit}-garden` : item.kind === 'happy_reading' ? `u${unit.unit}-happy-reading` : `u${unit.unit}-l${item.lesson}`
      const orderedLessons: Lesson[] = kind === 'chineseCourse' ? unit.lessons.map((item, index) => {
        const key = localLessonKey(item)
        return unitLessons.find(lesson => lesson.lesson_key.split('::').pop() === key) ?? {
          lesson_key: `${book.slug}::${key}`, grade: book.grade, semester: book.semester,
          unit: unit.unit, lesson: item.lesson, lesson_kind: item.kind ?? 'lesson',
          lesson_title: item.title, sort_order: index, recall_phrases: null,
        }
      }) : unitLessons.sort((a, b) => a.sort_order - b.sort_order || a.lesson_key.localeCompare(b.lesson_key))
      for (const lesson of orderedLessons) {
        const localKey = lesson.lesson_key.split('::').pop()!
        const links = lessonChars.filter((c) => c.lesson_key === lesson.lesson_key &&
          !isCharHeld(holds, localKey, byChar.get(c.char_key)?.char ?? ''))
        const recall = (lesson.recall_phrases ?? []).filter(text => !isTextHeld(holds, localKey, text))
        const words = bookWords.filter(word => word.lessonKey.split('::').pop() === localKey).map(word => word.word)
        const poems = bookPoems.filter(poem => poem.unit === lesson.unit &&
          (poem.source === 'garden' ? lesson.lesson_kind === 'garden' : poem.lesson === lesson.lesson))
        const passage = heldPoemLessons.has(localKey) ? undefined : passages.get(localKey)
        const metadata = unit.lessons.find(item => localLessonKey(item) === localKey)
        const recognize = links.filter((c) => c.track === 'recognize')
        const content: PracticeContentBlock[] = []
        if (kind === 'chineseCourse') {
          const renderChars = (track: string) => links.filter(link => link.track === track).flatMap(link => {
            const char = byChar.get(link.char_key)
            return char ? [char.char] : []
          })
          const recognizeChars = renderChars('recognize')
          const writeChars = renderChars('write')
          if (recognizeChars.length) content.push({ title: '会认字', text: recognizeChars.join('　') })
          if (writeChars.length) content.push({ title: '会写字', text: writeChars.join('　') })
          if (words.length) content.push({ title: '词语', text: [...new Set(words)].join('　') })
          if (recall.length) content.push({ title: '读一读，记一记', text: recall.join('　') })
          for (const poem of poems) content.push({ title: `${poem.title}${poem.requiresRecite ? ' · 需背诵' : ''}`, text: `${poem.dynasty} · ${poem.author}\n${poem.lines.join('\n')}` })
          if (metadata?.requiresRecite && !poems.length && passage) {
            const range = metadata.reciteParagraphs
            const paragraphs = range ? range.map(n => passage.paragraphs[n - 1]) : passage.paragraphs
            if (paragraphs.length && paragraphs.every(Boolean)) {
              const label = range ? `第${range.join('、')}自然段` : '课文'
              content.push({ title: `需背诵 · ${label}`, text: paragraphs.join('\n\n') })
            }
          }
        } else if (kind === 'chineseReading') {
          if (!passage) continue
          content.push({ title: lesson.lesson_title, text: passage.paragraphs.join('\n\n') })
        } else {
          if (kind === 'chineseRecognize' && !recognize.length) continue
          const characters = recognize.flatMap((link) => {
            const char = byChar.get(link.char_key)
            return char && link.pinyin_in_lesson ? [`${char.char}（${link.pinyin_in_lesson}）`] : []
          })
          const phrases = [...new Set(links.flatMap((link) => byChar.get(link.char_key)?.phrases ?? []))]
            .filter(text => !isTextHeld(holds, localKey, text))
          if (kind !== 'chineseWords' && characters.length) content.push({ title: '会认字', text: characters.join('　') })
          if (words.length) content.push({ title: '本课词语', text: [...new Set(words)].join('　') })
          if (recall.length) content.push({ title: '读一读，记一记', text: recall.join('\n') })
          if (phrases.length) content.push({ title: '生字组词', text: phrases.join('　') })
          if (!content.length) continue
          if (kind === 'chineseWords' && !words.length && !phrases.length && !recall.length) continue
          if (kind === 'chineseChars' && !links.length) continue
          for (const poem of poems)
            content.push({ title: poem.title, text: `${poem.dynasty} · ${poem.author}\n${poem.lines.join('\n')}` })
        }
        if (kind !== 'chineseReading' && lesson.lesson_kind === 'garden') {
          for (const item of getBookAccumulation(book.slug)) {
            if (accumulationLessonKey(item) !== localKey) continue
            const visible = availableAccumulationItems(item, holds)
            if (visible.length) content.push({ title: '日积月累', text: visible.map((line) => [line.text, line.answer, line.source].filter(Boolean).join(' ')).join('\n') })
          }
        }
        const requiresRecite = content.some(block => block.title.includes('需背诵'))
          ? 'true' : metadata?.requiresRecite === false ? 'false' : 'unknown'
        rows.push({ id: `${kind}:${lesson.lesson_key}`, label: `${book.label} · ${lesson.lesson_title}`,
          values: { bookSlug: book.slug, lessonKey: localKey, unit: String(lesson.unit), ...(kind === 'chineseCourse' ? { contentType: 'chinese-course', grade: String(book.grade), courseOrder: String(lesson.sort_order), requiresRecite } : {}) }, content })
      }
      if (rows.length) groups.push({ id: `${book.slug}:${unit.unit}`, label: `${book.label} · ${unit.title}`, rows: rows.map((row) => ({ ...row, selectionPath: [...(kind === 'chineseCourse' ? [{ level: '年级', id: String(book.grade), label: `${book.grade}年级` }] : []), { level: '教材', id: book.slug, label: book.label }, { level: '单元', id: String(unit.unit), label: unit.title }] })) })
    }
  }
  return { subject: 'chinese', path: kind === 'chineseCourse' ? '/chinese/{bookSlug}/units/{unit}?lesson={lessonKey}' : kind === 'chineseReading' ? '/chinese/{bookSlug}/reading/{lessonKey}' : '/chinese/{bookSlug}/chars/practice?lessons={lessonKey}', groups }
}
