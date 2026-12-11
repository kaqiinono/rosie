import { GRADE_LABEL } from '@rosie/math-kit/utils/lesson-grade'
import { generateExtraPracticeSections } from '@/lib/math-extra-practice/generate'
import { EXTRA_PRACTICE_HISTORY_PAGE } from '@/lib/math-extra-practice/model'
import {
  EXTRA_PAPER_COLUMNS, EXTRA_PAPERS_TABLE, EXTRA_SUMMARY_COLUMNS, extraJson, extraRequestUser,
  gradeExtraPaper, parseExtraCreate, parseExtraProgress, readExtraPaper, readExtraSummary, validExtraQuestionAnswers, validPaperId,
  type ExtraPaperRow, type ExtraSummaryRow,
} from '@/lib/math-extra-practice/server'
import type { SupabaseClient } from '@supabase/supabase-js'

export const dynamic = 'force-dynamic'

function readOwnPaper(db: SupabaseClient, userId: string, id: string) {
  return db.from(EXTRA_PAPERS_TABLE).select(EXTRA_PAPER_COLUMNS).eq('id', id).eq('user_id', userId).maybeSingle<ExtraPaperRow>()
}

export async function GET(request: Request) {
  const scope = await extraRequestUser(request)
  if (scope.response) return scope.response
  const { db, user } = scope
  const { searchParams } = new URL(request.url)
  const id = searchParams.get('id')
  if (id !== null) {
    if (!validPaperId(id)) return extraJson({ error: '试卷编号无效。' }, 400)
    const { data, error } = await readOwnPaper(db, user.id, id)
    if (error) return extraJson({ error: '试卷读取失败，请重试。' }, 500)
    return data ? extraJson(readExtraPaper(data)) : extraJson({ error: '没有找到这份课外题。' }, 404)
  }
  const offsetParam = searchParams.get('offset') ?? '0'
  if (!/^\d{1,8}$/.test(offsetParam)) return extraJson({ error: '列表页码无效。' }, 400)
  const offset = Number(offsetParam)
  const { data, error } = await db.from(EXTRA_PAPERS_TABLE).select(EXTRA_SUMMARY_COLUMNS).eq('user_id', user.id)
    .order('created_at', { ascending: false }).order('id').range(offset, offset + EXTRA_PRACTICE_HISTORY_PAGE).returns<ExtraSummaryRow[]>()
  if (error) return extraJson({ error: '试卷列表读取失败，请重试。' }, 500)
  return extraJson({ papers: data.slice(0, EXTRA_PRACTICE_HISTORY_PAGE).map(readExtraSummary), hasMore: data.length > EXTRA_PRACTICE_HISTORY_PAGE })
}

export async function POST(request: Request) {
  const scope = await extraRequestUser(request)
  if (scope.response) return scope.response
  const input = parseExtraCreate(await request.json().catch(() => null))
  if (!input) return extraJson({ error: '组卷设置无效，请重新选择。' }, 400)
  const { db, user } = scope
  const existing = await readOwnPaper(db, user.id, input.id)
  if (existing.error) return extraJson({ error: '试卷读取失败，请重试。' }, 500)
  if (existing.data) return extraJson(readExtraPaper(existing.data))

  let sections
  try {
    sections = await generateExtraPracticeSections(input.mode, input.lessons)
  } catch (error) {
    return extraJson({ error: error instanceof Error ? error.message : '组卷失败，请重试。' }, 400)
  }
  const names = sections.map(section => `${GRADE_LABEL[section.grade ?? 2]}第 ${section.seq} 讲`)
  const title = sections.length === 1 ? `课外题 · ${names[0]} ${sections[0].title}` : `课外题 · ${names.join('、')}`
  const questionCount = sections.reduce((total, section) => total + section.questions.length, 0)
  const saved = await db.from(EXTRA_PAPERS_TABLE).insert({ id: input.id, user_id: user.id, title, sections, question_count: questionCount })
    .select(EXTRA_PAPER_COLUMNS).single<ExtraPaperRow>()
  if (!saved.error) return extraJson(readExtraPaper(saved.data), 201)
  if (saved.error.code === '23505') {
    const winner = await readOwnPaper(db, user.id, input.id)
    if (winner.data) return extraJson(readExtraPaper(winner.data))
  }
  return extraJson({ error: '课外题保存失败，请重试。' }, 500)
}

export async function PATCH(request: Request) {
  const scope = await extraRequestUser(request)
  if (scope.response) return scope.response
  const input = parseExtraProgress(await request.json().catch(() => null))
  if (!input) return extraJson({ error: '答题记录格式无效。' }, 400)
  const { db, user } = scope
  const current = await readOwnPaper(db, user.id, input.id)
  if (current.error) return extraJson({ error: '试卷读取失败，请重试。' }, 500)
  if (!current.data) return extraJson({ error: '没有找到这份课外题。' }, 404)
  const paper = current.data
  const submit = input.action === 'submit'
  if (paper.submitted_at && submit) return extraJson(readExtraPaper(paper))

  const conflict = () => extraJson({ error: '这份试卷已在其他页面更新。重新读取后可继续。', code: 'paper_changed' }, 409)
  if (paper.revision !== input.revision || paper.submitted_at) return conflict()
  const questions = new Map(paper.sections.flatMap(section => section.questions.map(question => [question.id, question] as const)))
  for (const [id, values] of Object.entries(input.answers)) {
    const question = questions.get(id)
    if (!question || !validExtraQuestionAnswers(question, values)) return extraJson({ error: '答题记录和当前试卷不一致。' }, 400)
  }

  const updated = await db.from(EXTRA_PAPERS_TABLE).update({
    answers: input.answers,
    revision: input.revision + 1,
    ...(submit && { result: gradeExtraPaper(paper.sections, input.answers), submitted_at: new Date().toISOString() }),
  }).eq('id', input.id).eq('user_id', user.id).eq('revision', input.revision).is('submitted_at', null)
    .select(EXTRA_PAPER_COLUMNS).maybeSingle<ExtraPaperRow>()
  if (updated.error) return extraJson({ error: '答题记录保存失败，请重试。' }, 500)
  if (updated.data) return extraJson(readExtraPaper(updated.data))
  if (submit) {
    const winner = await readOwnPaper(db, user.id, input.id)
    if (winner.data?.submitted_at) return extraJson(readExtraPaper(winner.data))
  }
  return conflict()
}
