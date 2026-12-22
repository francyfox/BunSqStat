---
title: Configuration
description: Environment variables of the backend
---

The backend reads its settings from environment variables (`.env` file or the container environment). Everything has a default, so only change what you need.

## Logs

| Variable | Default | Description |
|---|---|---|
| `LOG_SOURCE` | `udp` | `udp` or `file`. See [Log source](/getting-started/intro/#log-source-udp-or-file) |
| `SQUID_LISTENERS` | `0.0.0.0:5140` | UDP addresses to listen on, comma separated: `0.0.0.0:5140,0.0.0.0:5141`. Used with `LOG_SOURCE=udp` |
| `LOG_FILE` | `/var/log/squid/access.log` | Access log to follow with `LOG_SOURCE=file` |
| `LOG_FROM_START` | `false` | `file`: on the very first start read the existing file from the beginning |
| `LOG_POLL_MS` | `500` | `file`: how often the file is checked, ms |
| `LOG_FORMAT` | Squid `squid` format | Custom log format. Must match `logformat` in Squid |

## Server

| Variable | Default | Description |
|---|---|---|
| `NODE_ENV` | `development` | `development`, `production` or `test` |
| `BACKEND_PORT` | `3000` | HTTP and WebSocket port |
| `CLUSTER_MODE` | `false` | Run up to 4 API workers. Logs are still received by one primary process |
| `SENTRY_ENABLED` | `true` | Send error reports. Set `false` to turn telemetry off |

## Redis

| Variable | Default | Description |
|---|---|---|
| `REDIS_HOST` | `localhost` | |
| `REDIS_PORT` | `6379` | |
| `REDIS_PASSWORD` | | |
| `REDIS_TLS_CA` | `/tls/ca.crt` | The backend always connects over TLS with a client certificate |
| `REDIS_TLS_CERT` | `/tls/client.crt` | |
| `REDIS_TLS_KEY` | `/tls/client.key` | |

An unknown value (for example `LOG_SOURCE=tcp`) is reported at start-up.

## What is changed in the interface

Anomaly thresholds are not environment variables: edit them in **Settings**, see [Metrics](/advanced/metrics/#anomalies).
