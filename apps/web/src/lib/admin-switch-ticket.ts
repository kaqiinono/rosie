import 'server-only'

import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto'
import { createAdminSupabase } from './api-auth'
import { DEFAULT_PARENT_PIN, isValidParentPin, verifyParentPin } from './parent-pin'

type PinCheck =
  | { kind: 'verified'; refreshToken: string }
  | { kind: 'prompt'; remainingAttempts?: number }
  | { kind: 'expired' | 'locked' }

function ticketHash(key: Buffer) {
  return createHash('sha256').update(key).digest('hex')
}

function cookieKey(cookie: string) {
  if (!/^pin\.[a-zA-Z0-9_-]{43}$/.test(cookie)) return null
  return Buffer.from(cookie.slice(4), 'base64url')
}

function openToken(userId: string, key: Buffer, sealed: string): string | null {
  try {
    const data = Buffer.from(sealed, 'base64url')
    const decipher = createDecipheriv('aes-256-gcm', key, data.subarray(0, 12))
    decipher.setAAD(Buffer.from(userId))
    decipher.setAuthTag(data.subarray(12, 28))
    return Buffer.concat([decipher.update(data.subarray(28)), decipher.final()]).toString()
  } catch {
    return null
  }
}

/** Each ticket needs both a random browser key and the server's encrypted token.
 * A six-digit PIN is never used as an encryption key. */
export async function createAdminTicket(userId: string, refreshToken: string): Promise<string | null> {
  const db = createAdminSupabase()
  const { data: stored, error } = await db.from('user_parent_pins')
    .select('pin_hash,pin_salt,updated_at').eq('user_id', userId).maybeSingle()
  if (error || !stored || await verifyParentPin(DEFAULT_PARENT_PIN, stored)) return null

  const key = randomBytes(32)
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', key, iv)
  cipher.setAAD(Buffer.from(userId))
  const encrypted = Buffer.concat([cipher.update(refreshToken), cipher.final()])
  const { error: saveError } = await db.from('admin_switch_tickets').insert({
    ticket_hash: ticketHash(key),
    user_id: userId,
    pin_version: stored.updated_at,
    encrypted_refresh: Buffer.concat([iv, cipher.getAuthTag(), encrypted]).toString('base64url'),
  })
  if (saveError) return null
  await db.from('admin_switch_tickets').delete().lte('expires_at', new Date().toISOString())
  return 'pin.' + key.toString('base64url')
}

export async function consumeAdminTicket(userId: string, cookie: string, pin: unknown): Promise<PinCheck> {
  const key = cookieKey(cookie)
  if (!key) return { kind: 'expired' }
  if (!isValidParentPin(pin)) return { kind: 'prompt' }

  const db = createAdminSupabase()
  const hash = ticketHash(key)
  const { data: stored, error } = await db.from('user_parent_pins')
    .select('pin_hash,pin_salt,updated_at,admin_switch_tickets!inner(ticket_hash)')
    .eq('user_id', userId).eq('admin_switch_tickets.ticket_hash', hash).maybeSingle()
  if (error) throw new Error('pin_lookup_unavailable')
  if (!stored) return { kind: 'expired' }

  const matched = pin !== DEFAULT_PARENT_PIN && await verifyParentPin(pin, stored)
  // Row locking ensures only one request can recover the token, even when
  // multiple tabs send guesses at once. The RPC also checks the PIN version.
  const { data, error: consumeError } = await db.rpc('consume_admin_switch_ticket', {
    p_user_id: userId, p_ticket_hash: hash, p_pin_version: stored.updated_at, p_matched: matched,
  }).maybeSingle<{ remaining_attempts: number | null; encrypted_refresh: string | null }>()
  if (consumeError) throw new Error('pin_attempt_unavailable')
  if (!data) return { kind: 'expired' }
  if (!matched) {
    return data.remaining_attempts
      ? { kind: 'prompt', remainingAttempts: data.remaining_attempts }
      : { kind: 'locked' }
  }
  const refreshToken = data.encrypted_refresh && openToken(userId, key, data.encrypted_refresh)
  return refreshToken ? { kind: 'verified', refreshToken } : { kind: 'expired' }
}

/** Only for revocation. Never return the result to the browser. */
export async function discardAdminTicket(userId: string, cookie: string) {
  const key = cookieKey(cookie)
  if (!key) return null
  const { data, error } = await createAdminSupabase().from('admin_switch_tickets').delete()
    .eq('user_id', userId).eq('ticket_hash', ticketHash(key)).select('encrypted_refresh').maybeSingle()
  if (error) throw new Error('pin_removal_unavailable')
  return data ? openToken(userId, key, data.encrypted_refresh) : null
}
