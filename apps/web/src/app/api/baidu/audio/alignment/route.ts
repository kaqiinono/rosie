import { type NextRequest } from 'next/server'
import { formatStoryCues } from '@rosie/english/utils/story-timing'
import { reviewedListeningMarks } from '@rosie/english/utils/u5l2-listening'
import {
  alignmentSignature, alignmentTracks, readBoundAlignments, resolveAlignmentTargets, storyAlignmentAsset,
} from '@/lib/audio-alignment'
import { getUserFromRequest } from '@/lib/api-auth'
import { BAIDU_AUDIO_COOKIE } from '@/lib/baidu-reading-audio'

const headers = { 'Cache-Control': 'private, no-store' }
const empty = (status: number) => new Response(null, { status, headers })
const vtt = (text: string) => new Response(text, { headers: { ...headers, 'Content-Type': 'text/vtt; charset=utf-8' } })

export async function GET(request: NextRequest) {
  const token = request.cookies.get(BAIDU_AUDIO_COOKIE)?.value
  if (!token || !await getUserFromRequest(new Request(request.url, { headers: { Authorization: 'Bearer ' + token } }))) {
    return empty(401)
  }
  const key = request.nextUrl.searchParams.get('key')
  const slot = request.nextUrl.searchParams.get('slot')
  if (!key || key.length > 180) return empty(404)
  const story = key.startsWith('story:')
  const tracks = await alignmentTracks(key).catch(() => null)
  if (!tracks) return empty(503)
  const storyTrack = story ? tracks.find(track => track.slot === slot) : undefined
  if (!tracks.length || (story && !storyTrack)) return empty(404)

  const original = async () => {
    if (!storyTrack) return Response.json({}, { headers })
    const text = await storyAlignmentAsset(storyTrack, '.vtt')
    return text ? vtt(text) : empty(404)
  }
  try {
    const bound = await readBoundAlignments(key, storyTrack?.slot ?? null)
    if (storyTrack) {
      const [row] = bound
      if (!row) return empty(404)
      if (!row.marks) return storyTrack.expectedFilename && !row.path.endsWith('/' + storyTrack.expectedFilename)
        ? empty(404) : await original()
      const track = await resolveAlignmentTargets(storyTrack)
      if (row.source_signature !== alignmentSignature(track, row)) return empty(404)
      const marks = row.marks
      const cues = track.targets.flatMap(({ id }) => {
        const mark = marks[id]
        return mark?.status === 'timed' ? [{ id, startMs: mark.startMs, endMs: mark.endMs }] : []
      })
      return vtt(formatStoryCues(cues))
    }
    const marks = Object.fromEntries(bound.flatMap(row => {
      const track = tracks.find(item => item.slot === row.slot)
      if (!track) return []
      const signature = alignmentSignature(track, row)
      if (row.marks && row.source_signature !== signature) return [[row.slot, {}]]
      const marks = row.slot === 'narration' ? reviewedListeningMarks(key, signature, row.marks) : row.marks
      return marks ? [[row.slot, marks]] : []
    }))
    return Response.json(marks, { headers })
  } catch (cause) {
    const code = cause && typeof cause === 'object' && 'code' in cause ? cause.code : undefined
    return code === 'PGRST202' || code === '42P01' ? original().catch(() => empty(503)) : empty(503)
  }
}
