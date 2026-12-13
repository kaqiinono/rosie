import { supabase } from '@rosie/core'

export const kinds = { word: '好词', sentence: '好句', observation: '生活观察', reading: '阅读摘录' }
export type MaterialKind = keyof typeof kinds
type Entry = { kind: MaterialKind; excerpt: string; source: string; note: string }
export type Material = Entry & { id: string; created_at: string }
const table = 'english_writing_materials'

export async function materials(owner: string) {
  const result: Material[] = []
  const size = 200
  for (;;) {
    const { data, error } = await supabase.from(table)
      .select('id,kind,excerpt,source,note,created_at').eq('user_id', owner)
      .order('created_at', { ascending: false }).order('id')
      .range(result.length, result.length + size - 1).returns<Material[]>()
    if (error) throw error
    result.push(...data)
    if (data.length < size) return result
  }
}

export async function saveMaterial(owner: string, entry: Entry) {
  const { error } = await supabase.from(table).insert({ user_id: owner, ...entry })
  if (error && error.code !== '23505') throw error
  return error ? '已有这条素材' : '已存入素材本'
}

export async function removeMaterial(owner: string, id: string) {
  const { error } = await supabase.from(table).delete().eq('user_id', owner).eq('id', id)
  if (error) throw error
}

export async function saveExcerpt(owner: string, source: string, excerpt: string, term: string) {
  const text = excerpt.trim()
  const short = text.length > 500
  await saveMaterial(owner, {
    kind: 'reading', excerpt: short ? term : text, source: source.slice(0, 240),
    note: short || term === text ? '' : term.slice(0, 240),
  })
  return true
}
