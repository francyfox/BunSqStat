# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

BunSqStat: real-time Squid proxy log analyzer. Squid ships access logs over UDP to the Bun backend, which parses them into Redis Stack (RediSearch) and pushes live updates to a Vue 3 frontend over WebSocket. Bun monorepo (`bun@1.3.x`) orchestrated by Turborepo; formatting/linting by Biome (tabs, double quotes).

## Commands

Run from the repo root unless noted. Copy `.env.example` to `.env` first (the server's `dev` script loads `../../.env`).

- `bun install`
- `bun run dev` — turbo runs `dev` in all workspaces (server with `--watch`, Vite web, Astro docs)
- `bun run build` / `bun run lint` — via turbo
- Single workspace: `cd apps/server && bun run dev`, `cd apps/web && bun run dev`
- `bun run build:binary` (in `apps/server`) — compiled `bun-linux-x64-baseline` binary (baseline target is deliberate, for VM compatibility)
- Tests: `bun run test` runs `bun test packages apps/server` (`packages/parser/src/__tests__/index.spec.ts` and `apps/server/src/modules/log-file/tail.spec.ts`). `bunfig.toml` sets `NODE_ENV=test` and a 30s timeout. Single file: `bun test path/to/file.spec.ts`.
- Parser benchmark: `cd packages/parser && bun run benchmark` (100k generated lines, median of 15 runs). `--compare=/path/to/old/parser.ts` runs another parser interleaved, checks the output is identical and prints the speedup. Copy the parser sources somewhere before changing them, then compare.
- Docker: `make dev-compose` (docker-compose.yml: redis + squid-ssl-bump), `make prod-compose`, `make build` / `make run` (all-in-one image, web on :8080, API on :8081)

## Architecture

- `apps/server` (Elysia on Bun): `src/index.ts` is the **primary process**. It connects Redis, starts `LogManager.readLogs()` (creates the index) and then one log source chosen by `LOG_SOURCE`: `udp` (default, `LogServer.start()`, listeners from `SQUID_LISTENERS`, default `0.0.0.0:5140`) or `file` (`LogFile.start()`, follows `LOG_FILE` via `FileTailer`; position `{inode, offset}` is kept in Redis under `logtail:state:<path>`, ids are `access:<prefix>:<ts>_<inode>-<offset>` so re-reading a line overwrites it), and with `CLUSTER_MODE=true` forks up to 4 workers that each import `src/server.ts` (the HTTP/WS API). Without cluster mode, primary-only logic runs in one process, so keep ingestion in the primary and request handling in `server.ts`/`routes.ts`.
  - Feature modules live in `src/modules/*` (access-logs, stats, settings, ws, parser, sentry-proxy, health).
  - `GET /stats/access-logs/metrics/insights` (`access-logs/metrics/insights.ts`): response-time percentiles (RediSearch `QUANTILE`), top domains, anomalies and system state. Anomalies compare the newest of 12 window buckets with the earlier ones (`anomaly.ts`, pure and tested). Thresholds are user settings, not env: Redis hash `settings:anomaly`, schema/defaults/normalizing in `anomaly-settings.ts`, `GET/POST/DELETE /settings/anomalies`, edited in `BAnomalySettings.vue`. `domain` is not an indexed field, so aggregates need `LOAD 1 @domain`. Ingest counters (`stored`, `skipped`, last write) live in the Redis hash `stats:ingest` (`libs/ingest-stats.ts`) because the HTTP worker is not the ingesting process.
  - `src/consts.ts` `regexMap`: one regex per Squid log field; parsing is regex-based and tied to the default Squid log format (overridable with `LOG_FORMAT`). `src/export.ts` re-exports types and `accessKeys` for the frontend — the `build` task's turbo inputs include it.
  - Redis is used for storage, search, and pub/sub (`ws:broadcast` channel) to fan out WebSocket messages across workers. Keys like `log:access:*`, `file:access*`.
  - Config is validated with TypeBox + Ajv in `src/config.ts` (single source of env vars; `@/` alias = `src/`).
- `apps/web`: Vue 3 + Vite (rolldown) + UnoCSS + Pinia, file-based routing (`unplugin-vue-router`), typed API client via `@elysiajs/eden` against the server's types. Sentry plugin only activates when `SENTRY_AUTH_TOKEN` is set.
- `apps/docs`: Astro Starlight site (en + `ru` locale), deployed to Vercel.
- `packages/parser` (`@repo/parser`), `packages/i18n` (`@repo/i18n`): shared by server and web. The parser is the hot path of log ingestion: `buildFormat` precomputes everything format-dependent once per format string, and `tokenize` splits a line in one pass; keep per-line work free of regexes and extra allocations. `packages/native-builder`: native build tooling.

## TLS gotchas

- The server **always** connects to Redis over `rediss://` with mutual TLS (`src/libs/redis.ts`), reading `REDIS_TLS_CA/CERT/KEY` (defaults `/tls/ca.crt`, `/tls/client.crt`, `/tls/client.key`). For local dev outside Docker, point these env vars at `docker/redis/tls/*`.
- Generate the Redis certs with `cd docker/redis && bash generate-certs.sh` (outputs to `docker/redis/tls/`, mounted into the redis container as `/tls`). Server cert SANs: `redis-test`, `localhost`, `127.0.0.1`.
- Squid SSL-bump CA: `cd docker/ssl && SSL_DIR="$PWD" bash serts.sh` (the script's default `SSL_DIR` is wrong when run from its own directory). Produces `squid.crt`/`squid.key`, which must be trusted by clients.
- `*.crt`/`*.key` are gitignored; don't commit them.
