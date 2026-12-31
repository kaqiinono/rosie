import { validWorkbookAnswer } from '@/lib/workbook-answer'
import { inkImage } from '@rosie/ui/handwriting-ocr'
import { supabase } from '@rosie/core'
import { assess, cells, hasCurrentReview, needsTranscription, resolveReading, rubric, values,
  type Answers, type Practice, type Review } from './practice'
import type { Sheet } from './sheets'
import { checkHanziInk, uncheckedInk } from './inkCheck'
import { drawPrintFixes } from './printFixes'

// 已改题面的分区下次主动批改时重新评阅，其他分区继续复用已有评语。
function reviewRubric(sheet: Sheet, index: number) {
  const q = sheet.questions[index]
  return sheet.readingPage || (q.region && q.printFixes) ? 3 : rubric
}

async function request(owner: string, payload: object, signal: AbortSignal) {
  const { data: { session } } = await supabase.auth.getSession()
  if (!session || session.user.id !== owner) throw new Error('unauthorized')
  const response = await fetch('/api/ai/workbook', {
    method: 'POST', cache: 'no-store', signal: AbortSignal.any([signal,AbortSignal.timeout(32_000)]),
    headers: { Authorization: 'Bearer ' + session.access_token, 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
  const data = await response.json()
  if (!response.ok) throw new Error(data?.error)
  return data
}

function toRead(sheet: Sheet, index: number, answers: Answers) {
  return cells(sheet.questions[index],index).filter(({key,given,field}) =>
    !given && field.kind !== 'choice' && field.kind !== 'pinyin' && needsTranscription(answers[key]))
}

export function needsReview(sheet: Sheet, i: number, state: Practice, allowUpload: boolean) {
  const q = sheet.questions[i]
  if (q.reviewOnly || q.selfOnly || hasCurrentReview(state.reviews[i], reviewRubric(sheet,i))) return false
  if (q.region) return allowUpload && assess(sheet,i,state.answers) === '待复核'
  if (sheet.readingPage && !allowUpload) return false
  return toRead(sheet,i,state.answers).length > 0 ||
    (!!q.languageTask && assess(sheet,i,state.answers) === '待复核')
}

// Freehand regions need spatial context. Only used after the separate opt-in in the formal reader.
async function regionImage(sheet: Sheet,index: number,state: Practice) {
  const [x,y,w,h] = sheet.questions[index].crop
  const page = new Image()
  page.src = sheet.image.src
  await page.decode()
  const canvas = document.createElement('canvas')
  const scale = Math.min(3,1500/w,1000/h)
  canvas.width = Math.round(w*scale)
  canvas.height = Math.round(h*scale)
  const ctx = canvas.getContext('2d')
  if (!ctx) throw Error('canvas')
  ctx.scale(scale,scale)
  ctx.drawImage(page,-x,-y,sheet.width,1010)
  drawPrintFixes(ctx,sheet.questions[index],sheet.questions[index].crop)
  ctx.strokeStyle = '#1743cd'
  ctx.lineWidth = 1.85
  ctx.lineCap = ctx.lineJoin = 'round'
  for (const line of state.answers[index+'-0-0']?.strokes ?? []) {
    ctx.beginPath()
    for (const p of line) ctx.lineTo(p.x*h/1000,p.y*h/1000)
    ctx.stroke()
  }
  return canvas.toDataURL('image/jpeg',0.85)
}

export async function reviewQuestion(owner: string, sheet: Sheet, index: number, state: Practice,
  allowUpload: boolean, signal: AbortSignal, previousFailure?: string) {
  const edits: Answers = {}
  let review: Review = {}
  await Promise.all(uncheckedInk(sheet,index,state).map(async cell => {
    edits[cell.key] = await checkHanziInk(sheet,cell,state.answers[cell.key])
  }))
  state = { ...state, answers: { ...state.answers, ...edits } }
  if (signal.aborted || !needsReview(sheet,index,state,allowUpload)) return { edits,review }
  if (previousFailure) return { edits, review: { error: previousFailure } }
  const region = sheet.questions[index].region
  const selected = region ? [] : toRead(sheet,index,state.answers)
  try {
    if (region) {
      const question = sheet.questions[index]
      const answer = question.sentenceBoard ? state.answers[index+'-0-0']?.text.trim() || undefined : undefined
      if (answer && !validWorkbookAnswer(answer, true)) throw new Error('invalid')
      const image = await regionImage(sheet,index,state)
      const { result,reason } = await request(owner,{
        action:'region',image,answer,pageKey:sheet.pageKey,regionIndex:question.regionIndex,
      },signal)
      return { edits,review: { result,reason,rubric: reviewRubric(sheet,index) } as Review }
    }
    if (selected.length) {
      const { readings } = await request(owner,{
        action: 'read', image: inkImage(selected.map(c => ({
          strokes: state.answers[c.key]?.strokes ?? [],
          aspect: c.field.kind === 'sentence' ? c.box[2]/c.box[3] : undefined,
        }))), types: selected.map(c => c.field.kind),
      },signal)
      if (!Array.isArray(readings) || readings.length !== selected.length) throw new Error('invalid_output')
      await Promise.all(selected.map(async (cell,i) => {
        const { key, field } = cell
        const a = state.answers[key]!
        const vision = readings[i] as string | null
        // 阅读填空中尚未认准的格子只补充候选，等学生确认后再判分。
        const confirm = sheet.readingPage && (field.kind === 'hanzi' || field.kind === 'digit') && !a.text.trim()
        const text = confirm ? '' : resolveReading({ ...a, vision })
        edits[key] = await checkHanziInk(sheet,cell,{ ...a, vision, text, visionFailed: false })
      }))
    }
    const answers = { ...state.answers, ...edits }
    const task = sheet.questions[index].languageTask
    if (task && assess(sheet,index,answers) === '待复核') {
      const answer = values(sheet,index,answers).join(' ')
      if (!validWorkbookAnswer(answer)) throw new Error('invalid')
      const { result,reason } = await request(owner,{ action: 'grade',task,answer },signal)
      review = { result,reason,rubric: reviewRubric(sheet,index) }
    }
  } catch (error) {
    for (const {key} of selected) {
      if (edits[key]?.vision === undefined) edits[key] = { ...state.answers[key]!, visionFailed: true }
    }
    const code = error instanceof Error ? error.message : ''
    review.error = code === 'daily_limit' ? '今日 AI 次数已用完' :
      code === 'unconfigured' ? '尚未配置智谱密钥' : code === 'unauthorized' ? '请重新登录' :
      code === 'invalid' ? '内容不适合自动批改' : code === 'busy' ? '免费模型繁忙' : 'AI 暂不可用'
  }
  return { edits,review }
}
