/** Time out a missing response or stalled read. Consumer backpressure is not an upstream timeout. */
export async function fetchStreamingMedia(
  url: URL, headers: Headers, signal: AbortSignal, timeoutMs: number,
): Promise<Response> {
  const timeout = new AbortController()
  const abort = () => timeout.abort(new DOMException('Media download stalled', 'TimeoutError'))
  const upstream = AbortSignal.any([signal, timeout.signal])
  const headerTimer = setTimeout(abort, timeoutMs)
  let response: Response
  try {
    response = await fetch(url, { headers, signal: upstream, redirect: 'manual', cache: 'no-store' })
  } finally {
    clearTimeout(headerTimer)
  }
  if (!response.body) return response
  const reader = response.body.getReader()
  const body = new ReadableStream<Uint8Array>({
    async pull(controller) {
      const timer = setTimeout(abort, timeoutMs)
      try {
        const chunk = await reader.read()
        if (chunk.done) controller.close()
        else controller.enqueue(chunk.value)
      } finally {
        clearTimeout(timer)
      }
    },
    cancel: reason => reader.cancel(reason),
  }, { highWaterMark: 0 })
  return new Response(body, {
    headers: response.headers, status: response.status, statusText: response.statusText,
  })
}
