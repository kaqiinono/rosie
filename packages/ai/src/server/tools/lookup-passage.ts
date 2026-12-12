import { projectMediaUrl } from '@rosie/core/project-media-url'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { KnowledgeSearchHit, AgentBlock, LinkManifestEntry } from '../../types'

/** A named textbook passage has a stable catalog ID. Its title may never occur in its body. */
export async function lookupCatalogPassage(
  supabase: SupabaseClient,
  entry: LinkManifestEntry,
): Promise<KnowledgeSearchHit[]> {
  const { data, error } = await supabase
    .from('knowledge_chunks')
    .select('id, document_id, subject, content, metadata, knowledge_documents!inner(source_ref)')
    .eq('knowledge_documents.source_ref', entry.sourceRef)
    .eq('knowledge_documents.source_type', 'catalog_sync')
    .order('chunk_index')
    .limit(6)
  if (error) throw error
  return (data ?? []).map((row) => ({
    chunkId: row.id,
    documentId: row.document_id,
    subject: row.subject,
    content: row.content,
    metadata: { ...row.metadata, sourceRef: entry.sourceRef, title: entry.title },
    similarity: 1,
  }))
}

export function resolveMathProblemId(hit: KnowledgeSearchHit): string {
  const sourceRef =
    typeof hit.metadata.sourceRef === 'string' ? hit.metadata.sourceRef : undefined
  const sourceProblemId = sourceRef?.startsWith('math:problem:')
    ? sourceRef.slice('math:problem:'.length)
    : undefined
  const metadataProblemId =
    typeof hit.metadata.problemId === 'string' ? hit.metadata.problemId : undefined
  const rawProblemId = metadataProblemId ?? sourceProblemId

  if (rawProblemId) {
    const unwrapped = rawProblemId.startsWith('math:problem:')
      ? rawProblemId.slice('math:problem:'.length)
      : rawProblemId
    const lessonId = typeof hit.metadata.lessonId === 'string' ? hit.metadata.lessonId : undefined
    if (lessonId && !unwrapped.includes('-')) return `${lessonId}-${unwrapped}`
    return unwrapped
  }

  return sourceRef ?? `document:${hit.documentId}`
}

export function buildPassageBlockFromHit(hit: KnowledgeSearchHit): AgentBlock | null {
  const sourceRef =
    typeof hit.metadata.sourceRef === 'string'
      ? hit.metadata.sourceRef
      : `document:${hit.documentId}`

  const title = typeof hit.metadata.title === 'string' ? hit.metadata.title : '课文节选'

  const bookSlug = typeof hit.metadata.bookSlug === 'string' ? hit.metadata.bookSlug : undefined
  const lessonKey = typeof hit.metadata.lessonKey === 'string' ? hit.metadata.lessonKey : undefined
  const passageKey =
    typeof hit.metadata.passageKey === 'string' ? hit.metadata.passageKey : undefined
  const stage = typeof hit.metadata.stage === 'string' ? hit.metadata.stage : undefined
  const unit = typeof hit.metadata.unit === 'string' ? hit.metadata.unit : undefined
  const lesson = typeof hit.metadata.lesson === 'string' ? hit.metadata.lesson : undefined

  const paragraphs = hit.content
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean)

  if (paragraphs.length === 0) return null

  return {
    type: 'passage_excerpt',
    sourceRef,
    title,
    subject: hit.subject,
    bookSlug,
    lessonKey,
    passageKey,
    stage,
    unit,
    lesson,
    paragraphs: paragraphs.slice(0, 3),
  }
}

export function buildPoemReciteBlockFromHit(hit: KnowledgeSearchHit): AgentBlock | null {
  const sourceRef =
    typeof hit.metadata.sourceRef === 'string'
      ? hit.metadata.sourceRef
      : `document:${hit.documentId}`
  const bookSlug = typeof hit.metadata.bookSlug === 'string' ? hit.metadata.bookSlug : undefined
  const poemId = typeof hit.metadata.poemId === 'string' ? hit.metadata.poemId : undefined
  if (!bookSlug || !poemId) return null
  return {
    type: 'poem_recite',
    sourceRef,
    bookSlug,
    poemId,
    title: typeof hit.metadata.title === 'string' ? hit.metadata.title : '古诗背诵',
  }
}

async function resolveAnalysisImageUrl(
  supabase: SupabaseClient,
  hit: KnowledgeSearchHit,
  problemId: string,
): Promise<string | undefined> {
  const staticUrl =
    typeof hit.metadata.analysisImg === 'string' ? hit.metadata.analysisImg : undefined
  const { data, error } = await supabase
    .from('math_problem_images')
    .select('storage_path')
    .eq('problem_id', problemId)
    .eq('image_kind', 'analysis')
    .maybeSingle()
  if (error || !data?.storage_path) return staticUrl
  return projectMediaUrl('math', data.storage_path)
}

export async function buildMathSolutionFromHit(
  supabase: SupabaseClient,
  hit: KnowledgeSearchHit,
): Promise<AgentBlock | null> {
  const sourceRef =
    typeof hit.metadata.sourceRef === 'string'
      ? hit.metadata.sourceRef
      : `document:${hit.documentId}`

  const problemId = resolveMathProblemId(hit)

  const title = typeof hit.metadata.title === 'string' ? hit.metadata.title : '数学题解'

  const metadataAnalysis = Array.isArray(hit.metadata.analysis)
    ? hit.metadata.analysis.filter((item): item is string => typeof item === 'string')
    : []
  const steps =
    metadataAnalysis.length > 0
      ? metadataAnalysis
      : hit.content
          .split(/\n+/)
          .map((line) => line.trim().match(/^(?:步骤\d+|解析)[:：]\s*(.+)$/)?.[1])
          .filter((line): line is string => Boolean(line))
          .slice(0, 8)

  const fallbackSteps =
    steps.length > 0
      ? steps
      : hit.content
          .split(/\n+/)
          .map((s) => s.trim())
          .filter(Boolean)
          .slice(0, 6)

  if (fallbackSteps.length === 0) return null
  const analysisImageUrl = await resolveAnalysisImageUrl(supabase, hit, problemId)
  const finalAnswer =
    typeof hit.metadata.finalAnswer === 'string' ? hit.metadata.finalAnswer : undefined

  return {
    type: 'math_solution',
    sourceRef,
    problemId,
    title,
    steps: fallbackSteps,
    finalAnswer,
    analysisImageUrl,
    fromCatalog: true,
  }
}

export function buildMathProblemBlockFromHit(hit: KnowledgeSearchHit): AgentBlock | null {
  const sourceRef =
    typeof hit.metadata.sourceRef === 'string'
      ? hit.metadata.sourceRef
      : `document:${hit.documentId}`
  const problemId = resolveMathProblemId(hit)
  if (problemId.startsWith('document:')) return null
  return {
    type: 'math_problem',
    sourceRef,
    problemId,
    title: typeof hit.metadata.title === 'string' ? hit.metadata.title : '数学练习',
  }
}
