# @rosie/rewards

Migration `20261224134536` adds permanent clothing to the same purchase ledger.
Keep food products and stock separate from clothes and owned SKUs. The general shop
and clothing switches both gate purchases. The weekly cap and PIN threshold apply
to both categories. First wear closes the refund lot while retaining ownership.

The shared **gamification** subsystem manages learning elements, voucher prices, redemption
and the wallet. The historical `useCalc*` hooks serve all subjects.

**Contents:** `StarHud`/`StarHudProvider`/`useStarHud`, `ColoredStar`, `StarBurst`,
`StarProgressBar`, `star-types`/`star-audio`, and the hooks `useStarEarning`, `useCalcWallet`
(shared wallet), `useVoucherCatalog`, `useCalcVouchers`.

**Depends on:** `@rosie/core` + npm. Never a subject module (the one calc coupling — `levelKey`
— was inlined to keep it independent).

**Tables:** `calc_sessions`, voucher/wallet tables. Barrel: `import { … } from '@rosie/rewards'`.

## Learning elements

| Source | Display key | Element |
| --- | --- | --- |
| calc | yellow | 口算星星 |
| english | red | 英语月亮 |
| math | blue | 数学太阳 |
| chinese | cloud | 语文云朵 |

Use `STAR_COLORS`, `COLOR_TO_SOURCE` and `SOURCE_TO_COLOR` for display and conversion.
Balances are counts. Voucher templates name the required count of each element.
Existing Chinese moon awards stay in their original account. Only new settlements receive clouds.

English and math callers pass a stable `operationId` to `awardStars`. The
`earn_practice_elements` RPC returns true for a new credit. A replay refreshes balances
without adding to session totals or celebrations. Failed writes display a notice.
Calc and Chinese use their own settlement RPCs.
Import receipt helpers from `@rosie/rewards/practice-gains` to avoid initializing the wallet in standalone practice flows. `capturePracticeGain` binds a pending submission to its mounted practice slots. After a successful write it reads the authenticated account's `read_practice_gain` receipt. Display retries never resubmit answers. `StarProgressBar` accepts an explicit
`value` for exercise-local progress.

`star_wallet_balances` and the paged fallback in `useCalcWallet` use the same sources.
Sum signed `star_sessions` rows by source. Deduct each non-free voucher's saved
`price_yellow/red/blue/cloud` once and only the `feed`, `exchange` and `spend` rows in
`reward_transactions`. Voucher receipts never add a second debit. Missing historic prices
count as zero. Only positive calc practice and legacy rows contribute to daily calc earnings.
Incomplete wallet reads disable spending. The activity log uses Shanghai timestamps.

## ROSIE coins

`rosieExchange.ts` reads rates per group from core. Version 2 exchanges 5 stars, 1 moon or 1 cloud for 1 coin and 1 sun for 5 coins. Whole groups only.
The shop defaults to 3,000 coins a week with parent verification from 1,000 coins.
The PIN-protected holiday switch freezes both hunger and energy. The 35 exclusive relics use the
existing clothing ledger and 9 foods use inventory lots. The catalog=3 wallet reads rosie_shop_state_v3. Keep the legacy seven-food response for older clients. First equip ends refund eligibility. `useRosieWallet` owns the
`rosie_coins` account cache and reloads `calc_wallet` after exchange. The server
rechecks the original element balances, current quote, Shanghai date, account revision,
inventory and parent rules. Unknown outcomes are looked up by operation ID. Never persist
the parent PIN. The seven private tables and service-only RPCs are in migration
`20261224132611`. Purchases debit coins, food consumes the oldest available lot, and an
approved reversal credits only a wholly unused paid order. Free apples and grants do not
count toward spending. Weekly limits use Monday through Sunday in Shanghai.

Manual debits use `spend_learning_elements`. Paid vouchers use `redeem_learning_voucher`
with the quoted quantities. Keep the operation UUID when confirming an uncertain request.
Both admin and parent grants pass through `/api/rewards/parent-action`. The server validates
the administrator or parent PIN, records grants separately and issues free vouchers at zero
cost. `markUsed` updates only an unused owner voucher and requires the returned timestamp.

Personal draw pools are shared by `/draw`, `/setting/draw-pools` and the life tree.
The web layer composes the React wheel under `apps/web/src/components/draw-wheel/` in the
formal workshop, life-tree blind box and in-memory `/dev-preview/draw`. Each caller supplies
typed commands and results. The wheel preserves the supplied demo's scoped visual styling.

`drawWorkshop.ts` owns the per-user `draw_workshop` session store and authenticated
`/api/draw-wheel/workshop` reads/mutations. Persistent preferences, catalog metadata and
history live in Supabase. `change_draw_workshop` is service-only; web derives the owner.
Both pool rows are locked reward → penalty, then the profile; catalog triggers advance
its revision for tree and legacy edits too. Mutation UUID receipts prevent duplicate
draws on transport retries; the server selects by weight and returns a frozen wheel
for the animation. Stale edits fail and require a fresh read. Defaults seed only a new,
completely empty shared catalog; deliberately emptied lists stay empty.

Rewards and penalties are repeatable by default. noRepeatMode disables a selected item;
全亮 re-enables available items. History fulfilment changes only its stamp, never deletes
the catalog item. The latest 80 non-cleared results are shown, matching the supplied demo.
History snapshots survive rename/delete/reset; clearing archives history without erasing
operation receipts. Pending life-tree results can only be redeemed in the tree.

Enabled and available rewards automatically appear in the life-tree box wheel.
The tree freezes the candidate wheel and reserves its result using the shared reward pool lock and weights. Reservation prevents
workshop drawing/editing/deletion/reset. noRepeatMode disables the selected tree reward
at reservation; acceptance releases tree_ticket, retains the entry and stamps history.
The legacy change_draw_pool signature and GET /api/draw-wheel remain compatible; old
pending tickets are migrated into history and accepting them no longer deletes entries.

Migration `20261114122234_draw_wheel_workshop` is applied to the hosted database.
See `docs/draw-wheel.md` for the manual acceptance cases. Do not run build/tests without a user request. Required task migrations are
automatically executed under the user’s standing authorization in root AGENTS.md.
