import 'server-only'
import { readingPassages } from '@rosie/english/utils/reading-data'
import { createAdminSupabase } from './api-auth'
import { fetchBaiduFileById, readBaiduFileMetadata } from './baidu-media'
import { readTheaterSubtitleBytes } from './baidu-theater'
import { getBaiduAccountContext } from './baidu-token'
import { readVideoRange } from './theater/video-range'

interface UnitMediaBinding {
  slot: string
  file_id: string
  path: string
}

export async function fetchReadingUnitMedia(
  unit: string,
  asset: 'video.mp4' | 'en.vtt',
  range: string | null,
  signal: AbortSignal,
) {
  const match = /^(re[f1-5])-u([1-9]|1[0-2])$/.exec(unit)
  if (!match || !readingPassages.some(p => p.explorer?.unitKey === unit)) return null
  const stage = match[1].toUpperCase()
  const folder = 'U' + match[2].padStart(2, '0')
  const directory = `/airosie/english/reading-explorer/${stage}/${folder}`
  const stem = `${stage}-${folder}`

  // Both readings use one published unit binding. Never resolve a client-supplied path or file ID.
  const account = await getBaiduAccountContext()
  const { data, error } = await createAdminSupabase().from('english_audio_bindings')
    .select('slot,file_id,path').eq('account_id', account.accountId).eq('lesson_key', 'unit:' + unit)
    .in('slot', ['video', 'captions:en']).abortSignal(signal).returns<UnitMediaBinding[]>()
  if (error) throw error
  const video = data.find(row => row.slot === 'video')
  if (video?.path !== `${directory}/${stem}.mp4`) return null
  const file = asset === 'video.mp4' ? video : data.find(row => row.slot === 'captions:en')
  const name = stem + (asset === 'video.mp4' ? '.mp4' : '.en.vtt')
  if (file?.path !== `${directory}/${name}`) return null
  const meta = await readBaiduFileMetadata(file.file_id, account.accessToken)
  if (!meta || meta.path !== file.path || !meta.size) return null
  if (asset === 'en.vtt') {
    const bytes = await readTheaterSubtitleBytes(account, directory, meta.id, name, meta, signal)
    const vtt = new TextDecoder('utf-8', { fatal: true }).decode(bytes)
    if (!/^WEBVTT(?:[ \t]|\r?\n)/.test(vtt)) return null
    return new Response(vtt)
  }
  return readVideoRange(range, meta.size, segment =>
    fetchBaiduFileById(meta.id, directory, segment, signal, 'video', account.accessToken, meta.path, meta))
}
