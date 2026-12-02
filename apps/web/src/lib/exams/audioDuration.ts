import 'server-only'

import { ADTS, CustomSource, Input, MP3, MP4, OGG, WAVE } from 'mediabunny'
import { ExamApiError } from './http'
import { streamExamMediaFile, type StoredExamMediaFile } from './media'

const MAX_DURATION_MS = 86_400_000

export async function readExamAudioDuration(file: StoredExamMediaFile, accessToken: string, signal: AbortSignal): Promise<number> {
  const stop = new AbortController()
  const probeSignal = AbortSignal.any([signal, stop.signal])
  const downloadErrors = new Set<unknown>()
  const source = new CustomSource({
    getSize: () => file.size,
    prefetchProfile: 'network',
    // Prefetch may fail after the parser has read everything it needs.
    handleUnhandledError: () => {},
    async read(start, end) {
      probeSignal.throwIfAborted()
      const { response } = await streamExamMediaFile(file, accessToken, `bytes=${start}-${end - 1}`, probeSignal)
        .catch((error: unknown) => {
          downloadErrors.add(error)
          throw error
        })
      const fullFile = response.status === 200 && start === 0 && end === file.size
        && response.headers.get('content-length') === String(file.size)
      const partialFile = response.status === 206
        && response.headers.get('content-range') === `bytes ${start}-${end - 1}/${file.size}`
      if (!response.body || (!fullFile && !partialFile)) {
        await response.body?.cancel().catch(() => {})
        throw new ExamApiError('exam_audio_duration_unavailable', 409)
      }
      return response.body
    },
  })
  const input = new Input({ source, formats: [MP3, MP4, ADTS, WAVE, OGG] })
  const dispose = () => input.dispose()
  probeSignal.addEventListener('abort', dispose, { once: true })
  try {
    probeSignal.throwIfAborted()
    const tracks = await input.getAudioTracks()
    const durationMs = Math.round(await input.computeDuration(tracks) * 1000)
    probeSignal.throwIfAborted()
    if (!Number.isSafeInteger(durationMs) || durationMs <= 0 || durationMs > MAX_DURATION_MS) {
      throw new ExamApiError('exam_audio_duration_unavailable', 409)
    }
    return durationMs
  } catch (error) {
    if (error instanceof ExamApiError || downloadErrors.has(error)) throw error
    throw new ExamApiError('exam_audio_duration_unavailable', 409)
  } finally {
    probeSignal.removeEventListener('abort', dispose)
    stop.abort()
    input.dispose()
  }
}
