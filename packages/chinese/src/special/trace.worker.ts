import { recognizeInk } from './recognizeInk'
import type { SpecialCell } from './types'

self.onmessage = async ({ data }: MessageEvent<{ id: number; strokes: SpecialCell['strokes'] }>) => {
  const trace = await recognizeInk(data.strokes).catch(() => null)
  self.postMessage({ id: data.id, trace })
}
