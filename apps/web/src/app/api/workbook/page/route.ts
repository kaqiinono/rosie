import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { pageByKey } from '@rosie/workbook'
import { createAdminSupabase, getUserFromRequest } from '@/lib/api-auth'

export async function GET(request: Request) {
  const user = await getUserFromRequest(request)
  if (!user) return new Response(null,{ status: 401 })
  const params = new URL(request.url).searchParams
  const page = pageByKey.get(params.get('page') ?? '')
  const ref = params.get('ref')
  const file = ref === null ? page?.image : page?.refs[Number(ref)]
  if (!page || !file || !/^[a-z0-9-]+\.jpg$/.test(file)) return new Response(null,{status:404})
  if (user.app_metadata.role !== 'admin') {
    const {data,error} = await createAdminSupabase().from('workbook_moderation').select('status').eq('page_key',page.key).maybeSingle()
    if (error || data?.status === 'hold') return new Response(null,{status:error ? 503 : 403})
  }
  const bytes = await readFile(path.join(process.cwd(),'workbook-library',file))
  return new Response(new Uint8Array(bytes),{headers:{'Content-Type':'image/jpeg','Cache-Control':'private, no-store'}})
}
