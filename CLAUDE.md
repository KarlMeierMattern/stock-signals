# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

- `npm run dev` — Run locally via `vercel dev` (loads `.env`, serves `/api/*` routes).
- `npm test` — Run all Jest tests.
- `npm run test:watch` — Watch mode.
- Run a single test file: `npx jest tests/sma-checker.test.ts`
- Run a single test by name: `npx jest -t "checks all stocks"`
- `npm run lint` — Type-check only (`tsc --noEmit`); there is no separate linter.
- `npm run db:generate` — After editing `lib/db/schema.ts`, generates a new SQL migration in `drizzle/`.
- `npm run db:migrate` — Applies pending `drizzle/` migrations to the database in `DATABASE_URL`.
- Deploy: `npx vercel --prod`.

## Architecture

This is a Vercel serverless backend (no frontend) that emails buy signals when portfolio stocks fall below their 200-day SMA.

**Request flow for the daily check** (`api/cron/check-sma.ts`):
1. Vercel Cron hits `/api/cron/check-sma` weekdays at 21:00 UTC (see `vercel.json`). The handler requires `Authorization: Bearer ${CRON_SECRET}` — Vercel's cron runner sets this automatically from the env var.
2. `lib/sma-checker.ts#checkAllStocks` loads every row from the `stocks` table, then iterates **serially with a 16s delay between stocks**. This pacing is required by the Twelve Data free tier (8 req/min, 2 calls per stock — quote + SMA). Do not parallelize this loop without addressing rate limits.
3. For each stock with `price < sma200`, it sends a Resend email and inserts a row into `alerts`. It always updates `stocks.last_sma_status` and `stocks.name`.
4. **Alerting policy**: an email is sent every day the price is below the SMA, not just on crossover (see commit `6362380`). The `last_sma_status` column is recorded but is **not** currently used to suppress duplicates — be aware before changing the README, which still describes crossover-only behavior.

**CRUD endpoints** (`api/stocks/`):
- `GET/POST /api/stocks` (`index.ts`) — list / add. POST validates with Zod (`addStockSchema` upper-cases the symbol) and calls `getQuote` to verify the symbol exists before insert.
- `DELETE /api/stocks/:id` (`[id].ts`) — Vercel maps the `[id]` filename to `req.query.id`.
- `GET /api/stocks/alerts` (`alerts.ts`) — last 50 alerts.

**Shared libraries** (`lib/`):
- `env.ts` — Zod-validated env access via `getEnv()`. **Always** read env vars through this, not `process.env` directly (the cron handler is the lone exception, reading `CRON_SECRET` before any business logic). Validation runs on each call, so missing vars throw at request time, not boot time.
- `db/schema.ts` — Drizzle table definitions; the **single source of truth** for the DB shape. `Stock` and `Alert` types are inferred via `InferSelectModel` and re-exported by `lib/schemas.ts`.
- `db/index.ts` — `getDb()` returns a Drizzle client over `@neondatabase/serverless` (HTTP — no connection pool to manage). Neon is plain Postgres with no RLS; access control is enforced at the handler level via `lib/auth.ts`.
- `auth.ts` — `requireAuth(req, res)` checks `Authorization: Bearer ${CRON_SECRET}` and writes a 401 if missing. Every route under `api/` calls it. The Vercel Cron runner sets the header automatically; for manual curls (including the CRUD endpoints), you must pass `-H "Authorization: Bearer $CRON_SECRET"`.
- `twelve-data.ts` — Wraps Twelve Data REST. `getStockData()` parallelizes the quote+SMA pair for one symbol (counts as 2 credits). Exports a `delay()` helper used by the SMA loop.
- `schemas.ts` — Zod request schemas (`addStockSchema`, `deleteStockSchema`); re-exports inferred row types from `db/schema.ts`.
- `email.ts` — Resend client; sender is the shared `onboarding@resend.dev` address (no custom domain configured).

**Database**: Schema is in `lib/db/schema.ts`; migrations are committed under `drizzle/` and applied with `npm run db:migrate`. `stocks.updated_at` is maintained at the app layer via Drizzle's `$onUpdate` hook (no Postgres trigger). The `alerts.price` and `alerts.sma_200` columns are Postgres `numeric` and Drizzle returns them as **strings** — `parseFloat` if you need numbers downstream.

## TypeScript / module setup

- `tsconfig.json` uses `module: commonjs` (commit `2110b3e` — required for Vercel serverless compatibility, do not switch to ESM). Drizzle and `@neondatabase/serverless` both ship CJS builds.
- Path alias `@lib/*` → `lib/*` is configured but most code uses relative imports; Jest mirrors the alias in `jest.config.ts`.
- `tests/` is excluded from the TS build but still type-checked by `ts-jest` at test time.
- `drizzle.config.ts` is excluded from `tsc` build inputs (it's a tool config, run only by `drizzle-kit`); it pulls `DATABASE_URL` from `.env` via `dotenv/config`.

## Rate-limit budget

Twelve Data free tier: 800 credits/day, 8 req/min. Each stock = 2 credits + adding a stock via `POST /api/stocks` = 1 credit (`getQuote`). A 25-stock portfolio uses ~50 credits/day for the cron, leaving headroom for ad-hoc adds. Keep the 16s inter-stock delay in `sma-checker.ts` in sync with this budget.
