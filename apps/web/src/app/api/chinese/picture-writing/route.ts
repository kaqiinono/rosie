import { randomUUID } from 'node:crypto'
import { writingStories, type PictureFeedback, type PictureWork } from '@rosie/chinese/picture-writing'
import { createAdminSupabase, lookupUserFromRequest } from '@/lib/api-auth'
import { reviewPicture, transcribePicture } from '@/lib/chinese-picture-writing'
import { deleteProjectMedia, fetchProjectMedia, storeProjectMedia } from '@/lib/project-media'

export const runtime = 'nodejs'
export const maxDuration = 60
export const dynamic = 'force-dynamic'

const bucket = 'chinese-picture-works'
const table = 'chinese_picture_works'
const headers = { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' }
const json = (data: unknown, status = 200) => Response.json(data, { headers, status })
const invalid = () => json({ error: '请检查题目、文字和照片后重试。' }, 400)
const notFound = () => json({ error: '没有找到这篇作品。' }, 404)
const photoPath = (owner: string, id: string) => owner + '/' + id + '.jpg'
type Row = {
  id: string
  story: string
  answer: string
  photo_id: string | null
  feedback: PictureFeedback | null
  created_at: string
}

function toWork(row: Row): PictureWork {
  return { id: row.id, story: row.story, answer: row.answer, hasPhoto: !!row.photo_id,
    feedback: row.feedback, createdAt: row.created_at }
}

async function readBody(request: Request): Promise<Record<string, unknown> | null> {
  const max = 2_100_000
  if (!request.body || Number(request.headers.get('content-length')) > max) return null
  const reader = request.body.getReader()
  const chunks: Uint8Array[] = []
  let size = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    size += value.length
    if (size > max) { await reader.cancel(); return null }
    chunks.push(value)
  }
  const data = JSON.parse(Buffer.concat(chunks).toString('utf8'))
  return data && typeof data === 'object' && !Array.isArray(data) ? data : null
}

// 相机和相册均先在设备上重绘成 JPEG。只接收受限尺寸的单张照片。
function photoBytes(value: unknown) {
  if (typeof value !== 'string' || !/^data:image\/jpeg;base64,\/9j\/[a-zA-Z0-9+/]+={0,2}$/.test(value)) return null
  const bytes = Buffer.from(value.slice(23), 'base64')
  if (bytes.length < 100 || bytes.length > 1_500_000 || bytes.readUInt16BE(bytes.length - 2) !== 0xffd9) return null
  for (let i = 2; i + 9 < bytes.length && bytes[i] === 0xff;) {
    const marker = bytes[i + 1]
    const length = bytes.readUInt16BE(i + 2)
    if (length < 2 || i + 2 + length > bytes.length) return null
    if (marker === 0xc0 || marker === 0xc2) {
      const h = bytes.readUInt16BE(i + 5), w = bytes.readUInt16BE(i + 7)
      return length >= 11 && w && h && Math.max(w, h) <= 2048 ? bytes : null
    }
    if (marker === 0xda) break
    i += 2 + length
  }
  return null
}

async function handle(request: Request) {
  try {
    const { user, unreachable } = await lookupUserFromRequest(request)
    if (!user) return json({ error: unreachable ? '暂时无法验证账号。' : '请重新登录。' }, unreachable ? 503 : 401)
    const owner = user.id
    const db = createAdminSupabase()
    const params = new URL(request.url).searchParams
    const get = request.method === 'GET'
    if (get && !params.has('photo')) {
      const offset = Number(params.get('offset') ?? 0)
      if (!Number.isSafeInteger(offset) || offset < 0) return invalid()
      const { data, error } = await db.from(table).select('*').eq('user_id', owner)
        .order('created_at', { ascending: false }).order('id', { ascending: false }).range(offset, offset + 10)
      if (error) throw error
      const works = data.slice(0, 10).map(toWork)
      if (!works.length) return json({ works, more: false })
      const sent = await db.from('chinese_parent_reviews').select('id').eq('user_id', owner).in('id', works.map(work => work.id))
      if (sent.error) throw sent.error
      const ids = new Set(sent.data.map(row => row.id))
      return json({ works: works.map(work => ({ ...work, sentToParent: ids.has(work.id) })), more: data.length > 10 })
    }
    const body: Record<string, unknown> | null = get ? { action: 'photo', id: params.get('photo') }
      : await readBody(request).catch(() => null)
    if (!body) return invalid()
    const { id, action, image, answer } = body
    if (action === 'transcribe') {
      if (typeof image !== 'string' || !photoBytes(image)) return invalid()
      return await transcribePicture(owner, image, request.signal)
    }
    if (typeof id !== 'string' || !/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/.test(id)) return invalid()
    const owned = () => db.from(table).select('*').eq('user_id', owner).eq('id', id).maybeSingle()
    const { data: work, error } = await owned()
    if (error) throw error
    if (action === 'save') {
      const story = writingStories.find(s => s.slug === body.story)
      const bytes = image ? photoBytes(image) : null
      if (!story || typeof answer !== 'string' || answer.length > 1600 || (!answer.trim() && !bytes) || (image && !bytes)) return invalid()
      if (work) {
        if (work.story !== story.slug || work.answer !== answer || !!work.photo_id !== !!bytes) {
          return json({ error: '作品已变更，请重新编辑后保存。' }, 409)
        }
        return json(toWork(work))
      }
      const photoId = bytes ? randomUUID() : null
      if (photoId && bytes) await storeProjectMedia(bucket, photoPath(owner, photoId), bytes)
      const saved = await db.from(table).insert({ user_id: owner, id, story: story.slug, answer, photo_id: photoId })
        .select('*').single()
      if (!saved.error) return json(toWork(saved.data))
      // 请求重试时保留已提交的照片，只回收本次未被引用的副本。
      const existing = await owned()
      if (!existing.error && photoId && existing.data?.photo_id !== photoId) {
        await deleteProjectMedia(bucket, photoPath(owner, photoId))
      }
      if (existing.data) return json(toWork(existing.data))
      throw saved.error
    }
    if (!work) return notFound()
    if (action === 'photo' && work.photo_id) {
      const photo = await fetchProjectMedia(bucket, photoPath(owner, work.photo_id), null, request.signal)
      if (!photo?.ok) return notFound()
      return new Response(photo.body, { headers: { ...headers, 'Content-Type': 'image/jpeg' } })
    }
    if (action === 'delete') {
      const linked = await db.from('chinese_parent_reviews').select('id').eq('user_id', owner).eq('work_id', id).limit(1)
      if (linked.error) throw linked.error
      if (linked.data.length) return json({ error: '家长批改记录正在使用这份原稿，已保留作品。' }, 409)
      if (work.photo_id) await deleteProjectMedia(bucket, photoPath(owner, work.photo_id))
      const removed = await db.from(table).delete().eq('user_id', owner).eq('id', id)
      if (removed.error) throw removed.error
      return json({ deleted: true })
    }
    if (action === 'review') {
      if (work.feedback) return json(toWork(work))
      const story = writingStories.find(item => item.slug === work.story)
      if (!story || !work.answer.trim() || work.answer.includes('□')) return invalid()
      const response = await reviewPicture(owner, story, work.answer, request.signal)
      if (!response.ok) return response
      const feedback: PictureFeedback = await response.json()
      const saved = await db.from(table).update({ feedback }).eq('user_id', owner).eq('id', id)
        .is('feedback', null).select('*').maybeSingle()
      if (saved.error) throw saved.error
      const result = saved.data ?? (await owned()).data
      return result ? json(toWork(result)) : notFound()
    }
    return invalid()
  } catch {
    return json({ error: '作品服务暂时不可用，请稍后重试。' }, 503)
  }
}

export { handle as GET, handle as POST }
