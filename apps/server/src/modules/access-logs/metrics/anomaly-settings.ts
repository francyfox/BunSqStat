import { t } from "elysia";
import type { Static } from "typebox";
import { redisClient } from "@/libs/redis";

const KEY = "settings:anomaly";

/**
 * Anomaly thresholds, editable on the settings page. "Minimum" values stop
 * tiny numbers from being reported: a jump from 0 to 4 requests is not an incident.
 */
export const AnomalySettingsSchema = t.Object({
	/** how many "standard deviations" above normal is a spike */
	minScore: t.Number({ minimum: 1 }),
	/** from this score on the anomaly is high severity */
	highScore: t.Number({ minimum: 1 }),
	/** earlier intervals with data needed before anything can be called unusual (of 12) */
	minBuckets: t.Integer({ minimum: 1, maximum: 11 }),

	/** all clients together, requests per interval */
	trafficRequests: t.Number({ minimum: 0 }),
	/** all clients together, MiB per interval */
	trafficMegabytes: t.Number({ minimum: 0 }),
	/** all clients together, failed (4xx/5xx) requests per interval */
	errors: t.Number({ minimum: 0 }),

	/** one client, requests per interval */
	clientRequests: t.Number({ minimum: 0 }),
	/** one client, MiB per interval */
	clientMegabytes: t.Number({ minimum: 0 }),
	/** one client, failed requests per interval */
	clientErrors: t.Number({ minimum: 0 }),
});

export type TAnomalySettings = Static<typeof AnomalySettingsSchema>;

export const ANOMALY_DEFAULTS: TAnomalySettings = {
	minScore: 3,
	highScore: 6,
	minBuckets: 3,
	trafficRequests: 50,
	trafficMegabytes: 20,
	errors: 20,
	clientRequests: 30,
	clientMegabytes: 10,
	clientErrors: 15,
};

/** Keeps stored values usable even if they were edited by hand or an older version wrote them. */
export function normalizeAnomalySettings(
	raw: Partial<Record<keyof TAnomalySettings, unknown>>,
): TAnomalySettings {
	const result = { ...ANOMALY_DEFAULTS };

	for (const key of Object.keys(
		ANOMALY_DEFAULTS,
	) as (keyof TAnomalySettings)[]) {
		const stored = raw[key];
		// Number(null) and Number("") are 0, which would silently turn "missing" into "no threshold"
		if (stored === undefined || stored === null || stored === "") continue;

		const value = Number(stored);
		if (Number.isFinite(value)) result[key] = value;
	}

	result.minBuckets = Math.min(11, Math.max(1, Math.round(result.minBuckets)));
	result.highScore = Math.max(result.highScore, result.minScore);

	return result;
}

export const AnomalySettingsService = {
	async get(): Promise<TAnomalySettings> {
		const stored = await redisClient.send("HGETALL", [KEY]);
		return normalizeAnomalySettings(stored ?? {});
	},

	async set(values: TAnomalySettings): Promise<TAnomalySettings> {
		const normalized = normalizeAnomalySettings(values);
		await redisClient.hset(
			KEY,
			Object.fromEntries(
				Object.entries(normalized).map(([k, v]) => [k, String(v)]),
			),
		);
		return normalized;
	},

	async reset() {
		await redisClient.del(KEY);
	},
};
