import type { SupabaseClient } from '@supabase/supabase-js'
import type { ChineseBookSlug } from './chinese-books'
import { excludedDictation, getBookPinyinWriteWords, isDisputedPhrase } from './chinese-book-content'
import { poemAttribution, textbookLessonKey } from './chinese-lesson-display'
import { primaryReadingExamples, readingContext, readingPhrases } from './chinese-character-reading'
import { alignWordPinyin } from './chinese-word-pinyin'
import evidence from '../../scripts/lesson-reading-evidence.json'
import wordReview from '../../scripts/pinyin-word-readings.json'
import { firstUnits } from './g2a/summary-first'
import { lastUnits } from './g2a/summary-last'
import { appendix, garden, platformReadings } from './g2a/summary-textbook'
import { lessonGoals } from './g2a/summary-lesson-goals'
import * as g1b from './g1b'
import * as g2a from './g2a'
import * as g2b from './g2b'
import type { SummaryItem, SummaryPage, SummaryRow } from './unit-summary-types'
import type { PinyinWriteWordEntry } from './g1b/pinyin-write-words'
import type { AccumulationUnit, ChineseUnitEntry } from './g1b/types'

export type { ChineseBookSlug, SummaryItem }
export type { SummaryRow } from './unit-summary-types'
export { isTextHeld } from './chinese-book-content'
const books = { g1b, g2a, g2b }
const checklist = { ...firstUnits, ...lastUnits }
const recallPages: Record<string, number> = {
  'u1-l1': 4, 'u1-l2': 7, 'u2-l2': 19, 'u2-l4': 24, 'u4-l7': 41, 'u4-l9': 46,
}
const gardenPages = [0, 12, 26, 37, 51, 65, 79, 93, 105]
const sheetName = (page: number) => `背记清单 第${page}页`
const platform = (page: number) => `国家平台教材 第${page}页`
const local = (key: string) => key.split('::').pop()!
const textKey = (lesson: string, word: string) => `text:${lesson}:${word}`
const clean = (value: string) => value.replace(/[^\u3400-\u9fff]/g, '')
const pending: Record<string, Record<string, string>> = wordReview.pending
const readings: Record<string, Record<string, string>> = wordReview.readings

function includeIn(row: SummaryItem, section: string) {
  if (row.section === section || row.alsoIn?.includes(section)) return
  row.alsoIn = [...(row.alsoIn ?? []), section]
}

// 新增听写项原卷没有注音。按独立词读音给出待核稿，审核前只在家长端展示注音。
const additional: Record<string, [string, string]> = {
  长大: ['u1-l3', 'zhǎng dà'], 更加: ['u6-l14', 'gèng jiā'],
}

type Lesson = { lesson_key: string; lesson_title: string; recall_phrases: string[] | null }
type Placement = { lesson_key: string; char_key: string; track: 'recognize' | 'write'; pinyin_in_lesson: string }
type Profile = {
  char_key: string; char: string; phrases: string[] | null; phrase_sources: Record<string, string> | null
  pinyin: string; pinyin_alt: string[] | null
  radical: string; structure: string; stroke_count: number
}

/** Fetch unfiltered sources, including held entries. The student question bank is only one witness. */
export async function readUnitSummary(db: SupabaseClient, book: ChineseBookSlug, unit: number) {
  const data = books[book]
  const meta: ChineseUnitEntry | undefined = data.UNITS.find(u => u.unit === unit)
  if (!meta) throw new Error('单元不存在')
  const ls = await db.from('chinese_lessons').select('lesson_key,lesson_title,recall_phrases')
    .eq('grade', book === 'g1b' ? 1 : 2).eq('semester', book === 'g2a' ? '上' : '下')
    .eq('unit', unit).order('sort_order').returns<Lesson[]>()
  if (ls.error || !ls.data.length) throw new Error('单元课次读取失败')
  const positions = await db.from('chinese_lesson_chars').select('lesson_key,char_key,track,pinyin_in_lesson')
    .in('lesson_key', ls.data.map(l => l.lesson_key)).order('sort_order').order('char_key').returns<Placement[]>()
  if (positions.error || !positions.data.length) throw new Error('课次字表读取失败')
  const profiles = await db.from('chinese_char_entries').select('char_key,char,pinyin,pinyin_alt,phrases,phrase_sources,radical,structure,stroke_count')
    .in('char_key', [...new Set(positions.data.map(c => c.char_key))]).returns<Profile[]>()
  if (profiles.error) throw profiles.error

  const pages = book === 'g2a' ? checklist[unit] ?? [] : []
  const rows = new Map<string, SummaryItem>()
  // 校验结果独立于原始条目，调整筛选规则不会让已有签认失效。
  const checks = new Map<string, NonNullable<SummaryRow['check']>>()
  const byKey = new Map(profiles.data.map(p => [p.char_key, p]))
  const titles = new Map(meta.lessons.map(l => [textbookLessonKey(unit, l), l.title]))
  const lessons = new Map(ls.data.map(l => [local(l.lesson_key), l]))
  for (const [key, lesson] of lessons) if (!titles.has(key)) titles.set(key, lesson.lesson_title)
  const add = (row: SummaryItem) => {
    const prev = rows.get(row.key)
    if (!prev) rows.set(row.key, row)
    else {
      prev.sources = [...new Set([...prev.sources, ...row.sources])]
      if (row.blocked) prev.blocked = row.blocked
      if (row.difference) prev.difference = row.difference
    }
  }

  const words = getBookPinyinWriteWords(book).filter(w => w.unit === unit)
  const matches = new Map(words.map(w => [textKey(w.lessonKey, w.word), w]))
  const teacher = book === 'g2a' ? g2a.PINYIN_WRITE_WORDS_TEACHER.filter(w => w.unit === unit) : []
  const raw: PinyinWriteWordEntry[] = [...teacher, ...data.PINYIN_WRITE_WORDS.filter(w => w.unit === unit)]
  const dictation = pages.find(p => p.section === '词语听写')
  const primary = new Map<string, string>()
  if (book === 'g2a') {
    for (const [key, entry] of Object.entries(appendix)) {
      if (!key.startsWith('u' + unit + '-')) continue
      for (const w of entry[2]?.split(' ') ?? []) primary.set(w, key)
    }
  }
  const dictationWords = new Set(dictation?.items)
  // 原清单保留页码、总数和词序。已排除的补充词只在家长端回看原审核意见。
  const archived: SummaryItem[] = []
  for (const [lesson, title] of titles) {
    for (const [word, entry] of Object.entries(excludedDictation[book + '/' + lesson] ?? {})) {
      const index = dictation?.items.indexOf(word) ?? -1
      archived.push({
        key: textKey(lesson, word), section: '听写留档', lesson: title, label: word, sources: [entry.source],
        ...(index >= 0 ? { alsoIn: ['清单听写'], dictationOrder: index + 1 } : {}),
      })
    }
  }
  const isPrimary = (word: string, key: string) => primary.get(word) === key
  const wordSource = (key: string) => platform(unit <= 2 || key === 'u3-l4' ? 116 : unit >= 7 || key === 'u6-l17' ? 118 : 117)
  // Use the independent inventory first, so that a missing word cannot disappear in a merge.
  for (const word of new Set([...primary.keys(), ...dictationWords])) {
    const k = primary.get(word) ?? additional[word]?.[0] ?? teacher.find(w => w.word === word)?.lessonKey
    if (!k && archived.some(row => row.label === word)) continue
    const key = textKey(k ?? 'u' + unit, word)
    const listed = k && isPrimary(word, k)
    const hasTeacher = teacher.some(w => w.word === word && w.lessonKey === k)
    const printed = dictation && dictationWords.has(word)
    const extra = additional[word]?.[0] === k ? additional[word] : undefined
    const match = matches.get(key)
    if (!match && extra) checks.set(key, { kind: 'reading', detail: '清单没有注音，请核对补录读音。确认后仅在总结中显示。' })
    const sources = [
      ...(listed && k ? [wordSource(k)] : []),
      ...(printed && dictation ? [sheetName(dictation.page) + ' · 词语听写（原页无注音）'] : []),
      ...(!match && extra ? ['补录读音稿 · 仅作总结，未加入题库'] : []),
    ]
    add({ key, label: word, lesson: k && titles.get(k), section: listed ? '会写词' : '清单补充词',
      pinyin: match?.pinyin ?? extra?.[1], sources,
      ...(printed && dictation ? { alsoIn: ['清单听写'], dictationOrder: dictation.items.indexOf(word) + 1 } : {}),
      candidate: !match && !!extra,
      blocked: !k || !titles.has(k) || (!match && !extra) ? '缺少课次或可靠注音，需核对教学数据' : undefined,
      difference: [
        !listed && '国家平台词语表未列', !printed && '清单听写未列', !hasTeacher && '老师词表未列',
      ].filter(Boolean).join('、') || undefined })
  }
  for (const w of raw) {
    const key = textKey(w.lessonKey, w.word)
    const match = matches.get(key)
    if (match && titles.has(w.lessonKey)) {
      if (titles.get(w.lessonKey) !== w.lessonTitle) {
        checks.set(key, { kind: 'source', detail: '词表归在《' + w.lessonTitle + '》，请核对目录中的课名。' })
      } else if (!checks.has(key) && readings[book + '/' + w.lessonKey]?.[w.word] === match.pinyin) {
        checks.set(key, { kind: 'matched', detail: '与本课登记的整词读音一致。' })
      }
    }
    const source = w.source === 'teacher' ? '老师词表' : w.source === 'textbook' || book === 'g2b' ? '教材词语表' : '拓展词库'
    add({ key, label: w.word, lesson: titles.get(w.lessonKey) ?? w.lessonTitle,
      pinyin: match?.pinyin ?? w.pinyin, sources: [source + ' · ' + w.pinyin],
      section: book !== 'g2a' || w.source === 'textbook' ? '会写词' : w.source === 'teacher' ? '老师补充词' : '拓展词语',
      difference: book === 'g2a' && w.source === 'teacher' && !rows.has(key) ? '国家平台与清单听写均未列此词' : undefined,
      blocked: !match ? pending[book + '/' + w.lessonKey]?.[w.word] ?? '拼音不对齐或来源有冲突，暂停出题' :
        !titles.has(w.lessonKey) ? '找不到对应课次' : undefined })
  }

  // 此时只收录教材、清单和原始词库中的听写项（含待核项）。后续合并的组词、课后句等不单独开放归档。
  const dictationKeys = new Set(rows.keys())
  for (const row of archived) dictationKeys.delete(row.key)

  const matchedChars = new Set<string>()
  const sheetChars = pages.filter(p => p.section === '会认字' || p.section === '会写字')
    .flatMap(p => p.items.map((s, i) => {
      const [char, sound, phrase = ''] = s.split('|')
      return { id: p.page + ':' + p.section + ':' + i, page: p.page, section: p.section, char, sound, phrase }
    }))
  for (const [lk, title] of titles) {
    const lesson = lessons.get(lk)
    const lessonMeta = meta.lessons.find(l => textbookLessonKey(unit, l) === lk)
    const expected = data.LESSON_CHARS.find(g => local(g.lessonKey) === lk)
    const online = positions.data.filter(p => local(p.lesson_key) === lk)
    if (lessonMeta?.kind !== 'happy_reading' && (!lesson || (expected && !online.length) || !lessonMeta)) {
      add({ key: 'lesson:' + lk, label: title, section: '课次核对', sources: ['课程目录', '线上教学库'],
        blocked: '课次或字表不完整，需回查教材' })
    } else if (lesson && lesson.lesson_title !== title) {
      checks.set('lesson:' + lk, { kind: 'source', detail: '目录与线上课名不一致。' })
      add({ key: 'lesson:' + lk, label: title, section: '课次核对',
        sources: ['课程目录 · ' + title, '线上教学库 · ' + lesson.lesson_title],
        difference: '同一课次标题不同，请核对本册目录和课文归属' })
    }
    const lessonWords = words.filter(w => w.lessonKey === lk)
    const table = book === 'g2a' ? appendix[lk] : undefined
    for (const track of ['recognize', 'write'] as const) {
      const section = track === 'recognize' ? '会认字' : '会写字'
      const official = table?.[track === 'recognize' ? 0 : 1]
      const entries = online.filter(p => p.track === track)
      const characters = new Set([...entries.map(p => local(p.char_key)), ...(expected?.[track] ?? []), ...(official ?? '')])
      for (const char of characters) {
        const p = entries.find(c => local(c.char_key) === char)
        const profile = p && byKey.get(p.char_key)
        const idx = expected?.[track].indexOf(char) ?? -1
        const base = expected?.[track === 'recognize' ? 'recognizePinyin' : 'writePinyin'][idx]
        const otherEdition = !p && idx < 0 && official?.includes(char)
        const charId = track + ':' + lk + ':' + char
        const sound = p?.pinyin_in_lesson || base || (otherEdition ? platformReadings[charId] : '')
        const from = sheetChars.filter(c => c.section === section && c.char === char)
        const multi = pages.filter(s => s.section === '多音字' && s.items.some(t => t.startsWith(char + ' ')))
        const sources: string[] = []
        const diffs: string[] = []
        const proof = evidence.find(e => e.book === book && e.lesson === lk && e.track === track && e.char === char)
        if (proof) sources.push('教材核音 · ' + proof.pinyin + ' · 页码 ' + proof.page)
        if (p) sources.push('线上课内音 · ' + (p.pinyin_in_lesson || '缺音'))
        if (base) sources.push('本册' + (track === 'recognize' ? '识字表' : '写字表') + ' · ' + base)
        if (official?.includes(char)) sources.push(track === 'recognize' ? '国家平台识字表 第108–112页' : '国家平台写字表 第113–115页')
        else if (table) diffs.push('国家平台本课未列，需核对课次')
        if (otherEdition) diffs.push('国家平台已列，教学库缺少此字位')
        if (pages.length && !from.length && !multi.length && !otherEdition) diffs.push('清单相应栏目未列')
        for (const c of from) {
          matchedChars.add(c.id)
          sources.push(sheetName(c.page) + ' · ' + c.section + ' · ' + c.phrase + (c.sound ? '（' + c.sound + '）' : '（原页无注音）'))
          if (c.sound && c.sound !== sound) diffs.push('清单词内音与字表音不同，请结合例词核对')
        }
        if (!from.length) for (const page of multi) sources.push(sheetName(page.page) + ' · 多音字')
        const phrases = profile?.phrases ?? []
        const examples = readingPhrases(char, sound, phrases, lessonWords)
          .filter(w => phrases.includes(w) || lessonWords.some(e => e.word === w))
        const shape = profile ? [profile.radical && '部首 ' + profile.radical, profile.structure, profile.stroke_count && profile.stroke_count + ' 画'].filter(Boolean).join(' · ') : ''
        const blocked = otherEdition ? (!sound ? '需核对教材原音' : undefined) : !p || !profile || !p.pinyin_in_lesson ? '线上缺字、缺档或缺音' :
          proof && proof.pinyin !== sound ? '课内音与教材核音记录不同，需查明后修订' :
          base && base !== sound ? '课内音与本册原始记录不同，需查明后修订' : undefined
        if (!blocked) {
          const platformSound = book === 'g2a' ? platformReadings[charId] : undefined
          const unresolved = from.find(c => c.sound && c.sound !== sound && c.phrase.split('、').some(phrase =>
            !readingPhrases(char, c.sound, [phrase], lessonWords).includes(phrase)))
          if (otherEdition || idx < 0 || (official !== undefined && !official.includes(char))) {
            checks.set(charId, { kind: 'source', detail: '请核对这节课的认写要求，字表与教学库的字位不一致。' })
          } else if (!alignWordPinyin(char, sound) || (platformSound && platformSound !== sound)) {
            checks.set(charId, { kind: 'reading', detail: '请对照教材原页核实课内注音。' })
          } else if (unresolved) {
            checks.set(charId, { kind: 'reading', detail: '请核对「' + unresolved.phrase + '」中「' + char + '」的读音。' })
          } else if (!proof && !platformSound && !from.some(c => c.sound === sound) && !examples.length &&
            !readingContext(char, sound, profile && { pinyin: profile.pinyin, pinyinAlt: profile.pinyin_alt ?? [], phrases }, lessonWords).canQuiz) {
            checks.set(charId, { kind: 'reading', detail: '这个字有多种读音，现有例词不足以确定本课用音。' })
          } else if (base === sound) {
            checks.set(charId, { kind: 'matched', detail: '课次、认写类别和课内音与本册字表一致。' })
          }
        }
        if (charId === 'recognize:u8-l23:冲') examples.push('冲着瀑布喊道')
        for (const c of from) {
          for (const phrase of c.phrase.split('、')) {
            if (!phrase.includes(char)) continue
            // The dot marks the target only. Never assign a single character sound to the whole word.
            if (c.sound === sound && !isDisputedPhrase(phrase) && !examples.includes(phrase)) examples.push(phrase)
            const key = textKey(lk, phrase)
            add({ key, label: phrase, section: '清单组词', lesson: title,
              sources: [sheetName(c.page) + ' · ' + section + '例词 · ' + char + (c.sound ? ' ' + c.sound : '')],
              blocked: isDisputedPhrase(phrase) && !matches.has(key) ? '例词读音待核' : undefined })
            includeIn(rows.get(key)!, '清单组词')
          }
        }
        add({ key: charId, section: otherEdition ? '教材版次补充' : section,
          label: char, pinyin: sound, lesson: title, sources, blocked,
          detail: otherEdition ? section : shape, examples: primaryReadingExamples(examples, lessonWords),
          difference: diffs.join('。') || undefined })
        for (const phrase of phrases) {
          if (!phrase) continue
          const key = textKey(lk, phrase)
          add({ key, section: '组词', label: phrase, lesson: title,
            sources: [(profile?.phrase_sources?.[phrase] === 'teacher' ? '老师组词' : '字卡组词') + ' · ' + char],
            blocked: (!phrase.includes(char) || phrase.length < 2) ? '组词不完整或缺少目标字' :
              isDisputedPhrase(phrase) && !matches.has(textKey(lk, phrase)) ? '组词有待核读音' : undefined })
          includeIn(rows.get(key)!, '组词')
        }
      }
    }

    const recall = lesson?.recall_phrases ?? []
    const backup = data.PHRASES.filter(r => local(r.lessonKey) === lk).map(r => r.phrase)
    for (const phrase of new Set([...recall, ...backup])) {
      const key = textKey(lk, phrase)
      if (!recall.includes(phrase)) checks.set(key, { kind: 'source', detail: '请核对线上课后积累是否漏录。' })
      add({ key, label: phrase, section: '读一读，记一记', lesson: title,
        sources: [...(recall.includes(phrase) ? ['线上课后积累'] : []),
          ...(backup.includes(phrase) ? [book === 'g2a' && recallPages[lk] ? platform(recallPages[lk]) : '本册课后词句'] : [])],
        difference: !recall.includes(phrase) ? '本册有记录，线上课后积累未单列' : undefined })
      includeIn(rows.get(key)!, '读一读，记一记')
    }
    if (lessonMeta?.requiresRecite && !lessonMeta.isPoem) {
      const range = lessonMeta.reciteParagraphs
      add({ key: 'recite:' + lk, label: '《' + title + '》', section: '背诵范围',
        detail: range ? '第' + range.join('、') + '自然段' : '全文',
        sources: [book === 'g2a' && lessonGoals[lk] ? platform(lessonGoals[lk][0]) : '本册课后背诵要求'] })
    }
    if (book === 'g2a' && lessonGoals[lk]) {
      const [page, goals] = lessonGoals[lk]
      goals.forEach((label, i) => add({ key: 'goal:' + lk + ':' + i, label, section: '课后学习要求', lesson: title, sources: [platform(page)] }))
    }
  }
  for (const c of sheetChars.filter(c => !matchedChars.has(c.id))) {
    add({ key: 'sheet:' + c.id, label: c.char, section: '教材版次补充', pinyin: c.sound, detail: c.section + ' · ' + c.phrase,
      sources: [sheetName(c.page)], difference: '新版相应字表未列，仅供对照清单', candidate: true })
  }
  for (const poem of data.POEMS.filter(p => p.unit === unit)) {
    const author = poemAttribution(poem)
    const poemPage = poem.source === 'garden' ? gardenPages[unit] : unit === 4 ? 41 : 83
    add({ key: 'poem:' + poem.id, section: poem.source === 'garden' ? '日积月累 · 古诗词' : '古诗词',
      label: '《' + poem.title + '》', detail: [author + (poem.requiresRecite ? ' · 需背诵' : ''), ...poem.lines].join('\n'),
      lesson: poem.source === 'garden' ? '语文园地' : titles.get('u' + unit + '-l' + poem.lesson),
      sources: [poem.source === 'garden' ? '园地日积月累' : '课内古诗词',
        ...(book === 'g2a' ? [platform(poemPage) + (poem.source === 'garden' ? '' : ' · 背诵要求')] : []),
        ...(poem.requiresRecite ? ['需背诵'] : [])],
      blocked: !poem.lines.length ? '诗文缺失' : undefined })
  }
  const accumulation: AccumulationUnit[] = data.ACCUMULATION
  for (const block of accumulation.filter(b => b.unit === unit)) {
    const lk = block.lessonKey ?? 'u' + unit + '-garden'
    for (const item of block.items) {
      const label = item.text + (item.answer ? '——' + item.answer : '')
      const key = textKey(lk, label)
      const prev = rows.get(key)
      const row: SummaryItem = { key, label, section: block.lessonKey ? '课后积累' : '日积月累',
        lesson: block.lessonTitle ?? titles.get(lk), detail: item.source,
        sources: [...new Set([...(prev?.sources ?? []), book === 'g2a' ? platform(recallPages[lk] ?? gardenPages[unit]) : '本册积累'])] }
      if (prev) {
        includeIn(row, prev.section)
        for (const s of prev.alsoIn ?? []) includeIn(row, s)
      }
      if (book === 'g2a' && unit === 2 && !block.lessonKey) row.detail = '《数九歌》'
      rows.set(key, row)
    }
  }
  for (const rule of data.STROKE_RULES.filter(r => r.unit === unit)) {
    add({ key: 'rule:u' + unit + ':' + rule.rule, label: rule.rule, section: '书写提示', detail: rule.examples.join('、'), sources: ['本册书写提示'] })
  }
  if (book === 'g2a') {
    garden[unit].forEach(([page, lesson, label], index) => add({
      key: 'garden:u' + unit + ':' + index, label, lesson, section: '语文园地与拓展', sources: [platform(page)],
    }))
    mergeSheet(rows, pages, unit)
  } else {
    for (const [key, label] of titles) {
      if (key.endsWith('-happy-reading')) add({ key: 'reading:' + key, section: '快乐读书吧', label, sources: ['本册目录'] })
    }
  }
  const items = [...rows.values()]
  // An omission has no existing row to flag. Keep a separate, review-only inventory decision.
  const scopes = [...titles].map(([key, title]) => {
    const count = (track: string) => items.filter(r => r.section !== '教材版次补充' && r.key.startsWith(track + ':' + key + ':')).length
    return key.endsWith('-happy-reading') ? title : title + ' · 认 ' + count('recognize') + ' · 写 ' + count('write')
  })
  if (book === 'g2a') {
    const pageNumbers = [...new Set(pages.map(p => p.page))]
    scopes.push('背记清单 第' + pageNumbers.join('、') + '页 · 听写 ' + dictationWords.size + ' 词')
    scopes.push('国家平台教材词语表 ' + primary.size + ' 词')
  }
  const expectedWords = [0, 36, 24, 31, 30, 30, 35, 25, 28]
  const expectedPages = [0, 1, 4, 7, 10, 15, 18, 22, 25, 28]
  const missing = book === 'g2a' && (
    dictationWords.size !== expectedWords[unit] ||
    primary.size !== expectedWords[unit] - (unit === 1 ? 2 : unit === 6 ? 1 : 0) ||
    Array.from({ length: expectedPages[unit + 1] - expectedPages[unit] }, (_, i) => expectedPages[unit] + i)
      .some(n => !pages.some(p => p.page === n)) ||
    meta.lessons.some(l => (!l.kind || l.kind === 'lesson') && !lessonGoals[textbookLessonKey(unit, l)])
  )
  const inventory: SummaryItem = {
    key: 'inventory:u' + unit, section: '整单元查漏', label: '逐课对照纸本，检查有没有漏项和错放的内容',
    detail: '如有遗漏，在这里记录页码、栏目和缺少的内容。已有条目有误，请在该条上单独标记需修订。',
    sources: scopes, blocked: missing ? '清单页码、听写数量、教材词数或课后要求不全' : undefined,
  }
  return { items, inventory, checks, dictationKeys, archived: archived.filter(row => !rows.has(row.key)), checklistWords: dictation?.items.length }
}

function mergeSheet(rows: Map<string, SummaryItem>, pages: SummaryPage[], unit: number) {
  const serial = new Map<string, number>()
  for (const page of pages) {
    const { section } = page
    if (['会认字', '会写字', '词语听写'].includes(section)) continue
    for (const label of page.items) {
      const sources = [sheetName(page.page) + ' · ' + section]
      const identical = [...rows.values()].filter(r => r.key.startsWith('text:') && r.label === label)
      if (identical.length === 1) {
        includeIn(identical[0], section)
        identical[0].sources.push(...sources)
        continue
      }
      if (section === '日积月累' || section === '课文背诵') {
        const matches = [...rows.values()].filter(r =>
          (r.key.startsWith('poem:') || r.key.startsWith('recite:') || ['日积月累', '课后积累'].includes(r.section)) &&
          (clean(label).includes(clean(r.label)) || (r.detail === '《数九歌》' && label.includes('数九歌'))))
        if (unit === 5 && label.startsWith('少年不知勤学苦')) {
          const chosen = [...rows.values()].find(r => r.label.startsWith('黑发不知勤学早'))
          if (chosen) {
            chosen.difference = '按国家平台教材采用此句。清单原文另作对照，不出题。'
            chosen.sources.push(sources[0] + ' · ' + label)
            continue
          }
        }
        if (matches.length) {
          for (const r of matches) {
            r.sources.push(sources[0] + ' · ' + label)
            const meaning = label.split('句意：')[1]
            if (meaning) r.detail = [r.detail, meaning].filter(Boolean).join('\n')
          }
          continue
        }
      }
      const prefix = 'pdf:' + page.page + ':' + section
      const next = (serial.get(prefix) ?? 0) + 1
      serial.set(prefix, next)
      const key = prefix + ':' + next
      if (section === '量词' && unit === 2 && label === '一（队）小朋友') {
        rows.set(key, { key, section, label, sources: [...sources, platform(16)],
          detail: '《场景歌》中的搭配是“一队‘红领巾’”。', difference: '清单为拓展搭配，课文用“红领巾”指代少先队员。' })
      } else {
        rows.set(key, { key, section: section === '日积月累' ? '积累主题' : section, label, sources })
      }
    }
  }
}
