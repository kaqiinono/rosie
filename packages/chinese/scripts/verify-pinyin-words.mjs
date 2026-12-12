import { readFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { createJiti } from 'jiti'

const jiti = createJiti(import.meta.url, { fsCache: false })
const { alignWordPinyin } = await jiti.import('../src/utils/chinese-word-pinyin.ts')
const { readingPhrases } = await jiti.import('../src/utils/chinese-character-reading.ts')
const { getBookPinyinWriteWords } = await jiti.import('../src/utils/chinese-book-content.ts')
const { corrections, readings, pending, excludedDictation } = JSON.parse(await readFile(new URL('./pinyin-word-readings.json', import.meta.url), 'utf8'))
const targets = JSON.parse(await readFile(new URL('../src/utils/chinese-phrase-readings.json', import.meta.url), 'utf8'))
const errors = []
const normalize = value => value.trim().normalize('NFC').toLowerCase().split(/\s+/).join(' ')

// Compare independent inventories, including omissions in either direction.
async function checkUnitSources(data) {
  const { firstUnits } = await jiti.import('../src/utils/g2a/summary-first.ts')
  const { lastUnits } = await jiti.import('../src/utils/g2a/summary-last.ts')
  const { appendix, garden, platformReadings } = await jiti.import('../src/utils/g2a/summary-textbook.ts')
  const { lessonGoals } = await jiti.import('../src/utils/g2a/summary-lesson-goals.ts')
  const sheets = { ...firstUnits, ...lastUnits }
  // 背记清单保留原页差异，教学字位仍须逐课匹配附录。
  const sheetOnly = new Set(['1/write/办', '1/write/更', '2/write/虽', '3/recognize/撒'])
  const active = new Set(getBookPinyinWriteWords('g2a')
    .filter(w => w.source === 'teacher' || w.source === 'textbook')
    .map(w => `${w.lessonKey}/${w.word}`))
  const starts = [1, 4, 7, 10, 15, 18, 22, 25, 28]
  const counts = [36, 24, 31, 30, 30, 35, 25, 28]
  const supplements = { 1: ['身子', '长大'], 6: ['更加'] }
  const teacherMissing = { 1: supplements[1], 5: ['当作', '前面', '面对面', '出去', '过冬', '知道', '明天', '出来'], 6: supplements[6] }
  for (let u = 1; u <= 8; u++) {
    const blocks = sheets[u] ?? []
    const label = '二上第' + u + '单元'
    for (let n = starts[u - 1]; n < starts[u]; n++) {
      if (!blocks.some(b => b.page === n)) errors.push(label + ' 缺少清单第' + n + '页')
    }
    if (blocks.some(b => b.page < starts[u - 1] || b.page >= starts[u] || !b.items.length)) errors.push(label + ' 有跨单元或空白栏目')
    const groups = data.LESSON_CHARS.filter(g => g.unit === u)
    const lessons = Object.entries(appendix).filter(([key]) => key.startsWith(`u${u}-`))
    for (const [key, [recognize, write, words]] of lessons) {
      const matches = groups.filter(g => g.lessonKey === key)
      if (matches.length !== 1 || matches[0].recognize.join('') !== recognize || matches[0].write.join('') !== write) {
        errors.push(`${label} ${key} 认写字位或顺序与教材附录不符`)
      }
      for (const word of words?.split(' ') ?? []) {
        if (!active.has(`${key}/${word}`)) errors.push(`${label} ${key} 缺少教材词 ${word}`)
      }
    }
    if (!garden[u]?.length) errors.push(label + ' 缺少语文园地')
    for (const g of groups) {
      if (!appendix[g.lessonKey] || (g.lesson > 0 && !lessonGoals[g.lessonKey]?.[1]?.length)) {
        errors.push(label + ' 缺少附录或课后要求 ' + g.lessonKey)
      }
    }
    for (const block of blocks.filter(b => ['会认字', '会写字'].includes(b.section))) {
      const track = block.section === '会认字' ? 'recognize' : 'write'
      for (const entry of block.items) {
        const [char, sound, phrase] = entry.split('|')
        if (char.length !== 1 || !phrase?.includes(char) ||
            (!groups.some(g => g[track].includes(char)) && !sheetOnly.has(`${u}/${track}/${char}`)) ||
            (track === 'recognize' && !alignWordPinyin(char, sound))) {
          errors.push(label + ' 清单第' + block.page + '页请核对加点字 ' + entry)
        }
      }
    }
    const printed = blocks.filter(b => b.section === '词语听写').flatMap(b => b.items)
    const platform = lessons.flatMap(([, row]) => row[2]?.split(' ') ?? [])
    const teacher = data.PINYIN_WRITE_WORDS_TEACHER.filter(w => w.unit === u).map(w => w.word)
    const sorted = words => [...words].sort().join('/')
    if (printed.length !== counts[u - 1] || new Set(printed).size !== printed.length ||
        sorted(printed) !== sorted([...platform, ...(supplements[u] ?? [])]) ||
        sorted([...printed, ...(u === 6 ? ['没有'] : [])]) !== sorted([...teacher, ...(teacherMissing[u] ?? [])])) {
      errors.push(label + ' 听写、老师词表或国家平台词语表出现新差异，请逐词回查原页')
    }
  }
  const first = sheets[1]?.find(b => b.section === '会认字')
  if (!first?.items.includes('肚|dù|肚子') || platformReadings['recognize:u8-l23:冲'] !== 'chòng') {
    errors.push('二上清单第1页“肚子”或教材第112页“冲着瀑布喊道”的目标音有误')
  }
}

// 固定在核查前的已发布版本，只识别沿用的旧记录。新增、换来源、换课或改读音都需要单独依据。
const { fingerprints } = JSON.parse(await readFile(new URL('./legacy-pinyin-word-fingerprints.json', import.meta.url), 'utf8'))
function isLegacyReading(source, scope, word, pinyin) {
  const entry = [source === '老师' ? 'teacher' : 'base', scope, word, normalize(pinyin)].join('/')
  const digest = createHash('sha256').update(entry).digest('hex').slice(0, 24)
  return fingerprints[scope]?.includes(digest) ?? false
}

// 字卡例词仅在目标字能按位置唯一确定时才可提供单音判分依据。
for (const [char, examples] of Object.entries(targets)) {
  for (const [word, reading] of Object.entries(examples)) {
    if (word.length < 2 || !word.includes(char) || word.indexOf(char) !== word.lastIndexOf(char) || !alignWordPinyin(char, reading)) {
      errors.push(`字卡目标音 ${char}/${word}/${reading} 没有唯一对应的字位或有效音节`)
    }
  }
}

for (const book of process.argv.slice(2)) {
  if (!/^g\d+[ab]$/.test(book)) throw new Error(`无效册别 ${book}`)
  const data = await jiti.import(`../src/utils/${book}/index.ts`)
  if (book === 'g2a') await checkUnitSources(data)
  const groups = new Map(data.LESSON_CHARS.map(row => [row.lessonKey, row]))
  for (const group of groups.values()) {
    for (const track of ['recognize', 'write']) {
      for (const [index, char] of group[track].entries()) {
        const syllable = group[track + 'Pinyin'][index]
        if (!syllable || !alignWordPinyin(char, syllable)) errors.push(`${book}/${group.lessonKey}/${track}/${char} 缺少有效课内音`)
      }
    }
  }
  const rowsByKey = new Map()
  const live = new Map()
  for (const row of getBookPinyinWriteWords(book)) {
    const key = `${row.lessonKey}/${row.word}`
    if (live.has(key)) errors.push(`${book}/${key} 合并后重复`)
    live.set(key, row)
  }
  for (const [source, rows] of [['基础', data.PINYIN_WRITE_WORDS], ['老师', data.PINYIN_WRITE_WORDS_TEACHER ?? []]]) {
    const seen = new Set()
    for (const row of rows) {
      const { lessonKey, word, pinyin } = row
      const key = `${lessonKey}/${word}`
      const label = `${book}/${key} ${source}词表`
      if (typeof word !== 'string' || typeof pinyin !== 'string' || !word || !pinyin.trim()) {
        errors.push(`${label} 词形或整词音缺失`)
        continue
      }
      const group = groups.get(lessonKey)
      if (!group || group.lessonTitle !== row.lessonTitle || group.unit !== row.unit) errors.push(`${label} 课名或单元与目录不符`)
      if ((source === '老师') !== (row.source === 'teacher')) errors.push(`${label} 来源标记不符`)
      if (seen.has(key)) errors.push(`${label} 同一来源重复录入`)
      seen.add(key)
      if (![...word].every(char => /^\p{Script=Han}$/u.test(char)) || word.length < 2 || !alignWordPinyin(word, pinyin)) {
        errors.push(`${label} 词形或字音不能对齐：${pinyin}`)
      }
      const scope = `${book}/${lessonKey}`
      if (excludedDictation[scope]?.[word]) errors.push(`${label} 已移出听写，请勿重新录入`)
      if (corrections[scope]?.[word]) errors.push(`${label} 仍有旧词形，应为 ${corrections[scope][word]}`)
      const expected = readings[scope]?.[word]
      if (!expected && !row.pendingReview && !isLegacyReading(source, scope, word, pinyin)) {
        errors.push(`${label} 新录、改音或改课的词缺少本课核音依据，请登记依据或保留待核`)
      }
      if (expected && normalize(pinyin) !== normalize(expected)) errors.push(`${label} 标 ${pinyin}，本课词境依据为 ${expected}`)
      if (Boolean(pending[scope]?.[word]) !== Boolean(row.pendingReview)) errors.push(`${label} 待核登记与词表标记不一致`)
      const siblings = rowsByKey.get(key) ?? []
      siblings.push(row)
      rowsByKey.set(key, siblings)
    }
  }
  for (const [key, rows] of rowsByKey) {
    const answer = live.get(key)
    live.delete(key)
    if (rows.some(row => row.pendingReview)) {
      if (answer) errors.push(`${book}/${key} 待核词进入练习`)
      continue
    }
    if (new Set(rows.map(row => normalize(row.pinyin))).size !== 1) {
      errors.push(`${book}/${key} 同课基础与老师读音冲突，需依原题核定或标为待核`)
      continue
    }
    const preferred = rows.at(-1)
    if (!answer || normalize(answer.pinyin) !== normalize(preferred.pinyin) || answer.source !== preferred.source) {
      errors.push(`${book}/${key} 合并后缺词、错音或来源标记不符`)
    }
  }
  for (const key of live.keys()) errors.push(`${book}/${key} 合并结果缺少来源记录`)
  for (const [scope, entries] of [...Object.entries(readings), ...Object.entries(pending)]) {
    if (!scope.startsWith(`${book}/`)) continue
    for (const word of Object.keys(entries)) {
      if (!rowsByKey.has(`${scope.slice(book.length + 1)}/${word}`)) errors.push(`${scope}/${word} 依据未对应任何词条`)
    }
  }
  for (const [scope, entries] of Object.entries(readings)) {
    if (!scope.startsWith(`${book}/`)) continue
    for (const [word, pinyin] of Object.entries(entries)) {
      if (pending[scope]?.[word]) continue
      const slots = alignWordPinyin(word, pinyin)
      if (!slots) {
        errors.push(`${scope}/${word} 核准整词音不能对应字位：${pinyin}`)
        continue
      }
      for (const [index, char] of [...word].entries()) {
        if (!slots[index] || word.indexOf(char) !== word.lastIndexOf(char)) continue
        const accepted = readingPhrases(char, slots[index], [], [{ word, pinyin }])
        if (!accepted.includes(word)) errors.push(`${scope}/${word} 字位 ${index + 1}「${char}」的例词与整词核准音 ${slots[index]} 冲突`)
      }
    }
  }
}
for (const error of errors) console.error(error)
process.exitCode = errors.length ? 1 : 0
