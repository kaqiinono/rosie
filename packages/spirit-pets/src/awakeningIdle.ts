import { place, type Portrait } from './awakeningRenderer'

export const awakeningSeconds = 6
const easeSeconds = 1.2
export const wakeAt = awakeningSeconds - easeSeconds

// The transparent loops are 20 fps. An <img> can already be halfway through
// its loop when it becomes visible, even on a fresh mount of the same URL.
type WebPDecoder = {
  tracks: { ready: Promise<void>; selectedTrack: { frameCount: number } | null }
  decode(options: { frameIndex: number }): Promise<{ image: VideoFrame }>
  close(): void
}

function bounds(ctx: CanvasRenderingContext2D) {
  const { width, height } = ctx.canvas
  const { data } = ctx.getImageData(0, 0, width, height)
  let left = width, top = height, right = 0, bottom = 0
  for (let i = 0; i < width * height; i++) {
    if (data[i * 4 + 3] < 32) continue
    const x = i % width, y = Math.floor(i / width)
    left = Math.min(left, x)
    top = Math.min(top, y)
    right = Math.max(right, x + 1)
    bottom = Math.max(bottom, y + 1)
  }
  if (right <= left || bottom <= top) throw new Error('空白待机帧')
  return { x: (left + right) / 2, y: (top + bottom) / 2, w: right - left, h: bottom - top }
}

// Measure only the first pose. Re-fitting each frame would pin moving ears
// and wings to the edges and make the rest of the body wobble.
function align(pose: Portrait, first: VideoFrame, surface: HTMLCanvasElement) {
  const scratch = document.createElement('canvas')
  const ctx = scratch.getContext('2d', { willReadFrequently: true })
  if (!ctx) throw new Error('无法定位待机帧')
  scratch.width = surface.width
  scratch.height = surface.height
  place(ctx, pose)
  const art = bounds(ctx)
  scratch.width = first.displayWidth
  scratch.height = first.displayHeight
  ctx.drawImage(first, 0, 0)
  const frame = bounds(ctx)
  const scale = Math.min(art.w / frame.w, art.h / frame.h)
  return [art.x - frame.x * scale, art.y - frame.y * scale,
    scratch.width * scale, scratch.height * scale] as const
}

async function loadIdle(url: string, pose: Portrait, surface: HTMLCanvasElement,
  opening: boolean, signal: AbortSignal) {
  const Decoder = (window as Window & {
    ImageDecoder?: new (options: { type: string; data: ArrayBuffer }) => WebPDecoder
  }).ImageDecoder
  if (!Decoder) return
  const frames: VideoFrame[] = []
  const release = () => { for (const frame of frames.splice(0)) frame.close() }
  let decoder: WebPDecoder | undefined
  try {
    const response = await fetch(url, { signal })
    if (!response.ok) return
    decoder = new Decoder({ type: 'image/webp', data: await response.arrayBuffer() })
    await decoder.tracks.ready
    const count = decoder.tracks.selectedTrack?.frameCount ?? 0
    if (count < 2) return
    const limit = opening ? Math.min(7, count) : count
    for (let i = 0; i < limit; i++) {
      frames.push((await decoder.decode({ frameIndex: i })).image)
      signal.throwIfAborted()
    }
    const rect = align(pose, frames[0], surface)
    signal.addEventListener('abort', release, { once: true })
    return (ctx: CanvasRenderingContext2D, position: number) => {
      if (opening) position = Math.min(position, limit - 1)
      const index = Math.floor(position)
      const mix = position - index
      // Blend adjacent samples in premultiplied alpha. The exact join is
      // always the same full-resolution portrait used by the particle pass.
      const weight = Math.min(1, position / 2)
      ctx.save()
      if (weight < 1) {
        ctx.globalAlpha = 1 - weight
        place(ctx, pose)
      } else ctx.clearRect(0, 0, surface.width, surface.height)
      ctx.globalCompositeOperation = 'lighter'
      ctx.globalAlpha = weight * (1 - mix)
      ctx.drawImage(frames[index % limit], ...rect)
      ctx.globalAlpha = weight * mix
      ctx.drawImage(frames[(index + 1) % limit], ...rect)
      ctx.restore()
    }
  } catch {
    // The HD pose also works on browsers without animated WebP decoding.
    release()
  } finally {
    decoder?.close()
  }
}

export function prepareAwakening(surface: HTMLCanvasElement, particles: HTMLCanvasElement,
  before: Portrait & { loop: string }, after: Portrait & { loop: string }, drawParticles: (t: number) => void) {
  surface.width = particles.width
  surface.height = particles.height
  const ctx = surface.getContext('2d')
  if (!ctx) throw new Error('无法绘制待机动画')
  const start = new AbortController(), end = new AbortController()
  const opening = loadIdle(before.loop, before, surface, true, start.signal)
  const arrival = loadIdle(after.loop, after, surface, false, end.signal)
  const timeout = window.setTimeout(() => start.abort(), 900)
  let wake: Awaited<typeof arrival>
  void arrival.then(draw => { wake = draw })
  const ready = opening.then(rest => {
    clearTimeout(timeout)
    // Lock the available frames on entry to each section, even on a slow connection.
    let section: 'opening' | 'particles' | 'arrival' | undefined
    let active: typeof wake
    return (seconds: number) => {
      const next = seconds < easeSeconds ? 'opening' : seconds < wakeAt ? 'particles' : 'arrival'
      if (section !== next) {
        section = next
        particles.hidden = section !== 'particles'
        surface.hidden = section === 'particles'
        if (section === 'opening' && !rest) place(ctx, before)
        if (section === 'arrival') {
          active = wake
          if (!active) place(ctx, after)
        }
      }
      if (section === 'opening') {
        rest?.(ctx, 3 * (1 - Math.cos(2 * Math.PI * seconds / easeSeconds)))
      } else if (section === 'particles') {
        const t = (seconds - easeSeconds) / (wakeAt - easeSeconds)
        drawParticles(t + .03 * Math.sin(2 * Math.PI * t))
      } else {
        // Accelerate from rest to 20 fps, then continue without restarting the loop.
        const frame = seconds < awakeningSeconds
          ? 12 * ((seconds - wakeAt) / easeSeconds) ** 2
          : 12 + (seconds - awakeningSeconds) * 20
        active?.(ctx, frame)
        return !!active
      }
      return true
    }
  })
  return {
    ready,
    dispose() {
      clearTimeout(timeout)
      start.abort()
      end.abort()
    },
  }
}
