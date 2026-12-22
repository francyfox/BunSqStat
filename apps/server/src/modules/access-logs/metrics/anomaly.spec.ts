import { describe, expect, test } from "bun:test";
import { detectSpike, firstActiveBucket } from "./anomaly";

const steady = (value: number, n = 11) =>
	Array.from({ length: n }, () => value);

describe("detectSpike", () => {
	test("flags a clear jump over steady traffic", () => {
		const spike = detectSpike([...steady(100), 400], { minValue: 50 });

		expect(spike).not.toBeNull();
		expect(spike?.value).toBe(400);
		expect(spike?.baseline).toBe(100);
		expect(spike?.severity).toBe("high");
	});

	test("ignores normal wobble", () => {
		expect(detectSpike([...steady(100), 125], { minValue: 50 })).toBeNull();
	});

	test("ignores a big relative jump below the absolute minimum", () => {
		expect(detectSpike([...steady(0), 4], { minValue: 50 })).toBeNull();
	});

	test("flags a client that was silent and suddenly sends a lot", () => {
		const spike = detectSpike([...steady(0), 500], { minValue: 50 });

		expect(spike?.baseline).toBe(0);
		expect(spike?.severity).toBe("high");
	});

	test("medium severity between the two thresholds", () => {
		const series = [90, 110, 90, 110, 90, 110, 90, 110, 90, 110, 90, 205];
		const spike = detectSpike(series, { minValue: 50 });

		expect(spike?.severity).toBe("medium");
	});

	test("a rising trend is less of a spike than a sudden jump", () => {
		const trend = [10, 20, 30, 40, 50, 60, 70, 80, 90, 100, 110, 120];
		expect(detectSpike(trend, { minValue: 50 })).toBeNull();
	});

	test("without enough history it stays silent", () => {
		expect(detectSpike([0, 0, 900], { minValue: 50 })).toBeNull();
		expect(
			detectSpike([...steady(0), 900], { minValue: 50, baselineFrom: 9 }),
		).toBeNull();
	});

	test("buckets before the data started are not treated as quiet", () => {
		// Data begins in bucket 8: only 3 real buckets before the last one
		const series = [0, 0, 0, 0, 0, 0, 0, 0, 100, 100, 100, 400];

		expect(
			detectSpike(series, { minValue: 50, baselineFrom: 8 })?.baseline,
		).toBe(100);
		// Counting the empty buckets would make the baseline much lower
		expect(detectSpike(series, { minValue: 50 })?.baseline).toBeLessThan(100);
	});

	test("scores depend on the size relative to the threshold, not on the unit", () => {
		const MIB = 1024 * 1024;
		// both are 20x their minimum
		const requests = detectSpike([...steady(0), 600], { minValue: 30 });
		const bytes = detectSpike([...steady(0), 200 * MIB], {
			minValue: 10 * MIB,
		});

		expect(requests?.score).toBeCloseTo(bytes?.score ?? 0, 5);
	});

	test("a drop is not a spike", () => {
		expect(detectSpike([...steady(100), 0], { minValue: 0 })).toBeNull();
	});
});

describe("firstActiveBucket", () => {
	test("finds the first non-empty bucket", () => {
		expect(firstActiveBucket([0, 0, 3, 0, 5])).toBe(2);
	});

	test("-1 for an empty window", () => {
		expect(firstActiveBucket([0, 0, 0])).toBe(-1);
	});
});
