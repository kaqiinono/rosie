import { inkImage } from '@rosie/ui/handwriting-ocr'
import { supabase } from '@rosie/core'
import { assess, cells, hasCurrentReview, rubric, values, type Answers, type Practice, type Review } from './practice'
import type { Sheet } from './sheets'

export type RecognitionMode = 'local' | 'smart' | 'compare'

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

function toRead(sheet: Sheet, index: number, answers: Answers, mode: RecognitionMode) {
  return cells(sheet.questions[index],index).filter(({key,given}) => {
    if (given) return false
    const a = answers[key]
    return a?.strokes.length && !a.confirmed && a.vision == null && (mode === 'compare' || !a.local)
  })
}

export function needsReview(sheet: Sheet, i: number, state: Practice, mode: RecognitionMode) {
  if (mode === 'local' || sheet.questions[i].reviewOnly) return false
  return toRead(sheet,i,state.answers,mode).length > 0 ||
    (sheet.questions[i].languageTask && !hasCurrentReview(state.reviews[i]) && assess(sheet,i,state.answers) === '待复核')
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
  mode: RecognitionMode, signal: AbortSignal) {
  const edits: Answers = {}
  let review: Review = {}
  if (sheet.questions[index].reviewOnly || sheet.questions[index].selfOnly) return { edits,review }
  const region = sheet.questions[index].region
  const selected = region ? [] : toRead(sheet,index,state.answers,mode)
  try {
    if (region) {
      const image = await regionImage(sheet,index,state)
      const { result,reason } = await request(owner,{
        action:'region',image,pageKey:sheet.pageKey,regionIndex:sheet.questions[index].regionIndex,
      },signal)
      return { edits,review: { result,reason,rubric } as Review }
    }
    if (selected.length) {
      const { readings } = await request(owner,{
        action: 'read', image: inkImage(selected.map(c => ({
          strokes: state.answers[c.key]?.strokes ?? [],
          aspect: c.field.kind === 'sentence' ? c.box[2]/c.box[3] : undefined,
        }))), types: selected.map(c => c.field.kind),
      },signal)
      if (!Array.isArray(readings) || readings.length !== selected.length) throw new Error('invalid_output')
      selected.forEach(({ key },i) => {
        const a = state.answers[key]!
        const vision = readings[i] as string | null
        // Disagreement needs a human choice. Never select by comparing against the answer key.
        const text = a.local && vision && a.local !== vision ? '' : a.local || vision || ''
        edits[key] = { ...a, vision, text, visionFailed: false }
      })
    }
    const answers = { ...state.answers, ...edits }
    const task = sheet.questions[index].languageTask
    if (task && assess(sheet,index,answers) === '待复核') {
      const answer = values(sheet,index,answers).join(' ')
      if (answer.length > 100 || /@|https?:|\d{6}/i.test(answer)) throw new Error('invalid')
      const { result,reason } = await request(owner,{ action: 'grade',task,answer },signal)
      review = { result,reason,rubric }
    }
  } catch (error) {
    for (const {key} of selected) {
      if (!edits[key]) edits[key] = { ...state.answers[key]!, visionFailed: true }
    }
    const code = error instanceof Error ? error.message : ''
    review.error = code === 'daily_limit' ? '今日 AI 次数已用完' :
      code === 'unconfigured' ? '尚未配置智谱密钥' : code === 'unauthorized' ? '请重新登录' :
      code === 'invalid' ? '内容不适合自动批改' : code === 'busy' ? '免费模型繁忙' : 'AI 暂不可用'
  }
  return { edits,review }
}
