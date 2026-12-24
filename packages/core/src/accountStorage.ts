import type { Session, User } from '@supabase/supabase-js'
import { isAdminUser } from './authz'

export interface SavedAccount {
  id: string
  username: string
  requiresPassword: boolean
  requiresPin?: boolean
}

export function loginEmail(username: string) {
  return `${username.trim().toLowerCase().replace(/@rosie\.app$/, '')}@rosie.app`
}

export function describeAccount(user: User): SavedAccount {
  const name = user.email?.replace(/@rosie\.app$/i, '') ?? ''
  const display = user.user_metadata?.username
  return {
    id: user.id,
    username: typeof display === 'string' && display.toLowerCase() === name.toLowerCase() ? display : name,
    requiresPassword: isAdminUser(user),
  }
}

// Use the existing Supabase key so already signed-in browsers keep their session.
let sessionKey = ''
let tabOwner: string | null = null

function ownerOf(raw: string | null): string | null {
  try {
    const id = raw && JSON.parse(raw)?.user?.id
    return typeof id === 'string' && id ? id : null
  } catch {
    return null
  }
}

export function ownsSession() {
  return !sessionKey || tabOwner === ownerOf(localStorage.getItem(sessionKey))
}

export function matchesTab(id: string | null) {
  return !sessionKey || tabOwner === id
}

export function isActiveAccount(id: string) {
  return tabOwner === id && ownsSession()
}

/** Keep an outgoing tab's queries and late refreshes on its own identity, even
 * before its storage event runs. The next document gets a fresh SDK instance. */
export function browserSessionOptions(url: string) {
  if (typeof window === 'undefined') return undefined
  const key = `sb-${new URL(url).hostname.split('.')[0]}-auth-token`
  try {
    tabOwner = ownerOf(localStorage.getItem(key))
  } catch {
    return undefined // Let the SDK use its in-memory fallback.
  }
  sessionKey = key
  const storage = {
    getItem(name: string) {
      const raw = localStorage.getItem(name)
      return name === key && ownerOf(raw) !== tabOwner ? null : raw
    },
    setItem(name: string, value: string) {
      if (!ownsSession()) return
      localStorage.setItem(name, value)
      if (name === key) tabOwner = ownerOf(value)
    },
    removeItem(name: string) {
      if (!ownsSession()) return
      localStorage.removeItem(name)
      if (name === key) tabOwner = null
    },
  }
  return { storageKey: key, storage }
}

export function isSessionChange(event: StorageEvent) {
  return event.key === null || event.key === sessionKey
}

export function isAccountListChange(event: StorageEvent) {
  return event.key === null || event.key === sessionKey + ':accounts'
}

// Only inactive account labels live in the list. Never serialize credentials.
export function readAccounts(): SavedAccount[] {
  if (!sessionKey) return []
  try {
    const items: unknown = JSON.parse(localStorage.getItem(sessionKey + ':accounts') ?? '[]')
    if (!Array.isArray(items)) return []
    return items.filter((item) => item && typeof item.id === 'string' && item.id !== tabOwner &&
      typeof item.username === 'string' && typeof item.requiresPassword === 'boolean')
      .map(accountLabel)
  } catch {
    return []
  }
}

function accountLabel({ id, username, requiresPassword, requiresPin }: SavedAccount): SavedAccount {
  const label: SavedAccount = { id, username, requiresPassword }
  if (!requiresPassword && requiresPin === true) label.requiresPin = true
  return label
}

export function saveAccounts(accounts: SavedAccount[]) {
  const key = sessionKey + ':accounts'
  if (accounts.length) {
    localStorage.setItem(key, JSON.stringify(accounts.map(accountLabel)))
  } else localStorage.removeItem(key)
}

export function canSwitchAccounts() {
  return !!sessionKey && ownsSession()
}

/** Publish the verified session atomically. Do not assign it to this document's
 * client: queued work here must never acquire the incoming user's credentials. */
export function publishSession(session: Session, remaining: SavedAccount[]) {
  if (!canSwitchAccounts()) throw new Error('账号状态已变化')
  const previous = readAccounts()
  saveAccounts(remaining)
  try {
    localStorage.setItem(sessionKey, JSON.stringify(session))
  } catch (error) {
    saveAccounts(previous)
    throw error
  }
}
