import { createAdminSupabase } from '@/lib/api-auth'
import { authorizeExamRequest, ExamApiError, examFailure, examJson } from '@/lib/exams/http'
import { attemptUuid, expireAttemptIfNeeded, readAttemptEnvelope, readAttemptListeningProgram } from '@/lib/exams/attempts'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const user = await authorizeExamRequest(request)
    const id = attemptUuid((await context.params).id)
    const db = createAdminSupabase()
    const envelope = await expireAttemptIfNeeded(db, await readAttemptEnvelope(db, user.id, id))
    const { state, mediaBindingRevisionId } = envelope.attempt
    if (state.mode !== 'mock' || state.currentSectionId !== 'listening' || !mediaBindingRevisionId) throw new ExamApiError('exam_forbidden', 403)
    const { steps } = await readAttemptListeningProgram(db, envelope)
    return examJson({ steps: steps.map(step => ({ ...step,
      url: `/api/exams/media?attemptId=${id}&slotId=${encodeURIComponent(step.id)}&audience=student`,
    })), positionMs: state.playbackPositionMs })
  } catch (error) { return examFailure(error) }
}
