// Browsers commonly ask for bytes=0- and then pause or seek. Finish each
// response independently so a long movie doesn't occupy one function call.
const segmentBytes = 8 * 1024 * 1024

export async function readVideoRange(
  range: string | null,
  size: number,
  read: (range: string | null) => Promise<Response | null>,
): Promise<Response | null> {
  // A client that hasn't requested a range expects a complete 200 response.
  if (range === null) return read(null)

  const match = /^bytes=(\d*)-(\d*)$/i.exec(range)
  const unsatisfied = () => new Response(null, { status: 416, headers: {
    'Accept-Ranges': 'bytes', 'Content-Range': `bytes */${size}`,
  } })
  if (!match || (!match[1] && !match[2])) return unsatisfied()
  const start = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]))
  const last = match[1] && match[2] ? Number(match[2]) : size - 1
  const end = Math.min(last, size - 1, start + segmentBytes - 1)
  if (start > end) return unsatisfied()

  const response = await read(`bytes=${start}-${end}`)
  if (!response) return null
  if (response.status === 416) {
    await response.body?.cancel()
    return unsatisfied()
  }
  // Don't relay a full download if the origin silently ignored Range.
  const contentRange = /^bytes (\d+)-(\d+)\/(\d+)$/i.exec(response.headers.get('content-range') ?? '')
  const actualEnd = Number(contentRange?.[2])
  const length = response.headers.get('content-length')
  if (response.status !== 206 || !contentRange || Number(contentRange[1]) !== start ||
      Number(contentRange[3]) !== size || actualEnd < start || actualEnd > end ||
      (length !== null && Number(length) !== actualEnd - start + 1)) {
    await response.body?.cancel()
    throw Error('baidu_download_failed')
  }
  return response
}
