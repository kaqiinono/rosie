import { bookByPage, examPages, isTenPage, mathQuestions, mixedPages, pageByKey, progressKey, questionById } from '@rosie/workbook'
import { tenQuestions } from '@rosie/workbook/ten'
import { createAdminSupabase, getUserFromRequest } from '@/lib/api-auth'
import { entriesFor, mistakes, ready, selfField } from '@/components/workbook/math-grading'
import type { Practice } from '@/components/workbook-preview/practice'

// Only newly graded pages use this route. Drafts stay on the normal save path.
export async function POST(request: Request) {
  const user = await getUserFromRequest(request)
  if (!user) return new Response(null, {status:401})
  const body = await request.json().catch(() => null)
  const page = pageByKey.get(body?.page)
  const attempt: Practice = body?.attempt
  if (!page || bookByPage.get(page.key)?.subject !== '数学' || !Number.isSafeInteger(body.revision) ||
      !attempt?.checked || !attempt.reviews || !attempt.answers || !Array.isArray(body.indices) ||
      body.indices.length > 100) return new Response(null, {status:400})
  const db = createAdminSupabase()
  const flag = await db.from('workbook_moderation').select('status').eq('page_key',page.key).maybeSingle()
  if (flag.error || flag.data?.status === 'hold') return new Response(null, {status:flag.error ? 503 : 403})
  const mixed = mixedPages.includes(page)
  const questions = isTenPage(page.key) ? tenQuestions(page) : mathQuestions(page)
  const keys = new Set<string>()
  try {
    for (const index of body.indices) {
      if (!Number.isSafeInteger(index) || index < 0 || !attempt.checked[index]) continue
      if (examPages.includes(page) && !attempt.mathReview?.sealed) continue
      const review = attempt.reviews[index]
      if (!review || review.result !== '正确' || review.self || review.skipped || review.pending) continue
      const q = mixed ? questionById.get(attempt.mathReview?.ids?.[index] ?? '') : questions?.[index]
      if (!q || (mixed && q.source !== '变体')) continue
      const entries = entriesFor(q,attempt,index)
      if (selfField(q,entries[0]) || !ready(q,entries) || mistakes(q,entries).length) continue
      keys.add(q.id ?? page.key+':'+index)
    }
  } catch {
    return new Response(null, {status:400})
  }
  const { data, error } = await db.rpc('save_graded_math_page', {
    p_owner:user.id, p_page:progressKey(page.key), p_revision:body.revision,
    p_attempt:attempt, p_summary:body.summary, p_keys:[...keys],
  })
  return error ? new Response(null,{status:503}) : Response.json(data)
}
