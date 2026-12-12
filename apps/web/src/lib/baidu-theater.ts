import 'server-only'
import { baiduAuthErrorCode, BAIDU_AUTH_MESSAGES } from '@rosie/core'
import { NextResponse } from 'next/server'
import { createAdminSupabase } from './api-auth'
import { readBaiduDirectoryPage } from './baidu-directory-page'
import { exactBaiduId } from './baidu-identity'
import {
  fetchBaiduFileById,
  readBaiduFileMetadata,
  type BaiduFileFingerprint,
  type BaiduFileMetadata,
} from './baidu-media'
import { findProjectFile, isPrivateProjectPath } from './baidu-project-transfer.mjs'
import { getBaiduAccountContext } from './baidu-token'
import { readMatroskaAudioCodecs, readMp4AudioCodecs } from './theater/audio-metadata'
import { readVideoRange } from './theater/video-range'
import { maxSubtitleBytes, parseTheaterSubtitles } from './theater/subtitle-timeline'
import {
  theaterSubtitleLanguages,
  theaterAudioExtension,
  theaterAudioMime,
  theaterPlaybackCopyName,
  theaterVideoExtension,
  theaterVideoFormat,
  theaterVideoMime,
  theaterVideoStem,
  type MatchedTheaterSubtitle,
  type TheaterSubtitleMatchResult,
  type TheaterAdminFilm,
  type TheaterCollection,
  type TheaterCollectionKind,
  type TheaterAudioSelection,
  type TheaterDirectoryFile,
  type TheaterDirectoryInventory,
  type TheaterMediaDirectory,
  type TheaterFilm,
  type TheaterShelf,
  type TheaterPlaybackFilm,
  type TheaterLanguage,
} from './theater/types'

export const THEATER_MEDIA_COOKIE = 'rosie_theater_session'
export const THEATER_MEDIA_PATH = '/api/theater'
export const theaterPrivateHeaders = {
  'Cache-Control': 'private, no-store',
  Vary: 'Authorization, Cookie',
}

type Account = Awaited<ReturnType<typeof getBaiduAccountContext>>
const filmFields = 'id,title,directory_id,directory_path,video_file_id,video_name,playback_file_id,playback_name,external_audio_file_id,external_audio_name,video_audio_codecs,playback_audio_codecs,subtitle_en_file_id,subtitle_en_name,subtitle_zh_file_id,subtitle_zh_name,file_fingerprints,published,revision,season_id,episode_number'

interface FilmRow {
  id: string
  title: string
  directory_id: string | null
  directory_path: string
  video_file_id: string
  video_name: string
  playback_file_id: string | null
  playback_name: string | null
  external_audio_file_id: string | null
  external_audio_name: string | null
  video_audio_codecs: string[] | null
  playback_audio_codecs: string[] | null
  subtitle_en_file_id: string | null
  subtitle_en_name: string | null
  subtitle_zh_file_id: string | null
  subtitle_zh_name: string | null
  file_fingerprints: Partial<Record<'video' | 'playback' | 'audio' | TheaterLanguage, BaiduFileFingerprint | null>>
  published: boolean
  revision: string
  season_id: string | null
  episode_number: number | null
}

type CollectionRow = {
  slug: string
  title: string
  kind: TheaterCollectionKind
  theater_seasons: { id: string; title: string; sort_order: number }[]
}

export function theaterError(message: string, status: number) {
  return NextResponse.json({ error: message }, { status, headers: theaterPrivateHeaders })
}

export function theaterRequestError(error: unknown) {
  const baidu = baiduAuthErrorCode(error)
  if (baidu) return theaterError(BAIDU_AUTH_MESSAGES[baidu], 409)
  const code = error instanceof Error ? error.message : ''
  if (['baidu_account_changed', 'theater_conflict'].includes(code))
    return theaterError('片库或网盘授权已更新，请重新读取后操作。', 409)
  if (['theater_file_missing', 'baidu_file_changed', 'baidu_directory_missing'].includes(code))
    return theaterError('网盘文件或目录已移动、替换或移除，请重新核对绑定。', 404)
  if (code === 'theater_duplicate') return theaterError('这份视频已绑定到片库中的另一条记录。', 409)
  if (code === 'theater_rebind_pending_subtitles')
    return theaterError('这部影片有待同步的字幕修订。请先同步字幕，再重新绑定。', 409)
  if (code === 'theater_directory_setting_conflict')
    return theaterError('媒体目录已被更新，请重新打开电影剧场后再更改。', 409)
  if (code === 'theater_invalid_source') return theaterError('请从授权目录选择影片，并从影片同目录选择字幕和音轨。', 400)
  if (code === 'theater_subtitle_too_long') return theaterError('字幕文件过大，请选择小于 2 MB 的字幕。', 400)
  if (code === 'theater_directory_too_large')
    return theaterError('此目录文件太多，请选择范围更小的影片目录。', 422)
  if (code === 'theater_subtitle_film_missing') return theaterError('影片已下架或暂不可播放。', 404)
  if (code === 'theater_subtitle_source_conflict')
    return theaterError('字幕版本已变化或网盘源文件已被修改，请核对后重试。', 409)
  if (code === 'theater_subtitle_sync_locked')
    return theaterError('这批修订正在同步，或需要先完成上一次同步。', 409)
  if (code === 'theater_subtitle_sync_unverified')
    return theaterError('未能验证网盘字幕，请重试同步。', 502)
  if (code === 'theater_subtitle_revision_invalid')
    return theaterError('当前台词包含该字幕格式无法保留的内容，请检查换行或特殊符号。', 400)
  if (code === 'theater_subtitle_empty') return theaterError('字幕中没有可识别的台词，请检查格式与时间轴。', 400)
  if (code === 'theater_playback_copy_missing') return theaterError('影片同目录未找到对应的 .playback.mp4 播放副本。', 404)
  if (code === 'theater_hls_unavailable') return theaterError('百度网盘暂未提供可用的转码播放流。', 422)
  if (code === 'theater_share_invalid') return theaterError('请选择对应影片的单文件分享链接，并核对提取码格式。', 400)
  if (code === 'theater_share_password') return theaterError('分享提取码验证失败。', 400)
  if (code === 'theater_share_session_unverified') return theaterError('百度网盘要求重新验证分享会话，请重试获取字幕。', 502)
  if (code === 'theater_share_mismatch') return theaterError('无法确认此分享链接对应所选影片，请核对后重试。', 409)
  if (code === 'theater_share_no_subtitle') return theaterError('这个分享的播放器没有可导入的中英文字幕。', 422)
  if (code === 'theater_share_unavailable') return theaterError('暂时无法读取分享字幕或写回网盘，请核对链接后重试。', 502)
  return theaterError('暂时无法读取片库或网盘，请重试。', 503)
}

const filmTable = () => createAdminSupabase().from('theater_films')
const prefixFor = (directory: string) => directory === '/' ? '/' : directory + '/'
const sourceName = (path: string, directory: string) => path.slice(prefixFor(directory).length)
const videoInventoryPattern = /\.(mp4|mkv|webm|mov|m4v|avi|wmv|mpeg|mpg|flv|ts|m2ts|mts|rmvb|3gp|asf|vob|ogv)$/i
const subtitlePattern = /\.(srt|vtt|ass)$/i

function withinTheaterRoot(path: string, root: string) {
  if (!path.startsWith('/') || isPrivateProjectPath(path) ||
      (path !== root && !path.startsWith(prefixFor(root)))) return false
  return path === '/' || path.slice(1).split('/').every(part => part && part !== '.' && part !== '..' &&
    !/[\\\x00-\x1f\x7f]|%(?:25|2e|2f|5c)/i.test(part))
}

function scopedFilms(account: Account) {
  return filmTable().select(filmFields).eq('account_id', account.accountId)
    .eq('account_generation', account.generation).is('archived_at', null)
}

function publicFilm(row: FilmRow): TheaterFilm {
  return {
    id: row.id,
    title: row.title,
    languages: theaterSubtitleLanguages.filter(language => row[`subtitle_${language}_file_id` as const]),
    format: theaterVideoFormat(row.video_name) ?? 'mp4',
    hasPlaybackCopy: Boolean(row.playback_file_id),
    hasExternalAudio: Boolean(row.external_audio_file_id),
  }
}

async function directoryStillBound(account: Account, film: FilmRow) {
  if (!film.directory_id) return false
  const { data, error } = await createAdminSupabase().from('baidu_sync_directories').select('path')
    .eq('id', film.directory_id).eq('account_id', account.accountId).maybeSingle()
  if (error) throw error
  return typeof data?.path === 'string' && withinTheaterRoot(film.directory_path, data.path)
}

export async function readTheaterCatalog(): Promise<TheaterFilm[]> {
  const account = await getBaiduAccountContext()
  const { data, error } = await scopedFilms(account).eq('published', true).not('directory_id', 'is', null)
    .is('season_id', null)
    .order('created_at', { ascending: false })
  if (error) throw error
  return (data as FilmRow[]).map(publicFilm)
}

function publishedCollections(account: Account) {
  return createAdminSupabase().from('theater_collections')
    .select('slug,title,kind,theater_seasons(id,title,sort_order)')
    .eq('account_id', account.accountId).eq('account_generation', account.generation).eq('published', true)
}

async function readShelfPages<T>(
  read: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>,
) {
  const rows: T[] = []
  const size = 500
  for (let offset = 0; ; offset += size) {
    const { data, error } = await read(offset, offset + size - 1)
    if (error) throw error
    if (data) rows.push(...data)
    if (!data || data.length < size) return rows
  }
}

export async function readTheaterShelf(userId: string): Promise<TheaterShelf> {
  const account = await getBaiduAccountContext()
  const db = createAdminSupabase()
  const [films, collections, progress] = await Promise.all([
    readShelfPages((from, to) => scopedFilms(account).eq('published', true).not('directory_id', 'is', null)
      .order('created_at', { ascending: false }).order('id').range(from, to).returns<FilmRow[]>()),
    readShelfPages((from, to) => publishedCollections(account).order('title').order('slug')
      .range(from, to).returns<CollectionRow[]>()),
    readShelfPages((from, to) => db.from('theater_progress').select('film_id,position_ms')
      .eq('user_id', userId).gt('position_ms', 0).order('updated_at', { ascending: false }).order('film_id')
      .range(from, to).returns<{ film_id: string; position_ms: number }[]>()).catch(() => []),
  ])
  const standalone: TheaterFilm[] = []
  const byId = new Map(films.map(film => [film.id, film]))
  const seasons = new Map(collections.flatMap(collection => collection.theater_seasons.map(season =>
    [season.id, { collection: collection.title, kind: collection.kind, season: season.title }] as const)))
  const seasonCounts = new Map<string, number>()
  for (const film of films) {
    if (film.season_id) seasonCounts.set(film.season_id, (seasonCounts.get(film.season_id) ?? 0) + 1)
    else standalone.push(publicFilm(film))
  }
  const positions: Record<string, number> = {}
  let resume: TheaterShelf['resume'] = null
  for (const { film_id, position_ms } of progress) {
    const film = byId.get(film_id)
    if (!film) continue
    if (!film.season_id) {
      positions[film.id] = position_ms
      resume ??= { filmId: film.id, title: film.title, positionMs: position_ms }
    } else if (!resume && film.episode_number !== null) {
      const season = seasons.get(film.season_id)
      if (season) {
        const isFilmSeries = season.kind === 'film_series'
        resume = {
          filmId: film.id,
          title: isFilmSeries ? film.title : season.collection,
          episodeLabel: isFilmSeries ? '第 ' + film.episode_number + ' 部' : season.season + ' · 第 ' + film.episode_number + ' 集',
          positionMs: position_ms,
        }
      }
    }
  }
  return {
    films: standalone,
    positions,
    resume,
    collections: collections.flatMap(({ slug, title, kind, theater_seasons }) => {
      const episodeCount = theater_seasons.reduce((total, season) => total + (seasonCounts.get(season.id) ?? 0), 0)
      return episodeCount ? [{ slug, title, kind, episodeCount }] : []
    }),
  }
}

export async function readTheaterCollection(slug: string): Promise<TheaterCollection | null> {
  const account = await getBaiduAccountContext()
  const { data, error } = await publishedCollections(account).eq('slug', slug).maybeSingle()
  if (error) throw error
  const collection = data as CollectionRow | null
  if (!collection?.theater_seasons.length) return null
  const seasons = collection.theater_seasons.toSorted((first, second) => first.sort_order - second.sort_order)
  const result = await scopedFilms(account).eq('published', true).not('directory_id', 'is', null)
    .in('season_id', seasons.map(season => season.id)).order('episode_number')
  if (result.error) throw result.error
  const grouped = new Map<string, TheaterCollection['seasons'][number]>(
    seasons.map(({ id, title }) => [id, { id, title, episodes: [] }]),
  )
  for (const film of result.data as FilmRow[]) {
    if (film.season_id && film.episode_number !== null)
      grouped.get(film.season_id)?.episodes.push({ ...publicFilm(film), episodeNumber: film.episode_number })
  }
  const available = [...grouped.values()].filter(season => season.episodes.length > 0)
  return available.length ? { title: collection.title, kind: collection.kind, seasons: available } : null
}

export async function readTheaterAdminCatalog(account: Account): Promise<TheaterAdminFilm[]> {
  const { data, error } = await scopedFilms(account).order('created_at', { ascending: false })
  if (error) throw error
  return (data as FilmRow[]).map(row => ({
    ...publicFilm(row), published: row.published && row.directory_id !== null, revision: row.revision, directoryId: row.directory_id,
    videoName: row.video_name, playbackName: row.playback_name, externalAudioName: row.external_audio_name,
    videoFileId: row.video_file_id, externalAudioFileId: row.external_audio_file_id,
    subtitleFileIds: { en: row.subtitle_en_file_id, zh: row.subtitle_zh_file_id },
  }))
}

async function publishedFilm(filmId: string) {
  const account = await getBaiduAccountContext()
  const { data, error } = await scopedFilms(account).eq('id', filmId).eq('published', true).maybeSingle()
  if (error) throw error
  const film = data as FilmRow | null
  if (!film || !await directoryStillBound(account, film)) return null
  return { film, account }
}

export async function readTheaterFilm(filmId: string): Promise<TheaterPlaybackFilm | null> {
  const source = await publishedFilm(filmId)
  if (!source) return null
  return { ...publicFilm(source.film), videoAudioCodecs: source.film.video_audio_codecs,
    playbackAudioCodecs: source.film.playback_audio_codecs }
}

function checkSource(file: BaiduFileMetadata | null, directory: string, extensions: RegExp) {
  if (!file || !file.size || !file.path.startsWith(prefixFor(directory)) ||
      sourceName(file.path, directory).includes('/') || !withinTheaterRoot(file.path, directory) ||
      !extensions.test(file.path) || (!file.md5 && !file.modifiedAt)) throw Error('theater_invalid_source')
  return file
}

async function probeVideoAudio(account: Account, directory: string, id: string, name: string,
  fingerprint: BaiduFileFingerprint, signal: AbortSignal) {
  const format = theaterVideoFormat(name)
  if (format !== 'mp4' && format !== 'mkv') return null
  const probeSignal = AbortSignal.any([signal, AbortSignal.timeout(10_000)])
  async function read(offset: number, length: number) {
    probeSignal.throwIfAborted()
    const end = offset + length - 1
    const response = await fetchBaiduFileById(id, directory, `bytes=${offset}-${end}`, probeSignal,
      'video', account.accessToken, prefixFor(directory) + name, fingerprint, 'published', 10_000, theaterVideoExtension)
    if (!response?.body || response.status !== 206 ||
        response.headers.get('content-range') !== `bytes ${offset}-${end}/${fingerprint.size}`) {
      await response?.body?.cancel()
      throw Error('Invalid media range')
    }
    const reader = response.body.getReader()
    const bytes = Buffer.alloc(length)
    let position = 0
    try {
      while (position < length) {
        const chunk = await reader.read()
        if (chunk.done || chunk.value.length > length - position) throw Error('Invalid media range length')
        bytes.set(chunk.value, position)
        position += chunk.value.length
      }
      return bytes
    } finally {
      await reader.cancel().catch(() => {})
      reader.releaseLock()
    }
  }
  try {
    return format === 'mkv'
      ? readMatroskaAudioCodecs(await read(0, Math.min(fingerprint.size, 512 * 1024)))
      : await readMp4AudioCodecs(fingerprint.size, read)
  } catch {
    return null
  }
}

function fingerprintOf({ size, md5, modifiedAt }: BaiduFileMetadata): BaiduFileFingerprint {
  return { size, md5, modifiedAt }
}

async function readTheaterDirectory(account: Account, directoryId: string) {
  const { data, error } = await createAdminSupabase().from('baidu_sync_directories').select('path')
    .eq('id', directoryId).eq('account_id', account.accountId).maybeSingle()
  if (error) throw error
  const path: unknown = data?.path
  if (typeof path !== 'string' || !withinTheaterRoot(path, path)) throw Error('theater_invalid_source')
  return path
}

const mediaDirectoryTable = () => createAdminSupabase().from('theater_media_directories')

export async function readTheaterMediaDirectory(account: Account): Promise<TheaterMediaDirectory | null> {
  const { data, error } = await mediaDirectoryTable()
    .select('directory_id,revision,baidu_sync_directories!inner(path,account_id)')
    .eq('account_id', account.accountId).eq('baidu_sync_directories.account_id', account.accountId).maybeSingle()
  if (error) throw error
  if (!data) return null
  const bookmark = data.baidu_sync_directories as unknown as { path?: unknown } | null
  const path = bookmark?.path
  if (typeof path !== 'string' || !withinTheaterRoot(path, path)) return null
  return { directoryId: data.directory_id, path, revision: data.revision }
}

export async function saveTheaterMediaDirectory(
  account: Account, directoryId: string, revision: string | null, signal: AbortSignal,
): Promise<TheaterMediaDirectory> {
  const current = await readTheaterMediaDirectory(account)
  if (current?.directoryId === directoryId) return current
  if ((current?.revision ?? null) !== revision) throw Error('theater_directory_setting_conflict')

  const path = await readTheaterDirectory(account, directoryId)
  await readBaiduDirectoryPage(account.accessToken, path, 0, 1, signal)
  await requireCurrentTheaterAccount(account)
  if (await readTheaterDirectory(account, directoryId) !== path) throw Error('theater_directory_setting_conflict')
  signal.throwIfAborted()

  const next = { account_id: account.accountId, directory_id: directoryId, revision: crypto.randomUUID() }
  const result = current
    ? await mediaDirectoryTable().update(next).eq('account_id', account.accountId)
      .eq('revision', current.revision).select('revision').maybeSingle()
    : await mediaDirectoryTable().insert(next).select('revision').maybeSingle()
  if (result.error?.code === '23503') throw Error('baidu_directory_missing')
  if (result.error && result.error.code !== '23505') throw result.error
  if (result.data) return { directoryId, path, revision: result.data.revision }

  const latest = await readTheaterMediaDirectory(account)
  if (latest?.directoryId === directoryId) return latest
  throw Error('theater_directory_setting_conflict')
}

export async function readTheaterDirectoryInventory(
  account: Account, directoryId: string, signal: AbortSignal, rebindFilmId?: string,
): Promise<TheaterDirectoryInventory> {
  const root = await readTheaterDirectory(account, directoryId)
  let rebindVideoId: string | undefined
  if (rebindFilmId) {
    const { data, error } = await scopedFilms(account).eq('id', rebindFilmId).abortSignal(signal).maybeSingle()
    if (error) throw error
    if (!data) throw Error('theater_conflict')
    rebindVideoId = data.video_file_id
  }
  const visited = new Set([root])
  const folders = [root]
  const videos = new Map<string, TheaterDirectoryFile>()
  const subtitles = new Map<string, TheaterDirectoryFile>()
  const audio = new Map<string, TheaterDirectoryFile>()
  const pageSize = 500

  async function scan(directory: string) {
    for (let offset = 0; ; offset += pageSize) {
      signal.throwIfAborted()
      const rows = await readBaiduDirectoryPage(account.accessToken, directory, offset, pageSize, signal)
      for (const row of rows) {
        if (typeof row.path !== 'string' || !row.path.startsWith(prefixFor(directory)) ||
            !withinTheaterRoot(row.path, root)) continue
        const name = sourceName(row.path, directory)
        if (!name || name.includes('/')) continue
        if (row.isdir === 1 && !visited.has(row.path)) {
          visited.add(row.path)
          folders.push(row.path)
        }
        if (row.isdir !== 0) continue
        const kind = videoInventoryPattern.test(name) ? videos : subtitlePattern.test(name) ? subtitles
          : theaterAudioExtension.test(name) ? audio : null
        if (!kind) continue
        const fileId = exactBaiduId(row.fs_id)
        kind.set(fileId, { fileId, name, folder: directory === root ? '' : sourceName(directory, root) })
      }
      if (rows.length < pageSize) return
    }
  }

  for (let start = 0; start < folders.length;) {
    const batch = folders.slice(start, start + 4)
    start += batch.length
    await Promise.all(batch.map(scan))
  }
  const copies = new Set<string>()
  for (const file of videos.values()) {
    const format = theaterVideoFormat(file.name)
    if (format === 'mkv' || format === 'rmvb') copies.add(`${file.folder}/${theaterPlaybackCopyName(file.name)}`)
  }
  for (const file of videos.values()) {
    if (file.fileId !== rebindVideoId && copies.has(`${file.folder}/${file.name}`)) videos.delete(file.fileId)
  }
  let afterId: string | undefined
  while (videos.size) {
    signal.throwIfAborted()
    let query = filmTable().select('id,video_file_id')
      .eq('account_id', account.accountId).eq('account_generation', account.generation)
      .is('archived_at', null).not('directory_id', 'is', null).order('id').limit(pageSize).abortSignal(signal)
    if (rebindFilmId) query = query.neq('id', rebindFilmId)
    if (afterId) query = query.gt('id', afterId)
    const { data, error } = await query
    if (error) throw error
    for (const film of data) videos.delete(film.video_file_id)
    if (data.length < pageSize) break
    afterId = data[data.length - 1].id
  }
  await requireCurrentTheaterAccount(account)
  if (await readTheaterDirectory(account, directoryId) !== root) throw Error('theater_conflict')
  signal.throwIfAborted()
  const byPath = (a: TheaterDirectoryFile, b: TheaterDirectoryFile) =>
    a.folder.localeCompare(b.folder, 'zh-CN') || a.name.localeCompare(b.name, 'zh-CN', { numeric: true })
  return { videos: [...videos.values()].sort(byPath), subtitles: [...subtitles.values()].sort(byPath),
    audio: [...audio.values()].sort(byPath) }
}

async function requireCurrentTheaterAccount(account: Account) {
  const current = await getBaiduAccountContext()
  if (current.generation !== account.generation || current.accountId !== account.accountId)
    throw Error('baidu_account_changed')
}

export async function readTheaterSubtitleBytes(
  account: Account, directory: string, id: string, name: string, fingerprint: BaiduFileFingerprint, signal: AbortSignal,
) {
  if (fingerprint.size > maxSubtitleBytes) throw Error('theater_subtitle_too_long')
  const response = await fetchBaiduFileById(id, directory, null, signal, 'material', account.accessToken,
    prefixFor(directory) + name, fingerprint)
  if (!response?.body || response.status !== 200) {
    await response?.body?.cancel()
    throw Error('theater_file_missing')
  }
  const reader = response.body.getReader()
  const chunks: Uint8Array[] = []
  let size = 0
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      size += value.byteLength
      if (size > maxSubtitleBytes) {
        await reader.cancel()
        throw Error('theater_subtitle_too_long')
      }
      chunks.push(value)
    }
  } finally {
    reader.releaseLock()
  }
  return Buffer.concat(chunks)
}

export function decodeTheaterSubtitle(buffer: Uint8Array) {
  let decoded: string
  if (buffer[0] === 0xff && buffer[1] === 0xfe) decoded = new TextDecoder('utf-16le').decode(buffer)
  else if (buffer[0] === 0xfe && buffer[1] === 0xff) decoded = new TextDecoder('utf-16be').decode(buffer)
  else {
    try { decoded = new TextDecoder('utf-8', { fatal: true }).decode(buffer) }
    catch { decoded = new TextDecoder('gb18030').decode(buffer) }
  }
  return decoded
}

async function subtitleFile(
  account: Account, directory: string, id: string, name: string, fingerprint: BaiduFileFingerprint, signal: AbortSignal,
) {
  const bytes = await readTheaterSubtitleBytes(account, directory, id, name, fingerprint, signal)
  return parseTheaterSubtitles(decodeTheaterSubtitle(bytes), name)
}

export async function saveTheaterFilm(account: Account, input: {
  title: string
  directoryId: string
  videoId: string
  enId: string | null
  zhId: string | null
  audioId: string | null
}, signal: AbortSignal, binding?: { id: string; revision: string }) {
  const [source, englishMeta, chineseMeta, audioMeta] = await Promise.all([
    readTheaterGenerationSource(account, input),
    input.enId ? readBaiduFileMetadata(exactBaiduId(input.enId), account.accessToken) : null,
    input.zhId ? readBaiduFileMetadata(exactBaiduId(input.zhId), account.accessToken) : null,
    input.audioId ? readBaiduFileMetadata(exactBaiduId(input.audioId), account.accessToken) : null,
  ])
  const { root, directory, video } = source
  const en = input.enId ? checkSource(englishMeta, directory, subtitlePattern) : null
  const zh = input.zhId ? checkSource(chineseMeta, directory, subtitlePattern) : null
  const audio = input.audioId ? checkSource(audioMeta, directory, theaterAudioExtension) : null
  const files = { video: fingerprintOf(video), en: en ? fingerprintOf(en) : null, zh: zh ? fingerprintOf(zh) : null,
    audio: audio ? fingerprintOf(audio) : null }
  const videoName = sourceName(video.path, directory)
  const [codecs] = await Promise.all([
    audio ? probeVideoAudio(account, directory, video.id, videoName, files.video, signal) : null,
    ...[en, zh].map(file => file && subtitleFile(account, directory, file.id,
      sourceName(file.path, directory), fingerprintOf(file), signal)),
  ] as const)
  await requireCurrentTheaterAccount(account)
  if (await readTheaterDirectory(account, input.directoryId) !== root) throw Error('theater_conflict')
  signal.throwIfAborted()
  const sources = {
    title: input.title,
    directory_id: input.directoryId, directory_path: directory,
    video_file_id: video.id, video_name: videoName, video_audio_codecs: codecs,
    external_audio_file_id: audio?.id ?? null, external_audio_name: audio ? sourceName(audio.path, directory) : null,
    subtitle_en_file_id: en?.id ?? null, subtitle_en_name: en ? sourceName(en.path, directory) : null,
    subtitle_zh_file_id: zh?.id ?? null, subtitle_zh_name: zh ? sourceName(zh.path, directory) : null,
    file_fingerprints: files,
  }
  if (binding) {
    const { data, error } = await filmTable().update({
      ...sources, published: false, revision: crypto.randomUUID(),
      playback_file_id: null, playback_name: null, playback_audio_codecs: null,
    }).eq('account_id', account.accountId).eq('account_generation', account.generation)
      .eq('id', binding.id).eq('revision', binding.revision).is('archived_at', null).select('id').maybeSingle()
    if (error?.code === '23505') throw Error('theater_duplicate')
    if (error?.message === 'theater_rebind_pending_subtitles') throw Error(error.message)
    if (error) throw error
    if (!data) throw Error('theater_conflict')
    return
  }
  const { error } = await filmTable().insert({
    ...sources, account_id: account.accountId, account_generation: account.generation,
  })
  if (error?.code === '23505') throw Error('theater_duplicate')
  if (error) throw error
}

export async function archiveTheaterFilm(account: Account, id: string, revision: string) {
  const { data, error } = await filmTable().update({
    archived_at: new Date().toISOString(), published: false, revision: crypto.randomUUID(),
  }).eq('account_id', account.accountId).eq('account_generation', account.generation)
    .eq('id', id).eq('revision', revision).is('archived_at', null).select('id').maybeSingle()
  if (error) throw error
  if (!data) throw Error('theater_conflict')
}

export async function readTheaterAudioSelection(account: Account, id: string, signal: AbortSignal): Promise<TheaterAudioSelection> {
  const { data, error } = await scopedFilms(account).eq('id', id).maybeSingle()
  if (error) throw error
  const film = data as FilmRow | null
  if (!film || !await directoryStillBound(account, film)) throw Error('theater_conflict')
  const directory = film.directory_path
  const files = new Map<string, TheaterDirectoryFile>()
  const pageSize = 500
  for (let offset = 0; ; offset += pageSize) {
    signal.throwIfAborted()
    const rows = await readBaiduDirectoryPage(account.accessToken, directory, offset, pageSize, signal)
    for (const row of rows) {
      if (row.isdir !== 0 || typeof row.path !== 'string' || !withinTheaterRoot(row.path, directory)) continue
      const name = sourceName(row.path, directory)
      if (name.includes('/') || !theaterAudioExtension.test(name)) continue
      const fileId = exactBaiduId(row.fs_id)
      files.set(fileId, { fileId, name, folder: '' })
    }
    if (rows.length < pageSize) break
  }
  await requireCurrentTheaterAccount(account)
  if (!await directoryStillBound(account, film)) throw Error('theater_conflict')
  signal.throwIfAborted()
  const selectedId = film.external_audio_file_id
  if (selectedId && film.external_audio_name && !files.has(selectedId))
    files.set(selectedId, { fileId: selectedId, name: film.external_audio_name + '（网盘中未找到）', folder: '' })
  return { files: [...files.values()].sort((a, b) => a.name.localeCompare(b.name, 'zh-CN', { numeric: true })),
    selectedId, revision: film.revision }
}

export async function setTheaterExternalAudio(account: Account, id: string, revision: string,
  audioId: string | null, signal: AbortSignal) {
  const { data, error } = await scopedFilms(account).eq('id', id).eq('revision', revision).maybeSingle()
  if (error) throw error
  const film = data as FilmRow | null
  if (!film || !await directoryStillBound(account, film)) throw Error('theater_conflict')
  const directory = film.directory_path
  const audio = audioId ? checkSource(await readBaiduFileMetadata(audioId, account.accessToken), directory, theaterAudioExtension) : null
  const original = film.file_fingerprints.video
  const copy = film.file_fingerprints.playback
  const [videoCodecs, playbackCodecs] = await Promise.all([
    film.video_audio_codecs ?? (audio && original
      ? probeVideoAudio(account, directory, film.video_file_id, film.video_name, original, signal) : null),
    film.playback_audio_codecs ?? (audio && copy && film.playback_file_id && film.playback_name
      ? probeVideoAudio(account, directory, film.playback_file_id, film.playback_name, copy, signal) : null),
  ])
  await requireCurrentTheaterAccount(account)
  if (!await directoryStillBound(account, film)) throw Error('theater_conflict')
  signal.throwIfAborted()
  const name = audio ? sourceName(audio.path, directory) : null
  const nextRevision = crypto.randomUUID()
  const result = await filmTable().update({
    external_audio_file_id: audio?.id ?? null, external_audio_name: name,
    video_audio_codecs: videoCodecs, playback_audio_codecs: playbackCodecs,
    file_fingerprints: { ...film.file_fingerprints, audio: audio ? fingerprintOf(audio) : null },
    revision: nextRevision,
  }).eq('account_id', account.accountId).eq('account_generation', account.generation)
    .eq('id', id).eq('revision', revision).select('id').maybeSingle()
  if (result.error) throw result.error
  if (!result.data) throw Error('theater_conflict')
  return { revision: nextRevision, externalAudioName: name, externalAudioFileId: audio?.id ?? null }
}

function subtitleNameMatch(videoStem: string, name: string): { language: TheaterLanguage | null } | null {
  const stem = name.replace(/\.(srt|vtt|ass)$/i, '').normalize('NFKC').toLowerCase().trim()
  if (stem === videoStem) return { language: null }
  if (!stem.startsWith(videoStem)) return null
  const suffix = stem.slice(videoStem.length)
  const separator = /^[. _(\[【-]+/.exec(suffix)
  if (!separator) return null
  const label = suffix.slice(separator[0].length).replace(/\.(?:baidu-ai|rosie-asr)(?:\.[a-f0-9]{16})?$/, '')
    .replace(/[)\]】 ]+$/, '').replace(/_/g, '-')
  if (/^(en(?:-(?:us|gb|uk))?|eng|english|英文(?:字幕)?|英语(?:字幕)?)$/.test(label))
    return { language: 'en' }
  if (/^(zh(?:-(?:cn|tw|hk|hans|hant))?|cn|chs|cht|sc|tc|zho|chi|chinese|(?:简体|繁体)?中文(?:字幕)?|简体|繁体|简中|繁中)$/.test(label))
    return { language: 'zh' }
  if (/^(双语(?:字幕)?|中英(?:双语)?|中英字幕|英中|双字|bilingual|original|en-zh|zh-en|chs-eng)$/.test(label))
    return { language: null }
  return null
}

export async function readTheaterGenerationSource(account: Account, input: { directoryId: string; videoId: string }) {
  const root = await readTheaterDirectory(account, input.directoryId)
  const file = await readBaiduFileMetadata(input.videoId, account.accessToken)
  if (!file || !withinTheaterRoot(file.path, root) || file.path === root) throw Error('theater_invalid_source')
  const directory = file.path.slice(0, file.path.lastIndexOf('/')) || '/'
  const video = checkSource(file, directory, theaterVideoExtension)
  return { root, directory, video }
}

export async function matchTheaterSubtitles(account: Account, input: {
  directoryId: string
  videoId: string
}, signal: AbortSignal): Promise<TheaterSubtitleMatchResult> {
  const { root, directory, video } = await readTheaterGenerationSource(account, input)
  const videoStem = theaterVideoStem(sourceName(video.path, directory)).normalize('NFKC').toLowerCase().trim()
  const candidates: Pick<MatchedTheaterSubtitle, 'language' | 'fileId' | 'name'>[] = []
  const pageSize = 500

  for (let offset = 0; ; offset += pageSize) {
    if (offset >= 10_000) throw Error('theater_directory_too_large')
    const entries = await readBaiduDirectoryPage(account.accessToken, directory, offset, pageSize, signal)
    for (const entry of entries) {
      if (entry.isdir !== 0 || typeof entry.path !== 'string' || !entry.path.startsWith(prefixFor(directory)) ||
          isPrivateProjectPath(entry.path)) continue
      const name = sourceName(entry.path, directory)
      if (name.includes('/') || !subtitlePattern.test(name)) continue
      const match = subtitleNameMatch(videoStem, name)
      if (match) candidates.push({ fileId: exactBaiduId(entry.fs_id), name, language: match.language })
    }
    if (entries.length < pageSize) break
  }

  // The provider may return a repeated row if the folder changes during paging.
  const unique = [...new Map(candidates.map(candidate => [candidate.fileId, candidate])).values()]
  const previews = unique.slice(0, 8)
  const outcomes = await Promise.allSettled(previews.map(async (candidate): Promise<MatchedTheaterSubtitle> => {
    const file = checkSource(await readBaiduFileMetadata(candidate.fileId, account.accessToken), directory, subtitlePattern)
    if (file.path !== prefixFor(directory) + candidate.name) throw Error('theater_file_missing')
    const cues = await subtitleFile(account, directory, file.id, candidate.name, fingerprintOf(file), signal)
    return { ...candidate, cueCount: cues.length, preview: cues[0].text.slice(0, 180) }
  }))
  signal.throwIfAborted()
  await requireCurrentTheaterAccount(account)
  const [currentDirectory, currentVideo] = await Promise.all([
    readTheaterDirectory(account, input.directoryId),
    readBaiduFileMetadata(video.id, account.accessToken),
  ])
  if (currentDirectory !== root) throw Error('theater_conflict')
  if (!currentVideo || currentVideo.path !== video.path || currentVideo.size !== video.size ||
      currentVideo.md5 !== video.md5 || currentVideo.modifiedAt !== video.modifiedAt) throw Error('theater_file_missing')
  signal.throwIfAborted()

  const tracks = outcomes.flatMap(outcome => outcome.status === 'fulfilled' ? [outcome.value] : [])
  const suggested: TheaterSubtitleMatchResult['suggested'] = {}
  for (const language of theaterSubtitleLanguages) {
    const options = unique.filter(candidate => candidate.language === language)
    if (options.length !== 1) continue
    const verified = tracks.find(track => track.fileId === options[0].fileId)
    if (verified) suggested[language] = verified.fileId
  }
  return {
    tracks,
    suggested,
    failedCount: previews.length - tracks.length,
    remainingCount: unique.length - previews.length,
  }
}

export async function setTheaterPublication(account: Account, id: string, revision: string, published: boolean) {
  if (published) {
    const { data, error } = await scopedFilms(account).eq('id', id).eq('revision', revision).maybeSingle()
    if (error) throw error
    const film = data as FilmRow | null
    if (!film) throw Error('theater_conflict')
    if (!await directoryStillBound(account, film)) throw Error('theater_file_missing')
    const sources = [
      ['video', film.video_file_id, film.video_name],
      ['playback', film.playback_file_id, film.playback_name],
      ['audio', film.external_audio_file_id, film.external_audio_name],
      ['en', film.subtitle_en_file_id, film.subtitle_en_name],
      ['zh', film.subtitle_zh_file_id, film.subtitle_zh_name],
    ] as const
    await Promise.all(sources.map(async ([kind, fileId, name]) => {
      if (!fileId || !name) return
      const file = await readBaiduFileMetadata(fileId, account.accessToken)
      const expected = film.file_fingerprints[kind]
      if (!file || !expected || file.path !== prefixFor(film.directory_path) + name ||
          file.size !== expected.size || file.md5 !== expected.md5 || file.modifiedAt !== expected.modifiedAt)
        throw Error('theater_file_missing')
    }))
  }
  const { data, error } = await filmTable().update({ published, revision: crypto.randomUUID() })
    .eq('account_id', account.accountId).eq('account_generation', account.generation).eq('id', id)
    .eq('revision', revision).is('archived_at', null).select('id').maybeSingle()
  if (error?.code === '23505') throw Error('theater_duplicate')
  if (error) throw error
  if (!data) throw Error('theater_conflict')
}

export async function findTheaterPlaybackCopy(account: Account, directory: string, videoName: string) {
  const name = theaterPlaybackCopyName(videoName)
  const path = prefixFor(directory) + name
  const entry = await findProjectFile(account.accessToken, path)
  if (!entry) return null
  const copy = checkSource(await readBaiduFileMetadata(exactBaiduId(entry.fs_id), account.accessToken), directory, /\.mp4$/i)
  if (copy.path !== path) throw Error('theater_playback_copy_missing')
  return { copy, name }
}

export async function attachTheaterPlaybackCopy(account: Account, id: string, revision: string, signal: AbortSignal) {
  const { data, error } = await scopedFilms(account).eq('id', id).eq('revision', revision).maybeSingle()
  if (error) throw error
  const film = data as FilmRow | null
  if (!film) throw Error('theater_conflict')
  const format = theaterVideoFormat(film.video_name)
  if (!film.directory_id || (format !== 'mkv' && format !== 'rmvb') || !await directoryStillBound(account, film))
    throw Error('theater_invalid_source')
  const result = await findTheaterPlaybackCopy(account, film.directory_path, film.video_name)
  if (!result) throw Error('theater_playback_copy_missing')
  const { copy, name } = result
  const codecs = film.external_audio_file_id
    ? await probeVideoAudio(account, film.directory_path, copy.id, name, fingerprintOf(copy), signal) : null
  await requireCurrentTheaterAccount(account)
  if (!await directoryStillBound(account, film)) throw Error('theater_invalid_source')
  signal.throwIfAborted()
  const updated = await filmTable().update({
    playback_file_id: copy.id, playback_name: name,
    playback_audio_codecs: codecs,
    file_fingerprints: { ...film.file_fingerprints, playback: fingerprintOf(copy) }, revision: crypto.randomUUID(),
  }).eq('account_id', account.accountId).eq('account_generation', account.generation)
    .eq('id', id).eq('revision', revision).select('id').maybeSingle()
  if (updated.error) throw updated.error
  if (!updated.data) throw Error('theater_conflict')
}

export async function streamTheaterAudio(filmId: string, range: string | null, signal: AbortSignal) {
  const source = await publishedFilm(filmId)
  if (!source) return null
  const { account, film } = source
  const { external_audio_file_id: id, external_audio_name: name } = film
  const fingerprint = film.file_fingerprints.audio
  const contentType = name ? theaterAudioMime(name) : undefined
  if (!id || !name || !fingerprint || !contentType) return null
  const upstream = await fetchBaiduFileById(id, film.directory_path, range, signal, 'audio', account.accessToken,
    prefixFor(film.directory_path) + name, fingerprint)
  return upstream ? { upstream, contentType } : null
}

export async function streamTheaterFilm(filmId: string, range: string | null, signal: AbortSignal, playbackCopy = false) {
  const source = await publishedFilm(filmId)
  if (!source) return null
  const { account, film } = source
  const id = playbackCopy ? film.playback_file_id : film.video_file_id
  const name = playbackCopy ? film.playback_name : film.video_name
  const fingerprint = film.file_fingerprints[playbackCopy ? 'playback' : 'video']
  const format = name ? theaterVideoFormat(name) : undefined
  if (!id || !name || !fingerprint || !format || format === 'rmvb') return null
  const upstream = await readVideoRange(range, fingerprint.size, segment => fetchBaiduFileById(
    id, film.directory_path, segment, signal, 'video', account.accessToken,
    prefixFor(film.directory_path) + name, fingerprint, 'published', 120_000, theaterVideoExtension,
  ))
  return upstream ? { upstream, contentType: theaterVideoMime[format] } : null
}

export async function readTheaterHlsContext(filmId: string) {
  const source = await publishedFilm(filmId)
  if (!source || theaterVideoFormat(source.film.video_name) === 'mp4') return null
  const { account, film } = source
  const expected = film.file_fingerprints.video
  if (!expected) return null
  return {
    filmId, revision: film.revision, accountGeneration: account.generation, token: account.accessToken,
    videoId: film.video_file_id, path: prefixFor(film.directory_path) + film.video_name, expected,
  }
}

export const readTheaterSubtitleSource = publishedFilm
export type TheaterSubtitleSource = NonNullable<Awaited<ReturnType<typeof readTheaterSubtitleSource>>>

export function theaterSubtitleBindings(film: FilmRow, language: TheaterLanguage) {
  const id = language === 'en' ? film.subtitle_en_file_id : film.subtitle_zh_file_id
  const name = language === 'en' ? film.subtitle_en_name : film.subtitle_zh_name
  const fingerprint = film.file_fingerprints[language]
  return id && name && fingerprint ? { id, name, fingerprint, path: prefixFor(film.directory_path) + name } : null
}

export async function verifyTheaterSubtitleFilm({ film, account }: TheaterSubtitleSource) {
  await requireCurrentTheaterAccount(account)
  const { data, error } = await scopedFilms(account).eq('id', film.id).eq('revision', film.revision)
    .eq('published', true).maybeSingle()
  if (error) throw error
  if (!data || !await directoryStillBound(account, film)) throw Error('theater_subtitle_source_conflict')
}
