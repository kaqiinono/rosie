#!/usr/bin/env node
// Immutable objects. Publish the snapshot catalog only once every referenced file has been read back.
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { gzipSync } from 'node:zlib'
import { getProjectStorageAccount } from '../../lib/project-storage-account.mjs'
import {
  downloadProjectObject, ensureProjectDirectory, findProjectFile, putProjectObject, sha256,
} from '../../../apps/web/src/lib/baidu-project-transfer.mjs'

const source = fileURLToPath(new URL('../../../apps/web/story-library/', import.meta.url))
const root = '/airosie/project/reading/stories/_backups'
const { values } = parseArgs({ options: {
  project: { type: 'string' }, concurrency: { type: 'string', default: '5' },
} })
const concurrency = Number(values.concurrency)
const origin = process.env.NEXT_PUBLIC_SUPABASE_URL
const key = process.env.SUPABASE_SERVICE_ROLE_KEY
if (!/^[a-z0-9]{20}$/.test(values.project ?? '') || origin !== 'https://' + values.project + '.supabase.co' ||
    !key || !Number.isInteger(concurrency) || concurrency < 1 || concurrency > 8) {
  throw Error('Pass --project <configured Supabase ref> [--concurrency 1–8] with the web environment loaded.')
}

async function database(table, params, rows) {
  const url = new URL('/rest/v1/' + table, origin)
  url.search = new URLSearchParams(params)
  const response = await fetch(url, {
    method: rows ? 'POST' : 'GET', redirect: 'error', signal: AbortSignal.timeout(30_000),
    headers: { apikey: key, Authorization: 'Bearer ' + key, 'Content-Type': 'application/json',
      Prefer: 'resolution=merge-duplicates,return=representation' },
    body: rows ? JSON.stringify(rows) : undefined,
  })
  if (!response.ok) throw Error('story_db_' + table + '_' + response.status)
  return response.json()
}

async function retry(action) {
  for (let attempt = 0; ; attempt++) {
    try { return await action() } catch (error) {
      if (attempt >= 3 || /conflict|mismatch|changed/.test(error.message)) throw error
      await sleep(1200 * 2 ** attempt + Math.random() * 500)
    }
  }
}

async function storeVerified(token, path, bytes) {
  return retry(async () => {
    let file = await findProjectFile(token, path)
    if (!file) {
      await putProjectObject(token, path, bytes)
      file = await findProjectFile(token, path)
    }
    if (!file) throw Error('story_file_pending')
    const id = String(file.fs_id)
    if (Number(file.size) !== bytes.length) throw Error('story_file_conflict')
    const response = await downloadProjectObject(token, path, AbortSignal.timeout(45_000), id)
    if (!response || sha256(new Uint8Array(await response.arrayBuffer())) !== sha256(bytes)) {
      throw Error('story_file_mismatch')
    }
    return id
  })
}

async function backup() {
  const json = await readFile(resolve(source, 'catalog.json'))
  const catalog = JSON.parse(json.toString('utf8'))
  if (catalog.format !== 1 || !catalog.series?.length) throw Error('story_invalid_catalog')
  const snapshot = gzipSync(json)
  const seriesRows = [], jobs = []
  for (const [order, series] of catalog.series.entries()) {
    const { slug, title, author, description, language, seasonNumber, volumes } = series
    if (!/^[a-z0-9-]{1,120}$/.test(slug) || !volumes.length) throw Error('story_invalid_series')
    seriesRows.push({ slug, title, author, description, language, season_number: seasonNumber ?? null, sort_order: order })
    for (const [sort_order, { version, ...contents }] of volumes.entries()) {
      if (!/^[a-z0-9-]{1,120}$/.test(contents.slug) || !/^[a-f0-9]{64}$/.test(version) ||
          contents.chapters.some(ch => 'paragraphs' in ch || 'pinyin' in ch || 'glossary' in ch)) {
        throw Error('story_invalid_directory')
      }
      jobs.push({ series_slug: slug, slug: contents.slug, version, sort_order, contents })
    }
  }
  const account = await getProjectStorageAccount(process.env)
  const current = async () => {
    const [row] = await database('baidu_oauth_credentials', { id: 'eq.primary', select: 'account_id,account_generation' })
    if (!row?.account_id || row.account_generation !== account.key) throw Error('story_account_changed')
    return row.account_id
  }
  const account_id = await current()
  console.log('Story backup:', jobs.length, 'volumes,', seriesRows.length, 'series')
  await retry(() => ensureProjectDirectory(account.token, root))
  const completed = []
  let cursor = 0, failure
  await Promise.all(Array.from({ length: concurrency }, async () => {
    while (!failure && cursor < jobs.length) {
      const job = jobs[cursor++]
      const { series_slug: series, slug, version } = job
      try {
        const bytes = await readFile(resolve(source, series, slug + '.json.gz'))
        if (sha256(bytes) !== version) throw Error('story_local_mismatch')
        const path = root + '/' + series + '/' + slug + '-' + version + '.json.gz'
        const file_id = await storeVerified(account.token, path, bytes)
        completed.push({ ...job, account_id, file_id })
        if (completed.length % 10 === 0 || completed.length === jobs.length) {
          console.log('SHA-256 read-back', completed.length + '/' + jobs.length)
        }
        await sleep(180)
      } catch (error) {
        console.error('Stopped at', series + '/' + slug)
        failure = error
      }
    }
  }))
  if (failure) throw failure
  if (await current() !== account_id) throw Error('story_account_changed')
  const path = root + '/catalog-' + sha256(snapshot) + '.json.gz'
  await storeVerified(account.token, path, snapshot)
  console.log('Verified snapshot:', path)
  const series = await database('story_series', { on_conflict: 'account_id,slug', select: 'slug' },
    seriesRows.map(row => ({ ...row, account_id })))
  const books = await database('story_volumes', { on_conflict: 'account_id,series_slug,slug', select: 'series_slug,slug,file_id,version' }, completed)
  if (series.length !== seriesRows.length || books.length !== completed.length ||
      completed.some(row => !books.some(book => book.series_slug === row.series_slug && book.slug === row.slug &&
        book.version === row.version && book.file_id === row.file_id))) throw Error('story_index_mismatch')
  console.log('Recorded verified backup index:', series.length, 'series,', books.length, 'volumes')
}

backup().catch(error => {
  // Fetch errors can contain signed URLs. Never print requests or causes.
  const safe = /^(story_|baidu_project_)\w+$/.test(error.message)
  console.error(safe ? error.message : error.cause?.code || error.code || error.name)
  process.exitCode = 1
})
