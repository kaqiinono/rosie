import { createClient, type Session } from '@supabase/supabase-js'
import { NextRequest, NextResponse } from 'next/server'
import { getBearerToken, isAdminRequestUser, lookupUserFromRequest } from '@/lib/api-auth'
import { consumeAdminTicket, createAdminTicket, discardAdminTicket } from '@/lib/admin-switch-ticket'

const prefix = 'rosie-saved-'
const accountId = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i
const headers = { 'Cache-Control': 'private, no-store' }

function reply(body: object, status = 200) {
  return NextResponse.json(body, { status, headers })
}

function setTicket(req: NextRequest, res: NextResponse, id: string, token = '') {
  res.cookies.set(prefix + id, token, {
    httpOnly: true, secure: req.nextUrl.protocol === 'https:', sameSite: 'strict',
    path: '/api/auth/accounts', maxAge: token ? 60 * 60 * 24 * 90 : 0,
  })
}

function allowed(req: NextRequest) {
  const site = req.headers.get('sec-fetch-site')
  return (!site || site === 'same-origin') && req.headers.get('x-rosie-accounts') === '1'
}

function sessionClient() {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { fetch: (url, options) => fetch(url, { ...options, cache: 'no-store', signal: AbortSignal.timeout(8_000) }) },
  })
}

/** Exchange only this browser's parked session. Passwords go directly to Supabase. */
export async function POST(req: NextRequest) {
  if (!allowed(req)) return reply({ error: 'forbidden' }, 403)
  const body = await req.json().catch(() => null)
  const target = body?.target
  if (typeof target !== 'string' || !accountId.test(target) || typeof body.restore !== 'boolean') {
    return reply({ error: 'invalid_account' }, 400)
  }
  const previous = body.previous
  let previousIsAdmin = false
  if (previous) {
    if (typeof previous.id !== 'string' || !accountId.test(previous.id) || previous.id === target ||
        typeof previous.refreshToken !== 'string' || !previous.refreshToken || previous.refreshToken.length > 2048) {
      return reply({ error: 'invalid_account' }, 400)
    }
    const { user, unreachable } = await lookupUserFromRequest(req)
    if (unreachable) return reply({ error: 'unavailable' }, 503)
    if (!user || user.id !== previous.id) return reply({ error: 'current_session_expired' }, 401)
    previousIsAdmin = isAdminRequestUser(user)
  }

  function promptPassword(locked = false) {
    const response = reply({ requiresPassword: true, ...(locked && { error: 'pin_locked' }) }, 401)
    setTicket(req, response, target)
    return response
  }

  let session: Session | null = null
  const ticket = req.cookies.get(prefix + target)?.value
  if (body.restore) {
    if (!ticket) return promptPassword()
    let token = ticket
    let verifiedPin = false
    if (ticket.startsWith('pin.')) {
      const check = await consumeAdminTicket(target, ticket, body.pin).catch(() => null)
      if (!check) return reply({ error: 'unavailable' }, 503)
      if (check.kind === 'prompt') {
        return reply({
          requiresPin: true, remainingAttempts: check.remainingAttempts,
          error: check.remainingAttempts === undefined ? 'pin_required' : 'invalid_pin',
        }, 401)
      }
      if (check.kind !== 'verified') return promptPassword(check.kind === 'locked')
      token = check.refreshToken
      verifiedPin = true
    }
    const client = sessionClient()
    const { data, error } = await client.auth.refreshSession({ refresh_token: token })
    if (error && ![400, 401, 403, 404, 422].includes(error.status ?? 0)) {
      // The single-use PIN ticket was consumed before the refresh request.
      if (verifiedPin) return promptPassword()
      return reply({ error: 'unavailable' }, 503)
    }
    if (!data.session) return promptPassword()
    // Check the *fresh* user before returning either token, including promotions
    // since the user last signed in and server-only administrator allowlists.
    if (data.session.user.id !== target || (isAdminRequestUser(data.session.user) && !verifiedPin)) {
      await client.auth.signOut({ scope: 'local' })
      return promptPassword()
    }
    session = data.session
  } else if (ticket?.startsWith('pin.')) {
    // Password login replaces any earlier PIN ticket for this browser.
    try {
      await discardAdminTicket(target, ticket)
    } catch {
      return reply({ error: 'unavailable' }, 503)
    }
  }

  // Only a verified administrator with a custom PIN may park a protected
  // session. If storage is unavailable, keep the password-only behavior.
  const adminTicket = previousIsAdmin
    ? await createAdminTicket(previous.id, previous.refreshToken).catch(() => null)
    : null
  const requiresPassword = previousIsAdmin && !adminTicket
  const bearer = getBearerToken(req)
  if (requiresPassword && bearer) {
    await sessionClient().auth.admin.signOut(bearer, 'local')
  }
  const response = reply({
    session, previousRequiresPassword: requiresPassword, ...(adminTicket && { previousRequiresPin: true }),
  })
  if (previous) setTicket(req, response, previous.id, previousIsAdmin ? adminTicket ?? '' : previous.refreshToken)
  setTicket(req, response, target)
  return response
}

/** Forget only sessions belonging to this browser, never revoke another device. */
export async function DELETE(req: NextRequest) {
  if (!allowed(req)) return reply({ error: 'forbidden' }, 403)
  const body = await req.json().catch(() => null)
  if (body?.all !== true && (typeof body?.id !== 'string' || !accountId.test(body.id))) {
    return reply({ error: 'invalid_account' }, 400)
  }
  const response = new NextResponse(null, { status: 204, headers })
  const tickets = req.cookies.getAll().filter(({ name }) =>
    name.startsWith(prefix) && accountId.test(name.slice(prefix.length)) &&
    (body.all === true || name === prefix + body.id),
  )
  const removals = await Promise.allSettled(tickets.map(async ({ name, value }) => {
    const id = name.slice(prefix.length)
    const token = value.startsWith('pin.') ? await discardAdminTicket(id, value) : value
    setTicket(req, response, id)
    if (!token) return
    const client = sessionClient()
    const { data } = await client.auth.refreshSession({ refresh_token: token })
    if (data.session) await client.auth.signOut({ scope: 'local' })
  }))
  if (removals.some(result => result.status === 'rejected')) return reply({ error: 'unavailable' }, 503)
  return response
}
