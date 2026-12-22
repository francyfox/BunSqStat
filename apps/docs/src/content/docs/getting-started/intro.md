---
title: Quick start
description: Quick start
---

**Requirements:**

Server:
- x64
- Squid 3.2+ (UDP logs support)
- MEMORY: 190MB RAM
- Nehalem (1st gen Core) or newer (i use baseline bun version for KVM support)
- STORAGE: 1.2GB
- Docker

Web client:

- Google Chrome/Firefox latest version. Edge and Safari may contain some bugs. I don't support the oldest browsers.

Install the latest version of BunSqStat analyzer from 

### Using Docker Run (Simplest)

```bash
docker run -d \
  --name bunsqstat \
  -p 80:80 \
  -e SQUID_LISTENERS=0.0.0.0:5140,0.0.0.0:5141,... \
  ghcr.io/francyfox/bunsqstat:latest
```

### Using Docker Compose

```yaml
services:
    bunsqstat_client:
      image: ghcr.io/francyfox/bunsqstat:latest
      container_name: bunsqstat-client
      restart: unless-stopped
      env:
        SQUID_LISTENERS: "0.0.0.0:5140,0.0.0.0:5141,..."
      ports:
        - "8078:80" # Web UI
      healthcheck:
        test: ["CMD", "curl", "-f", "http://localhost/api/health"]
        interval: 30s
        timeout: 10s
        retries: 3
        start_period: 30s
      networks:
        - squid-internal
```

All logs in `app/logs` directory.

For the work, we need to open udp access logs on squid. Add this line to `squid.conf` file.

```text
access_log udp://your_bunsqstat_ip:5140 squid
```

If you're working with squid in one stack, you can set container name like `udp://bunsqstat_client:5140`. But if you're 
working with many squid servers you can set macvlan (local ip). At the end chose your squid user. By default, its squid.

## Log source: UDP or file

BunSqStat can receive Squid's access log in two ways. Pick one with `LOG_SOURCE` (default `udp`). They do not run together.

| | `udp` (default) | `file` |
|---|---|---|
| How | Squid sends every line over UDP | the backend follows the access log file |
| Delay | real time | up to `LOG_POLL_MS` (500 ms) after Squid writes |
| Backend is down | lines are lost | nothing is lost, they are read on the next start |
| Fits | statistics | events you must not miss (security) |

### File mode

Make Squid write the log to a file instead of UDP (in `squid.conf`):

```text
# files must be readable by the backend user (the default umask 027 hides them)
umask 022
access_log stdio:/var/log/squid/access.log squid
```

The log folder must be writable by the user Squid runs as (`squid` in the Docker image, uid 3128). Then point the backend to the file:

```bash
LOG_SOURCE=file
LOG_FILE=/app/logs/access.log
```

In Docker mount the same folder into both containers, for example `./logs:/var/log/squid` for Squid and `./logs:/app/logs:ro` for BunSqStat.

How it behaves:

- **First start** reads only what is written from now on. To load the file that already exists, set `LOG_FROM_START=true` once.
- **Restart**: the position (file and offset) is stored in Redis, so everything written while the backend was down is read on the next start.
- **Rotation** (`squid -k rotate`, `logfile_rotate`): the old file is read to the end, then the new one. A file truncated in place is read from the top.
- **A line that can't be parsed** is skipped and written to the backend log together with its text. The other lines are still stored.
- A line is never stored twice: re-reading it overwrites the same record.

If you change the Squid config with a bind-mounted single file, restart the container: `squid -k reconfigure` does not see a file that was replaced.
