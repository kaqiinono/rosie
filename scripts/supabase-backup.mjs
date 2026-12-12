#!/usr/bin/env node
import { execFile } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { basename, join, resolve } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { parseEnv, promisify } from 'node:util'
import { getBackupBaiduAccount } from './lib/baidu-backup-account.mjs'
import {
  backupRecipient, latestBackup, parseBackupName, requireAgeHeader, verifyManifest, verifyReceipt,
} from './lib/supabase-backup-archive.mjs'
import {
  downloadProjectObject, ensureProjectDirectory, listProjectDirectoryPage, putProjectObject, removeProjectObject, sha256,
} from '../apps/web/src/lib/baidu-project-transfer.mjs'

const project = 'ypiapdlbtwbvtpnwlvbx'
const destination = '/airosie/backup/supabase'
const root = resolve(import.meta.dirname, '..')
const command = process.argv[2] ?? 'backup'
const localEnv = command === 'verify' ? '' : await readFile(resolve(root, 'apps/web/.env.local'), 'utf8').catch(error => {
  if (error.code !== 'ENOENT') throw Error('backup_local_configuration_unreadable')
  return ''
})
const env = { ...parseEnv(localEnv), ...process.env }
env.NEXT_PUBLIC_SUPABASE_URL ??= `https://${project}.supabase.co`
const run = promisify(execFile)

async function retry(task) {
  for (let attempt = 0; ; attempt++) {
    try { return await task() }
    catch (error) {
      if (attempt === 2 || error.message.includes('conflict') || error.message.includes('uncertain')) throw error
      await delay(2000 * (attempt + 1))
    }
  }
}

async function baiduStep(step, task) {
  try {
    return await retry(task)
  } catch (error) {
    const detail = /^baidu_[a-zA-Z0-9_-]+$/.test(error.message) ? error.message
      : /^[A-Z][A-Z0-9_]+$/.test(error.cause?.code ?? '') ? error.cause.code
        : error.name === 'TimeoutError' ? 'timeout'
          : error.name === 'SyntaxError' ? 'invalid_response'
            : error instanceof TypeError ? 'network_error' : 'unavailable'
    throw Error(`backup_${step}_${detail}`)
  }
}

async function archiveConfiguration() {
  let url
  try {
    const pooler = env.SUPABASE_BACKUP_POOLER_URL ||
      (await readFile(resolve(root, 'supabase/.temp/pooler-url'), 'utf8')).trim()
    url = new URL(pooler)
  } catch {
    throw Error('backup_session_pooler_missing_or_invalid')
  }
  if (!['postgres:', 'postgresql:'].includes(url.protocol) || !url.hostname.endsWith('.pooler.supabase.com') ||
    url.port !== '5432' || decodeURIComponent(url.username) !== `rosie_backup.${project}` ||
    url.pathname !== '/postgres' || url.password || url.hash || (url.search && url.search !== '?sslmode=require')) {
    throw Error('backup_session_pooler_must_be_rosie_passwordless')
  }
  const password = env.SUPABASE_BACKUP_DB_PASSWORD
  if (!password) throw Error('backup_database_password_missing')
  return { PGHOST: url.hostname, PGPORT: url.port, PGUSER: decodeURIComponent(url.username),
    PGDATABASE: 'postgres', PGSSLMODE: 'require', PGPASSWORD: password }
}

const managedSchemas = [
  'information_schema', 'pg_*', '_analytics', '_realtime', '_supavisor', 'auth', 'etl',
  'extensions', 'pgbouncer', 'realtime', 'storage', 'supabase_functions', 'supabase_migrations',
  'cron', 'dbdev', 'graphql', 'graphql_public', 'net', 'pgmq', 'pgsodium', 'pgsodium_masks',
  'pgtle', 'repack', 'tiger', 'tiger_data', 'timescaledb_*', '_timescaledb_*', 'topology', 'vault',
]
const managedDataSchemas = [
  'information_schema', 'pg_*', 'graphql', 'graphql_public', 'pgsodium', 'pgsodium_masks',
  'pgtle', 'repack', 'tiger', 'tiger_data', 'timescaledb_*', '_timescaledb_*', 'topology',
  'vault', 'etl', 'extensions', 'pgbouncer', 'realtime', 'supabase_migrations', '_analytics', '_realtime', '_supavisor',
]
const excludeSchemas = schemas => schemas.flatMap(schema => ['--exclude-schema', schema])
const dataExclusions = ['auth.schema_migrations', 'storage.migrations', 'supabase_functions.migrations',
  'storage.buckets_vectors', 'storage.vector_indexes'].flatMap(table => ['--exclude-table', table])

const dumps = [
  ['roles-reference.sql', 'pg_dumpall', ['--roles-only', '--no-role-passwords']],
  ['schema.sql', 'pg_dump', ['--schema-only', '--no-owner', ...excludeSchemas(managedSchemas)]],
  ['data.sql', 'pg_dump', ['--data-only', ...excludeSchemas(managedDataSchemas), ...dataExclusions]],
  ['migration-history-schema.sql', 'pg_dump', ['--schema-only', '--no-owner', '--schema', 'supabase_migrations']],
  ['migration-history-data.sql', 'pg_dump', ['--data-only', '--schema', 'supabase_migrations']],
  ['auth-schema-reference.sql', 'pg_dump', ['--schema-only', '--schema', 'auth']],
  ['storage-schema-reference.sql', 'pg_dump', ['--schema-only', '--schema', 'storage']],
  ['vault-data.sql', 'pg_dump', ['--data-only', '--schema', 'vault']],
]

async function describeParts(directory) {
  const parts = []
  for (const [name] of dumps) {
    const bytes = await readFile(join(directory, name))
    parts.push({ name, bytes: bytes.length, sha256: sha256(bytes) })
  }
  return parts
}

async function runAge(args) {
  try {
    await run('age', args, { timeout: 5 * 60_000, env: { PATH: process.env.PATH } })
  } catch (error) {
    if (error.code === 'ENOENT') throw Error('backup_age_missing')
    throw Error(args[0] === '-d' ? 'backup_age_decryption_failed' : 'backup_age_encryption_failed')
  }
}

async function createArchive(directory, archiveName, createdAt, recipient) {
  if (recipient) {
    // Exercise the same binary and recipient before exporting any private data.
    await runAge(['-r', recipient, '-o', join(directory, 'probe.age'), '/dev/null'])
  } else {
    console.warn('Backup encryption is disabled. Configure SUPABASE_BACKUP_AGE_RECIPIENT.')
  }
  const config = await archiveConfiguration()
  const dockerEnv = Object.keys(config).flatMap(name => ['--env', name])
  const identity = `${process.getuid()}:${process.getgid()}`
  for (const [name, binary, flags] of dumps) {
    const output = join(directory, name)
    await retry(async () => {
      await rm(output, { force: true })
      try {
        await run('docker', ['run', '--rm', '--user', identity, '--volume', `${directory}:/backup`,
          ...dockerEnv, 'postgres:17.9-bookworm', binary, '--quote-all-identifiers',
          '--file', '/backup/' + name, ...flags], {
          env: { ...process.env, ...config }, timeout: 8 * 60_000, maxBuffer: 1024 * 1024,
        })
      } catch (error) {
        if (error.code === 'ENOENT') throw Error('backup_docker_missing')
        // Never print PostgreSQL/Docker output, which can include connection information.
        const log = error.stderr ?? ''
        const detail = /authentication failed|tenant or user not found/i.test(log) ? '_authentication'
          : /permission denied/i.test(log) ? '_permission' : /does not exist/i.test(log) ? '_missing_object' : ''
        throw Error(`backup_dump_${name.replace(/\.sql$/, '')}${detail}`)
      }
      if (!(await stat(output)).size) throw Error('backup_dump_empty')
    })
    console.log(`Exported ${name}`)
  }

  const parts = dumps.map(([name]) => name)
  const manifest = {
    project, createdAt, archiveName, format: 'rosie-supabase-logical-v1',
    sourceCommit: env.GITHUB_SHA ?? null,
    files: await describeParts(directory),
  }
  await writeFile(join(directory, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n')
  const archive = join(directory, archiveName)
  await run('tar', ['-czf', archive, '-C', directory, ...parts, 'manifest.json'])
  if (!recipient) return readFile(archive)
  await runAge(['-r', recipient, '-o', archive + '.age', archive])
  const encrypted = await readFile(archive + '.age')
  requireAgeHeader(encrypted)
  return encrypted
}

function parseBackup(entry) {
  const name = entry.path?.slice(destination.length + 1)
  const file = entry.isdir === 0 && entry.path === `${destination}/${name}` && parseBackupName(name)
  return file ? { path: entry.path, ...file } : null
}

async function listBackups(token) {
  const backups = []
  for (let offset = 0; ; offset += 1000) {
    const entries = await listProjectDirectoryPage(token, destination, offset)
    backups.push(...entries.map(parseBackup).filter(Boolean))
    if (entries.length < 1000) return backups
  }
}

async function backup() {
  const recipient = backupRecipient(env)
  const createdAt = new Date().toISOString()
  const archiveName = `rosie-supabase-${createdAt.replace(/[-:.]/g, '')}-${randomBytes(4).toString('hex')}.tar.gz`
  const name = recipient ? archiveName + '.age' : archiveName
  const directory = await mkdtemp(join(tmpdir(), 'rosie-supabase-backup-'))
  try {
    const bytes = await createArchive(directory, archiveName, createdAt, recipient)
    const account = await baiduStep('authorize', () => getBackupBaiduAccount(env))
    const { token } = account
    const target = `${destination}/${name}`
    const hash = sha256(bytes)
    await baiduStep('directory', () => ensureProjectDirectory(token, destination))
    console.log(`Uploading Baidu backup ${name} (${bytes.length} bytes)`)
    await baiduStep('archive', () => putProjectObject(token, target, bytes, { verify: true }))
    const current = await baiduStep('authorize', () => getBackupBaiduAccount(env))
    if (current.generation !== account.generation) throw Error('backup_baidu_account_changed')
    const marker = new TextEncoder().encode(`${hash}  ${name}\n`)
    await baiduStep('marker', () => putProjectObject(token, target + '.sha256', marker, { verify: true }))
    console.log(`Verified Baidu backup ${name} (${bytes.length} bytes, sha256 ${hash})`)

    const cutoff = Date.now() - 7 * 86400_000
    const expired = (await baiduStep('list', () => listBackups(token))).filter(entry => entry.time < cutoff)
    // Remove success markers before their archives; a stale marker must never imply recovery.
    expired.sort((a, b) => Number(b.marker) - Number(a.marker))
    for (const entry of expired) {
      await baiduStep('retention', () => removeProjectObject(token, entry.path))
    }
    if (expired.length) console.log(`Removed ${expired.length} expired backup files and markers`)
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
}

async function check() {
  const recipient = backupRecipient(env)
  const { token } = await baiduStep('authorize', () => getBackupBaiduAccount(env))
  const backups = await baiduStep('list', () => listBackups(token))
  const latest = latestBackup(backups, !!recipient)
  const download = path => baiduStep('download', async () => {
    const response = await downloadProjectObject(token, path)
    if (!response) throw Error('baidu_backup_missing')
    return Buffer.from(await response.arrayBuffer())
  })
  const marker = await download(latest.path + '.sha256')
  verifyReceipt(basename(latest.path), await download(latest.path), marker.toString('utf8'))
  console.log(`Latest verified backup: ${new Date(latest.time).toISOString()} (${latest.encrypted ? 'age' : 'unencrypted'})`)
}

// Offline only. No account, database connection or writes to the source directory.
async function verify(path, identity) {
  if (!path) throw Error('usage_verify_archive_and_optional_identity_file')
  const name = basename(path)
  const file = parseBackupName(name)
  if (!file || file.marker) throw Error('backup_invalid_archive')
  if (file.encrypted !== !!identity) throw Error('backup_identity_required_for_age_only')
  const bytes = await readFile(path)
  verifyReceipt(name, bytes, await readFile(path + '.sha256', 'utf8'))
  const directory = await mkdtemp(join(tmpdir(), 'rosie-supabase-verify-'))
  try {
    const input = join(directory, name)
    const archive = input.replace(/\.age$/, '')
    await writeFile(input, bytes)
    if (identity) await runAge(['-d', '-i', resolve(identity), '-o', archive, input])
    // Allow only the expected, flat set of regular files before unpacking.
    const expected = new Set([...dumps.map(([part]) => part), 'manifest.json'])
    const names = (await run('tar', ['-tzf', archive])).stdout.trimEnd().split('\n')
    const details = (await run('tar', ['-tvzf', archive])).stdout.trimEnd().split('\n')
    if (names.length !== expected.size || names.some(part => !expected.delete(part)) ||
        details.length !== names.length || details.some(line => !line.startsWith('-'))) {
      throw Error('backup_unexpected_archive_members')
    }
    await run('tar', ['-xzf', archive, '-C', directory, ...names])
    const manifest = JSON.parse(await readFile(join(directory, 'manifest.json'), 'utf8'))
    verifyManifest(name, manifest, await describeParts(directory))
    console.log(`Verified ${dumps.length} SQL files for project ${manifest.project} at ${manifest.createdAt}`)
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
}

process.umask(0o077)
try {
  if (command === 'verify' && process.argv.length <= 5) {
    await verify(process.argv[3], process.argv[4])
  } else {
    if (env.NEXT_PUBLIC_SUPABASE_URL !== `https://${project}.supabase.co`) throw Error('unexpected_supabase_project')
    if (command === 'backup' && process.argv.length <= 3) await backup()
    else if (command === 'check' && process.argv.length === 3) await check()
    else throw Error('usage_node_scripts_supabase-backup_mjs_backup_check_or_verify')
  }
} catch (error) {
  const message = error instanceof Error ? error.message : ''
  console.error(/^[a-zA-Z0-9_-]+$/.test(message) ? message : 'backup_unavailable')
  process.exitCode = 1
}
