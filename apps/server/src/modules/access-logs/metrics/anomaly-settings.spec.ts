import { describe, expect, test } from "bun:test";
import { ANOMALY_DEFAULTS, normalizeAnomalySettings } from "./anomaly-settings";

describe("normalizeAnomalySettings", () => {
	test("nothing stored gives the defaults", () => {
		expect(normalizeAnomalySettings({})).toEqual(ANOMALY_DEFAULTS);
	});

	test("Redis hash values arrive as strings", () => {
		const s = normalizeAnomalySettings({
			trafficRequests: "120",
			minScore: "4.5",
		});

		expect(s.trafficRequests).toBe(120);
		expect(s.minScore).toBe(4.5);
		expect(s.clientRequests).toBe(ANOMALY_DEFAULTS.clientRequests);
	});

	test("garbage falls back to the default", () => {
		const s = normalizeAnomalySettings({
			errors: "abc",
			clientErrors: "",
			minBuckets: null,
		});

		expect(s.errors).toBe(ANOMALY_DEFAULTS.errors);
		expect(s.clientErrors).toBe(ANOMALY_DEFAULTS.clientErrors);
		expect(s.minBuckets).toBe(ANOMALY_DEFAULTS.minBuckets);
	});

	test("0 is a valid threshold, not 'missing'", () => {
		expect(
			normalizeAnomalySettings({ trafficRequests: 0 }).trafficRequests,
		).toBe(0);
	});

	test("high severity can never be below the spike threshold", () => {
		const s = normalizeAnomalySettings({ minScore: 8, highScore: 5 });

		expect(s.highScore).toBe(8);
	});

	test("minBuckets stays within what 12 intervals allow", () => {
		expect(normalizeAnomalySettings({ minBuckets: 50 }).minBuckets).toBe(11);
		expect(normalizeAnomalySettings({ minBuckets: 0 }).minBuckets).toBe(1);
		expect(normalizeAnomalySettings({ minBuckets: 2.6 }).minBuckets).toBe(3);
	});
});
