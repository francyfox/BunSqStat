import { stat } from "node:fs/promises";
import { config } from "@/config";
import { IngestStatsStore } from "@/libs/ingest-stats";
import { redisClient } from "@/libs/redis";
import {
	detectSpike,
	firstActiveBucket,
	type Spike,
} from "@/modules/access-logs/metrics/anomaly";
import {
	AnomalySettingsService,
	type TAnomalySettings,
} from "@/modules/access-logs/metrics/anomaly-settings";
import type {
	TAnomaly,
	TInsightsResponse,
} from "@/modules/access-logs/metrics/insights-types";

const BUCKETS = 12;
const WINDOW_MS = 60 * 60 * 1000;
const TOP_DOMAINS = 10;
const MAX_ANOMALIES = 20;
/** Rows kept when grouping clients by time bucket; the busiest clients first. */
const MAX_CLIENT_ROWS = 10_000;
const MIB = 1024 * 1024;

type Row = Record<string, string>;

async function aggregate(
	query: string,
	steps: (string | number)[],
): Promise<Row[]> {
	const { results } = await redisClient.send("FT.AGGREGATE", [
		"log_idx",
		query,
		...steps.map(String),
	]);

	return (results ?? []).map(
		(r: { extra_attributes: Row }) => r.extra_attributes,
	);
}

interface Window {
	start: number;
	end: number;
	bucketMs: number;
	query: string;
}

function toWindow(startTime?: number, endTime?: number): Window {
	const end = endTime || Date.now();
	const start = startTime || end - WINDOW_MS;

	return {
		start,
		end,
		bucketMs: (end - start) / BUCKETS,
		query: `@timestamp:[${start} ${end}]`,
	};
}

/** The same bucketing as the RPS chart: 12 equal slices of the window, the last one ends at `end`. */
function bucketStep(w: Window): (string | number)[] {
	return [
		"APPLY",
		`floor((@timestamp - ${w.start}) / ${w.bucketMs})`,
		"AS",
		"bucket",
	];
}

const bucketIndex = (row: Row) => Math.min(Number(row["bucket"]), BUCKETS - 1);

const ERROR_STEP = ["APPLY", "(@resultStatus>=400)", "AS", "err"];

export const AccessLogsInsightsService = {
	/** Response time distribution of every request in the window. */
	async getLatency(w: Window): Promise<TInsightsResponse["latency"]> {
		const [row] = await aggregate(w.query, [
			"GROUPBY",
			0,
			"REDUCE",
			"COUNT",
			0,
			"AS",
			"count",
			"REDUCE",
			"AVG",
			1,
			"@duration",
			"AS",
			"avg",
			"REDUCE",
			"MAX",
			1,
			"@duration",
			"AS",
			"max",
			"REDUCE",
			"QUANTILE",
			2,
			"@duration",
			0.5,
			"AS",
			"p50",
			"REDUCE",
			"QUANTILE",
			2,
			"@duration",
			0.95,
			"AS",
			"p95",
			"REDUCE",
			"QUANTILE",
			2,
			"@duration",
			0.99,
			"AS",
			"p99",
		]);

		return {
			count: Number(row?.["count"] ?? 0),
			avg: Number(row?.["avg"] ?? 0),
			p50: Number(row?.["p50"] ?? 0),
			p95: Number(row?.["p95"] ?? 0),
			p99: Number(row?.["p99"] ?? 0),
			max: Number(row?.["max"] ?? 0),
		};
	},

	async getTopDomains(w: Window): Promise<TInsightsResponse["topDomains"]> {
		const top = (sortBy: "bytes" | "requests") =>
			aggregate(w.query, [
				"LOAD",
				1,
				"@domain",
				"GROUPBY",
				1,
				"@domain",
				"REDUCE",
				"COUNT",
				0,
				"AS",
				"requests",
				"REDUCE",
				"SUM",
				1,
				"@bytes",
				"AS",
				"bytes",
				"SORTBY",
				2,
				`@${sortBy}`,
				"DESC",
				"MAX",
				TOP_DOMAINS,
			]);

		const [byBytes, byRequests, [totals]] = await Promise.all([
			top("bytes"),
			top("requests"),
			aggregate(w.query, [
				"GROUPBY",
				0,
				"REDUCE",
				"COUNT",
				0,
				"AS",
				"requests",
				"REDUCE",
				"SUM",
				1,
				"@bytes",
				"AS",
				"bytes",
			]),
		]);

		const toItem = (r: Row) => ({
			domain: r["domain"] ?? "",
			requests: Number(r["requests"] ?? 0),
			bytes: Number(r["bytes"] ?? 0),
		});

		return {
			totalRequests: Number(totals?.["requests"] ?? 0),
			totalBytes: Number(totals?.["bytes"] ?? 0),
			byBytes: byBytes.map(toItem),
			byRequests: byRequests.map(toItem),
		};
	},

	/**
	 * Looks at the newest slice of the window and asks: is this unusual compared
	 * with the slices before it? Needs at least a few earlier slices with data.
	 */
	async getAnomalies(w: Window, cfg: TAnomalySettings): Promise<TAnomaly[]> {
		const [globalRows, clientRows] = await Promise.all([
			aggregate(w.query, [
				...bucketStep(w),
				...ERROR_STEP,
				"GROUPBY",
				1,
				"@bucket",
				"REDUCE",
				"COUNT",
				0,
				"AS",
				"requests",
				"REDUCE",
				"SUM",
				1,
				"@bytes",
				"AS",
				"bytes",
				"REDUCE",
				"SUM",
				1,
				"@err",
				"AS",
				"errors",
			]),
			aggregate(w.query, [
				...bucketStep(w),
				...ERROR_STEP,
				"GROUPBY",
				2,
				"@clientIP",
				"@bucket",
				"REDUCE",
				"COUNT",
				0,
				"AS",
				"requests",
				"REDUCE",
				"SUM",
				1,
				"@bytes",
				"AS",
				"bytes",
				"REDUCE",
				"SUM",
				1,
				"@err",
				"AS",
				"errors",
				"SORTBY",
				2,
				"@bytes",
				"DESC",
				"MAX",
				MAX_CLIENT_ROWS,
			]),
		]);

		const series = (rows: Row[], metric: string) => {
			const out = new Array<number>(BUCKETS).fill(0);
			for (const row of rows) {
				const index = bucketIndex(row);
				out[index] = (out[index] ?? 0) + Number(row[metric] ?? 0);
			}
			return out;
		};

		const requests = series(globalRows, "requests");
		const firstActive = firstActiveBucket(requests);
		if (firstActive === -1) return [];

		const found: TAnomaly[] = [];
		const add = (
			spike: Spike | null,
			type: TAnomaly["type"],
			subject: string,
			metric: TAnomaly["metric"],
		) => {
			if (spike) {
				found.push({
					type,
					subject,
					metric,
					severity: spike.severity,
					value: spike.value,
					baseline: spike.baseline,
					score: spike.score,
				});
			}
		};
		const opts = (minValue: number) => ({
			minValue,
			baselineFrom: firstActive,
			minScore: cfg.minScore,
			highScore: cfg.highScore,
			minBaseline: cfg.minBuckets,
		});

		add(
			detectSpike(requests, opts(cfg.trafficRequests)),
			"traffic_spike",
			"all",
			"requests",
		);
		add(
			detectSpike(
				series(globalRows, "bytes"),
				opts(cfg.trafficMegabytes * MIB),
			),
			"traffic_spike",
			"all",
			"bytes",
		);
		add(
			detectSpike(series(globalRows, "errors"), opts(cfg.errors)),
			"error_spike",
			"all",
			"errors",
		);

		const perClient = new Map<string, Row[]>();
		for (const row of clientRows) {
			const client = (row["clientIP"] ?? "").replaceAll("_", ".");
			if (!client || client === "-") continue;
			perClient.set(client, [...(perClient.get(client) ?? []), row]);
		}

		for (const [client, rows] of perClient) {
			add(
				detectSpike(series(rows, "requests"), opts(cfg.clientRequests)),
				"client_spike",
				client,
				"requests",
			);
			add(
				detectSpike(series(rows, "bytes"), opts(cfg.clientMegabytes * MIB)),
				"client_spike",
				client,
				"bytes",
			);
			add(
				detectSpike(series(rows, "errors"), opts(cfg.clientErrors)),
				"client_errors",
				client,
				"errors",
			);
		}

		return found
			.sort(
				(a, b) =>
					Number(b.severity === "high") - Number(a.severity === "high") ||
					b.score - a.score,
			)
			.slice(0, MAX_ANOMALIES);
	},

	async getSystem(): Promise<TInsightsResponse["system"]> {
		const [ingest, indexed] = await Promise.all([
			IngestStatsStore.read(),
			redisClient.send("FT.SEARCH", ["log_idx", "*", "LIMIT", "0", "0"]),
		]);

		const system: TInsightsResponse["system"] = {
			source: config.LOG_SOURCE,
			stored: ingest.stored,
			skipped: ingest.skipped,
			indexedLogs: Number(indexed.total_results ?? 0),
			idleMs: ingest.lastStoredAt ? Date.now() - ingest.lastStoredAt : 0,
			delayMs:
				ingest.lastStoredAt && ingest.lastLineAt
					? Math.max(0, ingest.lastStoredAt - ingest.lastLineAt)
					: 0,
		};

		if (config.LOG_SOURCE === "file") {
			system.file = await this.getFileState(config.LOG_FILE);
		}

		return system;
	},

	async getFileState(path: string) {
		const [info, saved] = await Promise.all([
			stat(path).catch(() => null),
			redisClient.get(`logtail:state:${path}`),
		]);

		if (!info) return { path, size: 0, behindBytes: 0, exists: false };

		const state = saved
			? (JSON.parse(saved) as { inode: number; offset: number })
			: null;
		// A different inode means the file was rotated and the new one is still unread
		const behindBytes =
			state && state.inode === info.ino
				? Math.max(0, info.size - state.offset)
				: state
					? info.size
					: 0;

		return { path, size: info.size, behindBytes, exists: true };
	},

	async getInsights(
		startTime?: number,
		endTime?: number,
	): Promise<TInsightsResponse> {
		const w = toWindow(startTime, endTime);
		const settings = await AnomalySettingsService.get();
		const [latency, topDomains, anomalies, system] = await Promise.all([
			this.getLatency(w),
			this.getTopDomains(w),
			this.getAnomalies(w, settings),
			this.getSystem(),
		]);

		return { latency, topDomains, anomalies, system };
	},
};
