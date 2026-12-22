import { t } from "elysia";
import type { Static } from "typebox";

const domainTotals = t.Array(
	t.Object({
		domain: t.String(),
		requests: t.Number(),
		bytes: t.Number(),
	}),
);

export const AnomalySchema = t.Object({
	type: t.Union([
		t.Literal("traffic_spike"),
		t.Literal("error_spike"),
		t.Literal("client_spike"),
		t.Literal("client_errors"),
	]),
	severity: t.Union([t.Literal("medium"), t.Literal("high")]),
	/** client address, domain, or "all" */
	subject: t.String(),
	metric: t.Union([
		t.Literal("requests"),
		t.Literal("bytes"),
		t.Literal("errors"),
	]),
	value: t.Number(),
	/** what is normal for this subject over the earlier part of the window */
	baseline: t.Number(),
	score: t.Number(),
});

export const InsightsSchema = t.Object({
	/** Response time of requests in the window, ms */
	latency: t.Object({
		count: t.Number(),
		avg: t.Number(),
		p50: t.Number(),
		p95: t.Number(),
		p99: t.Number(),
		max: t.Number(),
	}),
	topDomains: t.Object({
		/** requests and bytes of everything in the window, to show shares */
		totalRequests: t.Number(),
		totalBytes: t.Number(),
		byBytes: domainTotals,
		byRequests: domainTotals,
	}),
	anomalies: t.Array(AnomalySchema),
	system: t.Object({
		source: t.Union([t.Literal("udp"), t.Literal("file")]),
		stored: t.Number(),
		skipped: t.Number(),
		/** entries currently in the index */
		indexedLogs: t.Number(),
		/** ms since the backend last wrote a line; 0 if it never did */
		idleMs: t.Number(),
		/** ms between a request finishing in Squid and the backend storing it */
		delayMs: t.Number(),
		/** only for LOG_SOURCE=file */
		file: t.Optional(
			t.Object({
				path: t.String(),
				size: t.Number(),
				/** bytes of the file not processed yet */
				behindBytes: t.Number(),
				exists: t.Boolean(),
			}),
		),
	}),
});

export type TInsightsResponse = Static<typeof InsightsSchema>;
export type TAnomaly = Static<typeof AnomalySchema>;
