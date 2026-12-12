import { createHash } from 'node:crypto'

const archivePattern = /^rosie-supabase-(\d{8}T\d{9}Z)-[a-f0-9]{8}\.tar\.gz(\.age)?(\.sha256)?$/
const ageHeader = Buffer.from('age-encryption.org/v1\n')

export function backupRecipient(env) {
  const required = (env.SUPABASE_BACKUP_REQUIRE_ENCRYPTION ?? '').trim().toLowerCase()
  if (!['', 'true', 'false'].includes(required)) throw Error('backup_invalid_encryption_setting')
  const recipient = env.SUPABASE_BACKUP_AGE_RECIPIENT ?? ''
  if (!recipient) {
    if (required === 'true') throw Error('backup_age_recipient_missing')
    return null
  }
  // Only one native X25519 public recipient. age validates its checksum before export.
  if (!/^age1[023456789acdefghjklmnpqrstuvwxyz]{58}$/.test(recipient.trim())) {
    throw Error('backup_invalid_age_recipient')
  }
  return recipient.trim()
}

export function parseBackupName(name) {
  const match = archivePattern.exec(name)
  if (!match) return null
  const stamp = match[1]
  const time = Date.parse(`${stamp.slice(0,4)}-${stamp.slice(4,6)}-${stamp.slice(6,8)}T${stamp.slice(9,11)}:${stamp.slice(11,13)}:${stamp.slice(13,15)}.${stamp.slice(15,18)}Z`)
  if (!Number.isFinite(time) || new Date(time).toISOString().replace(/[-:.]/g, '') !== stamp) return null
  return { time, encrypted: !!match[2], marker: !!match[3] }
}

export function latestBackup(entries, encryptedOnly, now = Date.now()) {
  const markers = new Set(entries.filter(entry => entry.marker).map(entry => entry.path))
  const latest = entries.filter(entry =>
    !entry.marker && (!encryptedOnly || entry.encrypted) && entry.time <= now &&
    markers.has(entry.path + '.sha256')).sort((a, b) => b.time - a.time)[0]
  if (!latest || now - latest.time > 30 * 60 * 60_000) throw Error('backup_no_verified_copy_in_30_hours')
  return latest
}

export function requireAgeHeader(bytes) {
  if (!bytes.subarray(0, ageHeader.length).equals(ageHeader)) {
    throw Error('backup_invalid_age_archive')
  }
}

export function verifyReceipt(name, bytes, marker) {
  const file = parseBackupName(name)
  if (!file || file.marker || !bytes.length) throw Error('backup_invalid_archive')
  if (file.encrypted) requireAgeHeader(bytes)
  const hash = createHash('sha256').update(bytes).digest('hex')
  if (marker !== `${hash}  ${name}\n`) throw Error('backup_checksum_mismatch')
}

export function verifyManifest(name, manifest, parts) {
  const file = parseBackupName(name)
  if (!file || file.marker || manifest?.format !== 'rosie-supabase-logical-v1' ||
    !/^[a-z0-9]{20}$/.test(manifest.project ?? '') ||
    manifest.archiveName !== name.replace(/\.age$/, '') ||
    manifest.createdAt !== new Date(file.time).toISOString() ||
    !Array.isArray(manifest.files) || manifest.files.length !== parts.length) {
    throw Error('backup_invalid_manifest')
  }
  for (const part of parts) {
    const expected = manifest.files.find(item => item?.name === part.name)
    if (!part.bytes || !expected || expected.bytes !== part.bytes || expected.sha256 !== part.sha256) {
      throw Error('backup_part_mismatch')
    }
  }
}
