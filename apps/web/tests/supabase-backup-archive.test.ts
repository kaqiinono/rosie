// @vitest-environment node
import { createHash } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import {
  backupRecipient, latestBackup, parseBackupName, verifyManifest, verifyReceipt,
} from '../../../scripts/lib/supabase-backup-archive.mjs'

const archive = 'rosie-supabase-20261120T043116244Z-39538ad0.tar.gz'
const encrypted = archive + '.age'
const createdAt = '2026-11-20T04:31:16.244Z'
const time = Date.parse(createdAt)
const entry = (path: string) => ({ path, ...parseBackupName(path) })
const pair = (name: string) => [entry(name), entry(name + '.sha256')]

describe('Supabase backup configuration', () => {
  it('keeps existing exports available until encryption is enabled', () => {
    expect(backupRecipient({})).toBeNull()
    const recipient = 'age1' + 'q'.repeat(58) // Shape only. The CLI checks the checksum.
    expect(backupRecipient({ SUPABASE_BACKUP_AGE_RECIPIENT: recipient })).toBe(recipient)
  })

  it('never downgrades on missing required, malformed or ambiguous configuration', () => {
    expect(() => backupRecipient({ SUPABASE_BACKUP_REQUIRE_ENCRYPTION: 'true' })).toThrow('recipient_missing')
    expect(() => backupRecipient({ SUPABASE_BACKUP_REQUIRE_ENCRYPTION: 'typo' })).toThrow('invalid_encryption_setting')
    expect(() => backupRecipient({ SUPABASE_BACKUP_AGE_RECIPIENT: 'wrong' })).toThrow('invalid_age_recipient')
  })
})

describe('Supabase backup retention and freshness', () => {
  it('recognizes only backup names and their own receipts', () => {
    expect(parseBackupName(archive)).toEqual({ time, encrypted: false, marker: false })
    expect(parseBackupName(encrypted + '.sha256')).toEqual({ time, encrypted: true, marker: true })
    expect(parseBackupName(archive + '.tmp')).toBeNull()
    expect(parseBackupName(archive.replace('20261120', '20260231'))).toBeNull()
    expect(parseBackupName('other/' + archive)).toBeNull()
  })

  it('separates encrypted and legacy receipts and rejects stale or future copies', () => {
    expect(latestBackup(pair(archive), false, time).path).toBe(archive)
    expect(latestBackup([...pair(archive), ...pair(encrypted)], true, time).path).toBe(encrypted)
    expect(() => latestBackup([...pair(archive), entry(encrypted)], true, time)).toThrow('no_verified_copy')
    expect(() => latestBackup(pair(encrypted), true, time - 1)).toThrow('no_verified_copy')
    expect(() => latestBackup(pair(encrypted), true, time + 31 * 3600_000)).toThrow('no_verified_copy')
  })
})

describe('offline archive verification', () => {
  it('checks the actual bytes, file name and age header', () => {
    const bytes = Buffer.from('age-encryption.org/v1\nfixture')
    const digest = createHash('sha256').update(bytes).digest('hex')
    const marker = `${digest}  ${encrypted}\n`
    expect(() => verifyReceipt(encrypted, bytes, marker)).not.toThrow()
    expect(() => verifyReceipt(archive, bytes, marker)).toThrow('checksum_mismatch')
    expect(() => verifyReceipt(encrypted, bytes.subarray(0, -1), marker)).toThrow('checksum_mismatch')
    expect(() => verifyReceipt(encrypted, Buffer.from('plain'), marker)).toThrow('invalid_age_archive')
  })

  it('requires the recorded archive, timestamp and every expected SQL part', () => {
    const files = [
      { name: 'schema.sql', bytes: 10, sha256: 'a'.repeat(64) },
      { name: 'migration-history-data.sql', bytes: 20, sha256: 'b'.repeat(64) },
    ]
    const manifest = {
      format: 'rosie-supabase-logical-v1', project: 'a'.repeat(20), createdAt, archiveName: archive, files,
    }
    expect(() => verifyManifest(encrypted, manifest, files)).not.toThrow()
    expect(() => verifyManifest(archive, manifest, files)).not.toThrow()
    expect(() => verifyManifest(archive, { ...manifest, createdAt: '' }, files)).toThrow('invalid_manifest')
    expect(() => verifyManifest(archive, { ...manifest, files: files.slice(1) }, files)).toThrow('invalid_manifest')
    expect(() => verifyManifest(archive, manifest, [files[0], { ...files[1], bytes: 19 }])).toThrow('part_mismatch')
  })
})
