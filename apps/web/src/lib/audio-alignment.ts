import 'server-only'

import { createHash } from 'node:crypto'
import { listeningClipsFor, readingSegments } from '@rosie/english/utils/listening-clips'
import { findPassageByKey, readingPassages } from '@rosie/english/utils/reading-data'
import { storyNarrationTracks } from '@rosie/english/utils/story-narration-tracks'
import { readStoryCues } from '@rosie/english/utils/story-timing'
import { splitStorySentences } from '@rosie/english/utils/story-types'
import type { AlignmentChoice, AlignmentTarget, AlignmentTrack, AudioMark, AudioMarks } from './audio-alignment-contract'
import { createAdminSupabase } from './api-auth'
import { getStoryBook, getStoryCatalog, getStoryChapter, getStoryTiming, getStoryVolume } from './story-library'

type Track = AlignmentTrack & {
  targets: AlignmentTarget[]
  canSkip: boolean
  story?: { seriesSlug: string; volumeSlug: string; version: string; file: string }
  expectedFilename?: string
  initial?: AudioMarks
}
type Binding = { slot: string; file_id: string; path: string }
type StoredTrack = { slot: string; source_signature: string; marks: AudioMarks }
type BoundTrack = Binding & { source_signature: string | null; marks: AudioMarks | null }

async function storyTracks(key: string): Promise<Track[]> {
  const [prefix, seriesSlug, volumeSlug, ...rest] = key.split(':')
  if (prefix !== 'story' || !seriesSlug || !volumeSlug || rest.length) return []
  const book = await getStoryBook(seriesSlug, volumeSlug)
  if (!book || book.series.language !== 'en') return []
  return storyNarrationTracks(book.volume, book.volume.chapters)
    .filter(track => track.file !== 'title' && track.file !== 'credits')
    .map(track => ({
      slot: track.slot,
      label: track.label,
      expectedFilename: track.filename,
      canSkip: true,
      story: { seriesSlug, volumeSlug, version: book.version, file: track.file },
      targets: [],
    }))
}

// Listing tracks and serving an untouched VTT need only the book directory.
export async function resolveAlignmentTargets(track: Track): Promise<Track> {
  if (!track.story) return track
  const { seriesSlug, volumeSlug, version, file } = track.story
  let chapters
  if (track.slot.startsWith('chapter:')) {
    const chapter = await getStoryChapter(seriesSlug, volumeSlug, file, version)
    if (!chapter) throw Error('story_chapter_unavailable')
    chapters = [chapter]
  } else {
    const volume = await getStoryVolume(seriesSlug, volumeSlug, version)
    if (!volume) throw Error('story_volume_unavailable')
    chapters = volume.chapters
    if (file.startsWith('part-')) {
      const raw = await getStoryTiming(seriesSlug, volumeSlug, 'track-index.json', version)
      const index: { chapters?: Record<string, { file: string }[]> } | null = raw ? JSON.parse(raw) : null
      const mapped = chapters.filter(chapter => index?.chapters?.[chapter.key]?.some(range => range.file === file))
      if (mapped.length) chapters = mapped
    }
  }
  return {
    ...track,
    targets: chapters.flatMap(chapter => splitStorySentences(chapter).flat().map(({ id, text }) =>
      ({ id, text, group: chapter.title }),
    )),
  }
}

export async function storyAlignmentAsset(track: Track, suffix: '.vtt' | '.candidates.json') {
  if (!track.story) return null
  const { seriesSlug, volumeSlug, file, version } = track.story
  return getStoryTiming(seriesSlug, volumeSlug, file + suffix, version)
}

function textbookTracks(key: string): Track[] {
  const passage = findPassageByKey(key)
  if (!passage) return []
  const initial: AudioMarks = {}
  const targets = passage.paragraphs.flatMap((_, paragraph) =>
    readingSegments(passage, paragraph).map((text, sentence) => {
      const id = `${paragraph}-${sentence}`
      const range = passage.narrationCues?.[paragraph]?.[sentence]
      if (range && range[0] < range[1]) {
        initial[id] = { status: 'timed', startMs: Math.round(range[0] * 1000), endMs: Math.round(range[1] * 1000) }
      }
      return { id, text, group: `第 ${paragraph + 1} 段` }
    }),
  )
  return [
    { slot: 'narration', label: '整课朗读', canSkip: true, initial, targets },
    ...listeningClipsFor(passage).map(clip => ({
      slot: 'clip:' + clip.target,
      label: '听记 · ' + clip.english,
      canSkip: false,
      targets: [{ id: clip.target, text: clip.english, group: '听记' }],
    })),
  ]
}

const adapters: {
  id: string
  label: string
  choices: () => Promise<Pick<AlignmentChoice, 'key' | 'label'>[]>
  tracks: (key: string) => Track[] | Promise<Track[]>
}[] = [
  {
    id: 'story',
    label: '故事',
    choices: async () => (await getStoryCatalog()).filter(series => series.language === 'en').flatMap(series =>
      series.volumes.map(volume => ({
        key: `story:${series.slug}:${volume.slug}`,
        label: `${series.title} · ${volume.title}`,
      })),
    ),
    tracks: storyTracks,
  },
  {
    id: 'reading',
    label: '教材阅读',
    choices: async () => readingPassages.map(passage => ({
      key: passage.key,
      label: `${passage.stage} ${passage.unit} ${passage.lesson} · ${passage.title}`,
    })),
    tracks: textbookTracks,
  },
]

export async function alignmentChoices(): Promise<AlignmentChoice[]> {
  const groups = await Promise.all(adapters.map(async adapter =>
    (await adapter.choices()).map(choice => ({ ...choice, module: adapter.id, moduleLabel: adapter.label })),
  ))
  return groups.flat()
}

export async function alignmentTracks(key: string): Promise<Track[]> {
  for (const adapter of adapters) {
    const tracks = await adapter.tracks(key)
    if (tracks.length) return tracks
  }
  return []
}

export async function boundAlignment(key: string) {
  const db = createAdminSupabase()
  const credentials = await db.from('baidu_oauth_credentials').select('account_id').eq('id', 'primary').maybeSingle()
  if (credentials.error) throw credentials.error
  const accountId = credentials.data?.account_id as string | undefined
  if (!accountId) return { db, accountId, bindings: [] as Binding[] }
  const { data, error } = await db.from('english_audio_bindings').select('slot,file_id,path')
    .eq('account_id', accountId).eq('lesson_key', key)
  if (error) throw error
  return { db, accountId, bindings: data as Binding[] }
}

export async function storedAlignment(key: string, bound: Awaited<ReturnType<typeof boundAlignment>>) {
  if (!bound.accountId || !bound.bindings.length) return [] as StoredTrack[]
  const { data, error } = await bound.db.from('audio_alignments').select('slot,source_signature,marks')
    .eq('account_id', bound.accountId).eq('content_key', key)
  if (error) throw error
  return data as StoredTrack[]
}

export async function readBoundAlignments(key: string, slot: string | null) {
  const { data, error } = await createAdminSupabase().rpc('read_english_audio_alignments', {
    p_lesson_key: key, p_slot: slot,
  })
  if (error) throw error
  return data as BoundTrack[]
}

export function alignmentSignature(track: Track, binding: Binding) {
  return createHash('sha256').update(JSON.stringify([
    binding.file_id, binding.path, track.targets.map(({ id, text }) => [id, text]),
  ])).digest('hex')
}

export async function initialAlignment(track: Track, binding: Binding) {
  if (!track.story) return track.initial ?? {}
  if (track.expectedFilename && !binding.path.endsWith('/' + track.expectedFilename)) return {}
  const raw = await storyAlignmentAsset(track, '.vtt')
  if (!raw) return {}
  const legacy = readStoryCues(raw)
  return Object.fromEntries(track.targets.flatMap(({ id }) => {
    const cue = legacy.get(id)
    return cue ? [[id, { status: 'timed', ...cue }]] : []
  })) as AudioMarks
}

export async function alignmentCandidates(track: Track, binding: Binding): Promise<AlignmentTarget[]> {
  if (!track.story || (track.expectedFilename && !binding.path.endsWith('/' + track.expectedFilename))) return track.targets
  const raw = await storyAlignmentAsset(track, '.candidates.json')
  if (!raw) return track.targets
  const candidates: Record<string, number> = JSON.parse(raw)
  return track.targets.map(target => {
    const candidateMs = candidates[target.id]
    return Number.isSafeInteger(candidateMs) && candidateMs >= 0 ? { ...target, candidateMs } : target
  })
}

export function parseAudioMark(value: unknown): AudioMark | null {
  if (!value || typeof value !== 'object') return null
  if ('status' in value && value.status === 'skipped') return { status: 'skipped' }
  if ('status' in value && value.status === 'timed' && 'startMs' in value && 'endMs' in value &&
      typeof value.startMs === 'number' && typeof value.endMs === 'number' &&
      Number.isSafeInteger(value.startMs) && Number.isSafeInteger(value.endMs) &&
      value.startMs >= 0 && value.endMs > value.startMs && value.endMs <= 86_400_000) {
    return { status: 'timed', startMs: value.startMs, endMs: value.endMs }
  }
  return null
}
