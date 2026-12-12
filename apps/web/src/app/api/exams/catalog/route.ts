import { createAdminSupabase } from '@/lib/api-auth'
import { authorizeExamRequest, examFailure, examJson, examPageRequest } from '@/lib/exams/http'
import { listExamCatalog } from '@/lib/exams/repository'
import { readExamRounds } from '@/lib/exams/attemptProgress'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  try {
    const user = await authorizeExamRequest(request)
    const page = examPageRequest(request)
    const db = createAdminSupabase()
    const catalog = await listExamCatalog(db, page)
    const round = await readExamRounds(db, user.id, 'mock', catalog.items.filter(item => item.kind !== 'training_unit'))
    return examJson({ ...catalog, items: catalog.items.map(item => ({ ...item, progress: round(item)?.progress })) })
  } catch (error) {
    return examFailure(error)
  }
}
