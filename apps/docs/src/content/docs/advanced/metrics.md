---
title: Metrics
description: What the metric cards show and how they are calculated
---

All cards on the **Global** tab follow the selected period (the last hour by default).

## RPS

- **Rate**: requests per second over the **last minute** of the period.
- **Number under it**: requests in the whole period.
- **Chart**: the period is split into 12 equal intervals (5 minutes for one hour). Each bar is the average rate in its interval, and the newest bar always ends at the end of the period.

## Response time

Percentiles of the request duration (Squid's response time, in milliseconds): **p50** (the median), **p95** and **p99**, plus the average and the slowest request. The average hides slow requests, so look at p95 and p99.

## Top domains

The 10 busiest domains, once by traffic and once by number of requests, with each one's share of the total.

## Anomalies

The newest of the 12 intervals is compared with the ones before it. If it is much higher than usual, it is reported.

| Type | What is checked |
|---|---|
| Traffic spike | requests or traffic of all clients together |
| Errors spike | failed requests (status 400 and above), all clients together |
| Client spike | requests or traffic of one client |
| Client errors | failed requests of one client (for example a burst of 403) |

How a spike is decided: `score = (latest - average of earlier intervals) / spread`, where the spread is the standard deviation, but never less than 25% of the average. A score from **3** is reported, from **6** it is marked high.

Protection against false alarms:

- Below a **minimum** per interval nothing is reported (a jump from 0 to 4 requests is not an incident).
- With fewer than 3 earlier intervals that have data (a fresh install) nothing is reported.
- A slow growth is not a spike, a sudden jump is. A drop is never reported.

Only the latest interval is checked, so a spike that ended two intervals ago is no longer shown, and a sudden stop of traffic is not detected.

### Thresholds

Open **Settings → Anomaly detection**. Changes apply at once and are stored in Redis.

| Setting | Default |
|---|---|
| Report from score | 3 |
| High severity from score | 6 |
| Earlier intervals needed (of 12) | 3 |
| All traffic: requests / MiB / failed requests per interval | 50 / 20 / 20 |
| One client: requests / MiB / failed requests per interval | 30 / 10 / 15 |

**Restore defaults** resets all of them.

## System

| Field | Meaning |
|---|---|
| Log source | `udp` or `file` |
| Stored / Skipped | lines saved, and lines that could not be parsed |
| In index | records in the search index |
| Last write | when the backend last saved a line. A warning appears after 5 minutes without new logs |
| Squid → Redis delay | time between the request finishing in Squid and the record being saved |
| File not processed yet | `file` mode: bytes of the log the backend has not read yet |

## API

The same data is available over HTTP (interactive docs at `/openapi`):

- `GET /stats/access-logs/metrics` and `GET /stats/access-logs/metrics/insights`: query `startTime`, `endTime` (milliseconds).
- `GET`, `POST`, `DELETE /settings/anomalies`: read, save and reset the thresholds.
