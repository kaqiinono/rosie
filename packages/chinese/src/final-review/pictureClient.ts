import { capturePracticeGain } from '@rosie/rewards/practice-gains'
import { supabase } from '@rosie/core'
import { refreshChineseRewards } from '../utils/chineseRewards'
import type { PictureWork } from './picture-writing'

const messages: Record<string, string> = {
  unconfigured: 'AI 暂未配置，可以先保存作品。',
  daily_limit: '今天的 AI 次数已用完，可以先自己对照范文。',
  busy: 'AI 正忙，请稍后再试。',
  unavailable: 'AI 暂时不可用，请稍后再试。',
  invalid_output: 'AI 没有给出完整结果，请稍后再试。',
}

export function pictureRequest<T>(owner: string, body?: object, query = '') {
  return writingRequest<T>(owner, '/api/chinese/picture-writing' + query, body)
}

export function parentRequest<T>(owner: string, body: object) {
  return writingRequest<T>(owner, '/api/chinese/parent-reviews', body)
}

async function writingRequest<T>(owner: string, url: string, body?: object): Promise<T> {
  const { data, error } = await supabase.auth.getSession()
  if (error || !data.session || data.session.user.id !== owner) throw new Error('请重新登录后再试。')
  const receipt = body && 'action' in body && body.action === 'grade' && 'id' in body
    ? capturePracticeGain(owner,'chinese','parent') : undefined
  const response = await fetch(url, {
    method: body ? 'POST' : 'GET', cache: 'no-store',
    headers: { Authorization: 'Bearer ' + data.session.access_token, 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  }).catch(() => null)
  if (!response) throw new Error('网络连接失败，请保留作答并重试。')
  const dataOut = await response.json().catch(() => null)
  if (!response.ok || !dataOut) {
    const reason = dataOut?.error
    throw new Error(messages[reason] ?? (typeof reason === 'string' && /[\u4e00-\u9fff]/.test(reason)
      ? reason : '暂时无法处理作品，请稍后重试。'))
  }
  if (receipt && body && 'id' in body) {
    receipt('parent:'+body.id)
    refreshChineseRewards(owner)
  }
  return dataOut
}

export function reviewWork(owner: string, id: string) {
  return pictureRequest<PictureWork>(owner, { action: 'review', id })
}

export async function loadPhoto(owner: string, id: string) {
  const { data } = await supabase.auth.getSession()
  if (!data.session || data.session.user.id !== owner) throw new Error('请重新登录。')
  const response = await fetch('/api/chinese/picture-writing?photo=' + encodeURIComponent(id), {
    cache: 'no-store', headers: { Authorization: 'Bearer ' + data.session.access_token },
  })
  if (!response.ok) throw new Error('未能打开照片。')
  return URL.createObjectURL(await response.blob())
}

export async function preparePhoto(file: File) {
  if (!file.type.startsWith('image/') || file.size > 25 * 1024 * 1024) throw new Error('请选择 25 MB 以内的照片。')
  const url = URL.createObjectURL(file)
  try {
    const image = new Image()
    image.src = url
    await image.decode()
    const scale = Math.min(1, 2048 / Math.max(image.naturalWidth, image.naturalHeight))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale))
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale))
    const context = canvas.getContext('2d')
    if (!context) throw new Error()
    context.fillStyle = '#fff'
    context.fillRect(0, 0, canvas.width, canvas.height)
    context.drawImage(image, 0, 0, canvas.width, canvas.height)
    for (const quality of [0.88, 0.75, 0.6]) {
      const result = canvas.toDataURL('image/jpeg', quality)
      if (result.startsWith('data:image/jpeg;base64,') && result.length <= 2_000_023) return result
    }
  } catch {
    throw new Error('无法读取照片，请用相机重拍或选择 JPG、PNG 图片。')
  } finally {
    URL.revokeObjectURL(url)
  }
  throw new Error('照片太大，请靠近作文本，只拍正文。')
}
