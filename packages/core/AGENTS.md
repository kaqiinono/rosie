# @rosie/core

The shared foundation every other package depends on. Keep it small and module-agnostic.

**Contents:** Supabase client (`supabase`, `Database`), `AuthContext` (`useAuth`/`AuthProvider`),
`ImmersiveContext`, shared hooks (`useNavigationLoading`, `useServiceWorker`, `useLocalStorage`),
**`sessionStore`** (`createUserSessionStore`, `invalidateSessionStore`) — in-memory per-user cache for
Supabase-backed lists/maps (inflight dedupe; remount after `ready` does not refetch),
shared types (`type.ts` — `Problem`/`WordEntry`/`Calc*`/voucher & mastery types, etc.),
`difficulty.ts`, `constant.ts` (`STORAGE_KEYS`, `todayStr`, `getWeekStart`, message pools),
`masteryUtils` (0–8 mastery levels, shared by math + english), `confetti`.

**Depends on:** only npm (`@supabase/supabase-js`, react, next). **Nothing** module-specific.

**Rule:** core must NEVER import a subject module (calc/math/english/audio) or
ui/rewards/player. Only put something here if it's genuinely shared across modules. A type used
by exactly one module belongs in that module's package, not here.

## Learning dates

Use `todayStr()` and `businessDate(instant)` for the Asia/Shanghai learning day.
`getWeekStart(day, startDay)` defaults to Thursday. Keep plain YYYY-MM-DD plan dates
as calendar values. Use `shiftCalendarDay`, `calendarDayDiff` and inclusive
`calendarDayCount` for UTC arithmetic. `localDateStr` preserves device-local fields
only for synthetic cells created by a local calendar. Pure engines can import these
functions from `@rosie/core/calendar` without loading Supabase or React.

Use `businessDayRange(day)` with inclusive start and exclusive end for timestamp
queries. Client views use `useTodayStr()` to follow midnight and wake events.
For per-day Supabase data, `createTodaySessionStore` keeps the original invalidation
key and renews the current user's cache when its requested business day changes.

## User data fetching (session store)

Default for any user-scoped Supabase read that pages remount often: `createUserSessionStore` in the
owning package’s hook file, then `store.useSessionData(user)`. Mutations: write Supabase, then
`patchSessionData` / `replaceSessionData`. Use `invalidate` + `ensureLoaded` only when the next
payload is unknown. After localStorage hydrate, use `refreshInBackground` to reconcile with the
network without clearing `ready` or flipping `isLoading`. Do **not** add Zustand/TanStack Query for
this unless explicitly requested.
When choosing among stable scoped stores (for example, by lesson), `useSessionData` subscriptions,
snapshot callbacks and initial-load effects follow both the user ID and the selected store's
functions. Reuse each store instance; do not create a new store on every render.
Mounted subscribers reload an invalidated slot. Local writes supersede older in-flight
reads. Patching during the initial load requires a fresh read for the remaining rows.
Agent rule: `.cursor/rules/session-store-data-fetch.mdc`. Design:
`docs/superpowers/specs/2026-07-30-session-store-evolution-design.md`.

`refreshSessionStore(storeKey, userId)` refreshes an already-loaded derived store by its
registered key, preserving its data during the request. It does nothing for unregistered
or idle stores; an initial load already in progress is awaited before a fresh request, and
an errored store can retry. Use after a related successful mutation when a local patch
cannot honestly derive a report; never invent aggregates to update a cached report.

Barrel: `import { … } from '@rosie/core'`. Internal cross-file imports are relative.

`baiduErrors` contains the shared public authorization error codes/messages and a same-origin
one-byte media probe. `useBaiduMediaError` attaches error listeners to a caller-owned media ref;
it cancels obsolete probes on source changes and unmount. Callers may handle a confirmed 404
to select another media source. Authorization and network failures retain their error messages. These helpers serve English and math
without importing either subject or the player. No credential storage belongs in these helpers.

`AuthProvider` preserves user object identity on token refresh but accepts `USER_UPDATED`
events so account metadata changes remain visible across page navigation.

`Problem.displayId?: string` is display-only compatibility for existing math classroom questions. New lessons omit it and use correctly numbered real IDs. Keep all persistence, routes, references and ordering based on real IDs.

`WordEntry.id?: string` carries the canonical `word_entries` UUID when loaded from the database.
Legacy static entries may omit it. Features requiring durable word references must require this
ID rather than invent one from a spelling string or reuse a different stage's entry.

Project media URLs preserve legacy object keys. Browser writes go through the web project-media API.

## Practice drafts

All local draft operations take an explicit authenticated user ID. Signed-out views see no
drafts. Signing out keeps account-owned drafts and clears shared study selections.
A successful server plan-list read may migrate only legacy drafts whose plan IDs all belong
to the reader. Unowned drafts are ignored. English weekly drafts share the local envelope
and update only the weekly plan's session metadata using the current plan revision.
Cloud uploads retain the answer's saved time and rejected uploads remain unsynced.
Completed drafts with `awaitingSettlement` survive midnight. Pass the acknowledged
`savedAt` when clearing so an older response cannot erase a newer local revision.
