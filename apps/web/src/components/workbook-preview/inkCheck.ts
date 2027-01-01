import { inspectOrderedInk, matchesInkStrokeCount, type InkInspection } from '@rosie/chinese'
import { cells, selfMarked, type Cell, type Entry, type Practice } from './practice'
import type { Question, Sheet } from './sheets'

// Keep alternatives aligned to the original field and character positions, including
// printed characters. Descriptions, free text and misaligned examples are not templates.
function referenceChars(q: Question, cell: Cell) {
  const field = q.fields.indexOf(cell.field)
  const targets = new Set<string>()
  for (const variant of q.reference.split(' / ')) {
    const parts = variant.split(' ')
    if (parts.length !== q.fields.length || parts.some((part,i) => Array.from(part).length !== q.fields[i].count)) continue
    const char = Array.from(parts[field] ?? '')[cell.offset]
    if (char && /^\p{Script=Han}$/u.test(char)) targets.add(char)
  }
  return targets
}

function eligible(sheet: Sheet, cell: Cell, entry?: Entry): entry is Entry {
  const q = sheet.questions[cell.question]
  return !sheet.readingPage && !q.region && !q.stroke && !q.reviewOnly && !q.selfOnly &&
    !cell.given && cell.field.kind === 'hanzi' && !cell.field.variableLength &&
    !!entry?.strokes.length && !entry.confirmed && !entry.reading
}

// Only give a target count when the position has a single, fixed reference.
// A different word can be correct in an open response.
function inconclusive(checks: InkInspection[], fixed: boolean): Entry['inkIssue'] {
  if (!checks.length || !checks.every(item => item.result === 'uncertain')) return
  const first = checks[0]
  if (!checks.every(item => item.reason === first.reason)) return
  if (first.reason === 'count' && !fixed) return { result:'uncertain', reason:'count' }
  return first
}

// A reference can verify a complete trace, never supply missing strokes or a menu option.
// Also check independently transcribed characters, since another word may be valid.
export async function checkHanziInk(sheet: Sheet, cell: Cell, entry?: Entry): Promise<Entry | undefined> {
  if (!eligible(sheet,cell,entry)) return entry
  const q = sheet.questions[cell.question]
  const chars = referenceChars(q,cell)
  // An isolated guess below the existing 0.60 cross-check threshold is only a menu
  // option. Don't suppress conflicts between independent readings or old unknown scores.
  const weakGuess = !entry.trace && !entry.word && !entry.vision && (entry.ocrScore ?? 1) < 0.60
  const evidence = [entry.trace,weakGuess ? '' : entry.ocr,entry.word,entry.vision].filter(Boolean)
  const targetCount = chars.size
  const fixed = !q.open && targetCount === 1 && !q.reference.includes(' / ')
  if (entry.text) chars.add(entry.text)
  const checks = await Promise.all(Array.from(chars, async char => ({
    char, check: await inspectOrderedInk(char, entry.strokes),
  })))
  const base = { ...entry, inkIssue: undefined }
  const matches = checks.filter(item => item.check.result === 'match')
  if (matches.length) {
    const char = matches[0].char
    if (matches.length > 1 || (entry.text && entry.text !== char) || evidence.some(value => value !== char)) {
      return { ...base, text:'', inkCheck:'conflict' }
    }
    return { ...base, text:char, inkCheck:'match' }
  }
  const order = checks.find(item => item.check.result === 'order')?.check
  if (order?.result === 'order') return { ...base, text:'', inkCheck:'order', inkIssue:order }
  const reference = inconclusive(checks.slice(0,targetCount).map(item => item.check),fixed)
  const written = checks.find(item => item.char === entry.text)?.check
  const issue = written?.result === 'uncertain' && ['missing','unavailable','tiny','incomplete'].includes(written.reason)
    ? written : reference
  if (entry.text && written?.result === 'uncertain' && (['count','unavailable','missing'].includes(written.reason) ||
      (written.reason === 'incomplete' && !await matchesInkStrokeCount(entry.text,entry.strokes.length)))) {
    return { ...base, text:'', inkCheck:'count', inkIssue:issue }
  }
  // If the template cannot distinguish the shape, a single OCR guess is insufficient.
  if (entry.text && evidence.filter(value => value === entry.text).length < 2) {
    return { ...base, text:'', inkCheck:'conflict', inkIssue:issue }
  }
  return { ...base, inkCheck:'unverified', inkIssue:entry.text ? undefined : issue }
}

// Keep hints factual. Neither the intended character nor a candidate becomes the answer.
export function inkHint(q: Question, cell: Cell, a?: Entry) {
  if (cell.given || q.reviewOnly || q.selfOnly || cell.field.kind !== 'hanzi' ||
      !a?.strokes.length || a.text.trim() || a.reading || a.confirmed) return
  const issue = a.inkIssue
  if (issue?.result === 'order') {
    if (issue.stroke !== issue.expectedStroke) {
      const detail = issue.reversed ? '方向也可能反了。' : '请核对顺序。'
      return `第 ${issue.stroke} 笔像是标准写法的第 ${issue.expectedStroke} 笔，${detail}`
    }
    return `第 ${issue.stroke} 笔可能写反了，请核对起笔方向。`
  }
  if (a.inkCheck === 'order') return '请核对笔顺和运笔方向。'
  const count = a.strokes.length
  const recorded = `记录到 ${count} 笔`
  switch (issue?.reason) {
    case 'tiny': return '字写得有点小，试着写大一些。'
    case 'incomplete': return '有一笔的轨迹没记全，请再写一次。'
    case 'missing': return '字库里缺少这个字的笔画资料，暂时无法核对。'
    case 'unavailable': return '笔画资料没加载成功，原稿已保留。'
    case 'count': {
      if (!q.open && issue.expectedCount) {
        const hint = count < issue.expectedCount ? '看看有没有漏笔或连笔。' : '看看有没有多写一笔或中途抬笔。'
        return `${recorded}，参考写法是 ${issue.expectedCount} 笔。${hint}`
      }
      if (q.languageTask?.startsWith('偏旁')) {
        return recorded + (cell.field === q.fields[0] ? '。请检查偏旁和原字有没有写在同一格。' : '。组词时每格写一个完整的字。')
      }
      return recorded + '，暂时没认出完整的字。'
    }
  }
  if (a.trace && a.ocr && a.trace !== a.ocr) return '按笔画和按字形认出的字不同。'
  if (a.vision && (a.trace || a.ocr || a.word) && a.vision !== (a.trace || a.ocr || a.word)) return '本机和在线认出的字不同。'
  if (a.word && (a.ocr || a.trace) && a.word !== (a.ocr || a.trace)) return '单看这个字和放进词里认出的结果不同。'
  if (a.visionFailed) return '在线识别没成功，原稿已保留。'
  if (issue?.reason === 'ambiguous') return '有些笔画很相似，暂时分不清。'
  if (issue?.reason === 'shape') return '有些笔画的形状或位置还没核对清楚。'
  if (a.inkCheck === 'count') return recorded + '，笔画数还没核对清楚。'
  if (a.inkCheck === 'conflict') return '认出的字和笔迹还对不上。'
  if (a.vision === null) return '在线识别也没认出这个字。'
  return (a.candidates?.length ?? 0) > 1 ? '有几个可能的字，还不能确定。' : recorded + '，暂时没认出这个字。'
}

// Saved ink may predate this check, or the student may have left before OCR finished.
// Re-evaluate it on explicit submission only, never on opening the workbook.
export function uncheckedInk(sheet: Sheet, index: number, state: Practice) {
  const review = state.reviews[index]
  if (review?.manualId || selfMarked(review) || review?.result) return []
  return cells(sheet.questions[index],index).filter(cell => {
    const entry = state.answers[cell.key]
    if (!eligible(sheet,cell,entry)) return false
    return !entry.inkCheck || (entry.inkIssue?.result === 'uncertain' && entry.inkIssue.reason === 'unavailable') ||
      (!entry.inkIssue && (entry.inkCheck === 'order' || entry.inkCheck === 'count'))
  })
}
