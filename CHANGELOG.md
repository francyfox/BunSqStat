## 0.29.0 - 22 Dec 2026

Feature:
- Log source switch: `LOG_SOURCE=udp|file` (default `udp`)
- - `file` follows the Squid access log: the position is saved in Redis, so nothing is lost while the backend is down. Handles rotation (`squid -k rotate`) and truncation, reads a half-written line only when it is complete, and starts from the end of the file on the first run
- - New env: `LOG_FILE`, `LOG_FROM_START`, `LOG_POLL_MS`
- - Squid must write the file with `umask 022` and the log folder must be writable by the squid user (see `.env.example`, `docker/squid.conf`)
- New metrics (`GET /stats/access-logs/metrics/insights`)
- - Response time percentiles: p50, p95, p99, average, slowest
- - Top domains by traffic and by requests
- - Anomalies: the latest interval of the period against the earlier ones (traffic, errors, one client's requests, traffic and errors)
- - System state: log source, stored and skipped lines, last write, Squid to Redis delay, unread part of the file
- Anomaly thresholds are editable in Settings (stored in Redis, no restart needed)
- Faster log line parser (about 1.6x), tests and a benchmark (`bun run benchmark` in `packages/parser`)
- Accessibility: skip link, landmarks, labels for icon buttons, `lang` follows the interface language, `color-scheme`, reduced motion

Bugfix:
- RPS: the current rate used the whole period as divisor, the newest bar of the chart was always empty, and the request count under the rate was wrong. The chart now splits the period into 12 equal intervals ending at its end
- A line that can't be parsed no longer drops the whole UDP datagram; it is skipped and logged together with the line
- `/stats` returned 500 for a sort order with a space (`timestamp, DESC`)
- A search the index can't run now returns 400 with the reason instead of 500
- Errors inside routes were never sent to backend Sentry (the error hook only covered routes declared after it). Now they are; 404 and validation errors are not
- Frontend Sentry no longer reports 4xx responses and network failures of the browser
- Redis healthcheck over TLS, certificates mounted in the production compose
- Space between the settings blocks and the danger zone

Chore:
- Updated all dependencies: Elysia 2 (release candidate), Vite 8, Astro 7, Pinia 4, vue-router 5, Sentry 11
- `bun run lint` is now `biome check`; removed `tsc`, `vue-tsc` and the unused `chokidar`
- `bun run test` also runs the server tests

## 0.28.6 - 08 Dec 2025

Bugfix:
- Injection SENTRY_ENABLED to index.html (on/off telemetry in frontend from docker)
- Updated dependencies
- Nullable params for metrics
- Try catch for browser errors (offline mode)

## 0.28.5 - 19 Nov 2025

Bugfix:
- Replace wrong clientIP :: on -

## 0.28.4 - 19 Nov 2025

Bugfix:
- Default env for SENTRY_ENABLED
- Invert rps history metric

## 0.28.3 - 19 Nov 2025

Feature:
- Added env
- - CLUSTER_MODE=false
- - SENTRY_ENABLED=true
- - LOG_FORMAT
- RPS History
- Redis metrics

Bugfix:
- Removed args dev

## 0.28.2 - 18 Nov 2025

Bugfix:
- Fix [Issue](https://github.com/francyfox/BunSqStat/issues/45) multi error
- Try/Catch for create index
- Subscribe on redis channel for ws update (cluster mode)
- Remove multi. Flat map and promise all best way for optimized redis pipeline


## 0.28.1 - 14 Nov 2025

TEST

## 0.28.0 - 14 Nov 2025

Feature:
- Created special package for log line parser (custom logs support in next patches)
- Added cluster mode for production
- Optimized stage `parse logs`. Added multi for redis queries and cache for format type
- `hierarchyHost` renamed to `serverIP`

## 0.27.3 - 12 Nov 2025

Bugfix:
- Sentry works only in production
- Add spans for frontend routes
- Sentry frontend/backend errors (400-500)
- Remove unimportant logic from parser

## 0.27.2 - 11 Nov 2025

TEST sentry

## 0.27.1 - 10 Nov 2025

Bugfix:
- Proxy for sentry via elysiajs
- Release with backend binary file
- Added opentelemetry for sentry analytics

## 0.27.0 - 10 Nov 2025

Feature:
- Sentry for backend/frontend (firefox doesn't support)
- /settings/heap - return heap snapshot

## 0.26.0 - 07 Nov 2025

Feature:
- Add origin display (display all or only one)
- Time zone

Bugfix:
- Time zone (wrong timestamp in access data)
- Bandwidth
- Remove column blocked from domains
- Domain adaptive

## 0.25.2 - 04 Nov 2025

Bugfix:
- fixed [Issue](https://github.com/francyfox/BunSqStat/issues/38) Turn on legacy support. Add copy text to popup
- fixed [Issue](https://github.com/francyfox/BunSqStat/issues/37) Add check on empty users

## 0.25.1 - 04 Nov 2025

Bugfix:
- [Issue](https://github.com/francyfox/BunSqStat/issues/36) Double websockets, replace composable fn to store

## 0.25.0 - 03 Nov 2025

Feature:
- UDP logs origins (added prefix to redis log:access:{originPrefix})
- Added origins switcher in settings
- Update interval translated to settings

Bugfix:

- Pause button. Not working after enabling shared workers

## 0.24.0 - 27 Oct 2025

Feature:
- Listen UDP logs (new env)
- Remove chokidar (file watcher)

Bugfix:
- Columns ellipsis for domain tables

## 0.23.0 - 21 Oct 2025

Feature:
- Optimization fix. Replaced websockets to shared worker. (1 browser = 1 client)

## 0.22.7 - 21 Oct 2025

Bugfix:
- Hard http for api

## 0.22.6 - 21 Oct 2025

Bugfix:
- Fixes for production

## 0.22.5 - 21 Oct 2025

Bugfix:
- Fixes for production

## 0.22.4 - 21 Oct 2025

Bugfix:
- ports for production!

## 0.22.3 - 20 Oct 2025

Bugfix:
- redis.conf

## 0.22.2 - 20 Oct 2025

Bugfix:
- Include redis-stack.conf

## 0.22.1 - 17 Oct 2025

Bugfix:
- Locale store persist. Browser locale auto-detect

## 0.22.0 - 16 Oct 2025

Feature:
- i18n (English/Russian)

## 0.21.2 - 15 Oct 2025

Bugfix:
- Removed manual bun download. Changed compile mode

## 0.21.1 - 15 Oct 2025

Test:
- binary backend format

## 0.21.0 - 15 Oct 2025

Bugfix:
- CRITICAL!!! Replaced to Bun baseline for dockerfile. Compatibility with old processors and virtual machines (KVM, LXC etc.)

## 0.2.0 - 13 Oct 2025

Feature:
- Added DOMAINS tab

## 0.1.8 - 09 Oct 2025

Bugfix:
- Aliases for users table
- Fixed/Resizeble user column for users table

## 0.1.7 - 09 Oct 2025

Feature:
- Translated RPS card to GLOBAL tab
- Added USERS tab

## 0.1.6 - 07 Oct 2025

Feature:
- Settings redis maxmemory | user alias | danger zone
- API parse logs | user alias | drop logs + files | drop alias

Bugfix:
- Url search didnt worked with protocol
- Url escape

## 0.1.5 - 02 Oct 2025

Feature:
- GET/SET Config redis maxmemory

## 0.1.4 - 30 Sep 2025

Feature:
- Reset button for search field
- Sort columns for access data table

Bugfix:
- Search field escape (for url, remove http protocol)
- Make components for metrics reactive
- Set duration for chart animation 0. After redraw, start animation from zero

## 0.1.3 - 29 Sep 2025

Feature: 
- Adaptive
- New cards for metrics. Content type / Optimization

Bugfix:
- Log dir for env (log rotate)
- Metrics bytes (use only bytes for server response)

## 0.1.1 - 23 Sep 2025

Bugfix:
- Deploy docker by git ci (ghcr.io)

## 0.1.0 - 22 Sep 2025

Feature:
- file offset (BunFile slice)
- log rotate support (read next file, readMultiplyFiles with limit 1000)
- add base charts

Bugfix:
- replace protocol to http:// | https:// into url
- change id for access logs - timestamp + nanoid for unique value