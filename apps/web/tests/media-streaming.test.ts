// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest'
import { fetchStreamingMedia } from '@/lib/fetch-streaming-media'
import { readVideoRange } from '@/lib/theater/video-range'
import { watchVideoStall } from '@/components/theater/watchVideoStall'
import { resumeSeconds, shouldSavePosition } from '@/components/theater/playbackPosition'

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('media stream', () => {
  function stalledVideo() {
    vi.useFakeTimers()
    const video = Object.assign(new EventTarget(), {
      paused: false, currentTime: 12, seeking: false, readyState: 1, error: null, ended: false,
    })
    const fail = vi.fn()
    const cleanup = watchVideoStall(video as unknown as HTMLVideoElement, fail)
    return { video, fail, cleanup }
  }

  it('gives up once when WebKit keeps retrying a range without advancing', () => {
    const { video, fail } = stalledVideo()
    video.dispatchEvent(new Event('waiting'))
    for (let i = 0; i < 19; i++) {
      vi.advanceTimersByTime(1000)
      video.dispatchEvent(new Event('stalled'))
    }
    expect(fail).not.toHaveBeenCalled()
    vi.advanceTimersByTime(1000)
    video.dispatchEvent(new Event('waiting'))
    vi.advanceTimersByTime(20000)
    expect(fail).toHaveBeenCalledTimes(1)
  })

  it('does not interrupt a pause, recovery, advancing playback or a replaced source', () => {
    const { video, fail, cleanup } = stalledVideo()
    video.paused = true
    video.dispatchEvent(new Event('stalled'))
    vi.advanceTimersByTime(20000)
    video.paused = false
    video.dispatchEvent(new Event('waiting'))
    video.currentTime++
    vi.advanceTimersByTime(20000)
    video.dispatchEvent(new Event('playing'))
    vi.advanceTimersByTime(20000)
    video.dispatchEvent(new Event('waiting'))
    cleanup()
    vi.advanceTimersByTime(20000)
    expect(fail).not.toHaveBeenCalled()
  })

  it('handles a stuck seek while paused but leaves an already completed seek alone', () => {
    const { video, fail } = stalledVideo()
    video.paused = true
    video.seeking = true
    video.dispatchEvent(new Event('seeking'))
    video.seeking = false
    vi.advanceTimersByTime(20000)
    expect(fail).not.toHaveBeenCalled()
    video.seeking = true
    video.dispatchEvent(new Event('seeking'))
    vi.advanceTimersByTime(20000)
    expect(fail).toHaveBeenCalledTimes(1)
  })

  it('aborts the upstream request on disconnect, including between reads', async () => {
    const client = new AbortController()
    let upstream!: AbortSignal
    vi.stubGlobal('fetch', async (_url: URL, init: RequestInit) => {
      upstream = init.signal!
      return new Response(new ReadableStream({
        start(controller) {
          controller.enqueue(new Uint8Array([1]))
          upstream.addEventListener('abort', () => controller.error(upstream.reason))
        },
      }))
    })
    const response = await fetchStreamingMedia(new URL('https://example.org'), new Headers(), client.signal, 1000)
    const reader = response.body!.getReader()
    expect((await reader.read()).done).toBe(false)
    client.abort()
    expect(upstream.aborted).toBe(true)
    await expect(reader.read()).rejects.toMatchObject({ name: 'AbortError' })
  })

  it('keeps a backpressured response open and cancels an upstream read that stalls', async () => {
    vi.useFakeTimers()
    let signal!: AbortSignal
    vi.stubGlobal('fetch', async (_url: URL, init: RequestInit) => {
      signal = init.signal!
      return new Response(new ReadableStream({
        start(controller) {
          controller.enqueue(new Uint8Array([1]))
          signal.addEventListener('abort', () => controller.error(signal.reason))
        },
      }), { status: 206, headers: { 'Content-Range': 'bytes 0-1/2' } })
    })
    const result = await fetchStreamingMedia(new URL('https://example.org'), new Headers(),
      new AbortController().signal, 1000)
    const reader = result.body!.getReader()
    expect(result.status).toBe(206)
    expect(result.headers.get('content-range')).toBe('bytes 0-1/2')
    expect((await reader.read()).value).toEqual(new Uint8Array([1]))
    await vi.advanceTimersByTimeAsync(5000)
    expect(signal.aborted).toBe(false)
    const stalled = expect(reader.read()).rejects.toMatchObject({ name: 'TimeoutError' })
    await vi.advanceTimersByTimeAsync(1001)
    await stalled
  })

  it('resets completed films, including legacy end positions, while honoring explicit jumps', () => {
    expect(resumeSeconds(60000, 60)).toBe(0)
    expect(resumeSeconds(34000, 60)).toBe(34)
    expect(resumeSeconds(60000, 60, 13000)).toBe(13)
    expect(shouldSavePosition(0, 100)).toBe(true)
    expect(shouldSavePosition(0, 0)).toBe(false)
    expect(shouldSavePosition(1100, 1000)).toBe(false)
  })
})

describe('theater video byte ranges', () => {
  const size = 20_000_000

  it.each([
    ['bytes=0-', 'bytes=0-8388607'],
    ['bytes=8388608-', 'bytes=8388608-16777215'],
    ['bytes=16777216-', 'bytes=16777216-19999999'],
    ['bytes=100-19000000', 'bytes=100-8388707'],
    ['bytes=0-1', 'bytes=0-1'],
    ['bytes=-128', 'bytes=19999872-19999999'],
    ['bytes=-30000000', 'bytes=0-8388607'],
    ['bytes=19999999-50000000', 'bytes=19999999-19999999'],
  ])('bounds %s while preserving the requested first byte', async (input, expected) => {
    const read = vi.fn(async (range: string | null) =>
      new Response(null, { status: 206, headers: { 'Content-Range': range!.replace('=', ' ') + '/' + size } }))
    expect((await readVideoRange(input, size, read))?.status).toBe(206)
    expect(read).toHaveBeenCalledWith(expected)
  })

  it.each(['bytes=20000000-', 'bytes=4-2', 'bytes=-0', 'bytes=0-3,5-9', 'bytes=-'])(
    'rejects unsatisfiable or invalid range %s without opening a stream', async range => {
      const read = vi.fn()
      const result = await readVideoRange(range, size, read)
      expect(read).not.toHaveBeenCalled()
      expect(result?.status).toBe(416)
      expect(result?.headers.get('content-range')).toBe('bytes */20000000')
    },
  )

  it('preserves full requests and missing files', async () => {
    const complete = new Response('all')
    const read = vi.fn(async () => complete)
    expect(await readVideoRange(null, size, read)).toBe(complete)
    expect(read).toHaveBeenCalledWith(null)
    expect(await readVideoRange('bytes=0-', size, async () => null)).toBeNull()
  })

  it.each([
    [200, '', '20000000'],
    [206, 'bytes 0-19999999/20000000', '20000000'],
    [206, 'bytes 1-2/20000000', '2'],
    [206, 'bytes 0-1/10', '2'],
    [206, 'bytes 0-1/20000000', '10'],
  ] as const)('cancels an ignored or inconsistent origin range (%s, %s)', async (status, interval, length) => {
    const cancel = vi.fn()
    const origin = new Response(new ReadableStream({ cancel }), {
      status, headers: { 'Content-Range': interval, 'Content-Length': length },
    })
    await expect(readVideoRange('bytes=0-', size, async () => origin)).rejects.toThrow('baidu_download_failed')
    expect(cancel).toHaveBeenCalledTimes(1)
  })
})
