import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, writeFileSync } from 'node:fs'
import { basename, dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { gunzipSync, gzipSync } from 'node:zlib'
import { createJiti } from 'jiti'

const root = fileURLToPath(new URL('../../../', import.meta.url))
const output = join(root, 'apps/web/story-library')
const jiti = createJiti(import.meta.url, { fsCache: false })
const { storyVolumeContents } = await jiti.import(join(root, 'packages/english/src/utils/story-types.ts'))
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex')

function slug(value) {
  if (typeof value !== 'string' || !/^[a-z0-9-]+$/.test(value)) throw Error('Invalid story slug')
  return value
}

function readTimings(series, volume) {
  const dir = join(root, 'apps/web/public/story-timings', series, volume)
  if (!existsSync(dir)) return {}
  const names = readdirSync(dir, { withFileTypes: true })
    .filter(entry => entry.isFile() && !entry.name.startsWith('.') && /\.(?:json|vtt)$/.test(entry.name))
    .map(entry => entry.name).sort()
  return Object.fromEntries(names.map(name => [name, readFileSync(join(dir, name), 'utf8')]))
}

async function* sourceBooks() {
  const { storySeries } = await jiti.import(join(root, 'packages/english/src/utils/story-data.ts'))
  for (const [seriesOrder, { volumes, ...series }] of storySeries.entries()) {
    for (const [volumeOrder, volume] of volumes.entries()) {
      const manifest = { format: 1, series, seriesOrder, volumeOrder }
      const timings = readTimings(slug(series.slug), slug(volume.slug))
      const bytes = gzipSync(JSON.stringify({ manifest, volume, timings }))
      yield { manifest, volume, timings, bytes }
    }
  }
}

function readBackup(path, expectedHash) {
  const bytes = readFileSync(path)
  if (sha256(bytes) !== expectedHash) throw Error(`Backup checksum mismatch: ${path}`)
  return bytes
}

function* backupBooks(directory, catalog) {
  if (catalog.format !== 1 || !Array.isArray(catalog.series)) throw Error('Invalid backup catalog')
  for (const [seriesOrder, series] of catalog.series.entries()) {
    const folder = join(directory, slug(series.slug))
    for (const [volumeOrder, entry] of series.volumes.entries()) {
      const version = entry.version
      if (typeof version !== 'string' || !/^[a-f0-9]{64}$/.test(version)) throw Error('Invalid book version')
      const path = join(folder, `${slug(entry.slug)}-${version}.json.gz`)
      const bytes = readBackup(path, version)
      const { manifest, volume, timings } = JSON.parse(gunzipSync(bytes, { maxOutputLength: 64 * 1024 ** 2 }).toString('utf8'))
      if (manifest.format !== 1 || manifest.series.slug !== series.slug || volume.slug !== entry.slug ||
          manifest.seriesOrder !== seriesOrder || manifest.volumeOrder !== volumeOrder) {
        throw Error(`Backup manifest mismatch: ${path}`)
      }
      yield { manifest, volume, timings, bytes }
    }
  }
}

function write(path, bytes) {
  if (existsSync(path) && readFileSync(path).equals(bytes)) return
  mkdirSync(dirname(path), { recursive: true })
  const tmp = `${path}.${process.pid}.tmp`
  writeFileSync(tmp, bytes)
  renameSync(tmp, path)
}

async function publish(books, expectedIndex) {
  const catalog = { format: 1, series: [] }
  const files = new Map()
  const stats = { volumes: 0, chapters: 0, timings: 0, bytes: 0 }
  for await (const { manifest, volume, timings, bytes } of books) {
    const { series, seriesOrder, volumeOrder } = manifest
    const path = join(output, slug(series.slug), slug(volume.slug) + '.json.gz')
    if (files.has(path)) throw Error(`Duplicate volume: ${path}`)
    if (seriesOrder === catalog.series.length) catalog.series.push({ ...series, volumes: [] })
    const entry = catalog.series[seriesOrder]
    if (entry?.slug !== series.slug || entry.volumes.length !== volumeOrder) throw Error('Invalid book order')
    entry.volumes.push({ ...storyVolumeContents(volume), version: sha256(bytes) })
    files.set(path, bytes)
    stats.volumes++
    stats.chapters += volume.chapters.length
    stats.timings += Object.keys(timings).length
    stats.bytes += bytes.length
  }
  if (!files.size) throw Error('Empty story library')
  const index = Buffer.from(JSON.stringify(catalog) + '\n')
  // Finish validating the entire snapshot before touching the current library.
  if (expectedIndex && !index.equals(expectedIndex)) throw Error('Reconstructed catalog differs from backup')
  for (const [path, bytes] of files) write(path, bytes)
  write(join(output, 'catalog.json'), index)
  console.log({ ...stats, series: catalog.series.length, catalogBytes: index.length })
}

const args = process.argv.slice(2)
if (args.length === 0) {
  await publish(sourceBooks())
} else if (args.length === 2 && args[0] === '--restore') {
  const path = resolve(args[1])
  const match = /^catalog-([a-f0-9]{64})\.json\.gz$/.exec(basename(path))
  if (!match) throw Error('Expected a catalog-<sha256>.json.gz snapshot')
  const index = gunzipSync(readBackup(path, match[1]), { maxOutputLength: 16 * 1024 ** 2 })
  await publish(backupBooks(dirname(path), JSON.parse(index.toString('utf8'))), index)
} else {
  throw Error('Usage: node scripts/tools/stories/pack-library.mjs [--restore <catalog-<sha256>.json.gz>]')
}
