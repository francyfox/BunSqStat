export type Severity = "medium" | "high";

export interface Spike {
	value: number;
	baseline: number;
	score: number;
	severity: Severity;
}

export interface SpikeOptions {
	/** Ignore anything below this absolute value: a jump from 0 to 2 requests is not an incident. */
	minValue: number;
	/** How many "standard deviations" above normal counts as a spike. */
	minScore?: number;
	/** From this score on the spike is high severity. */
	highScore?: number;
	/** First bucket that holds real history; earlier buckets are before data started and must not count as "quiet". */
	baselineFrom?: number;
	/** The baseline needs at least this many buckets to say what "normal" is. */
	minBaseline?: number;
}

/**
 * Compares the newest bucket (last item) with the buckets before it.
 *
 * score = (current - mean) / spread, where spread is the standard deviation
 * but never below 25% of the mean (steady traffic has a tiny deviation, which
 * would flag every small wobble), never below 10% of `minValue` (a series of
 * zeros, and it keeps scores of requests and bytes on a comparable scale) and
 * never below 1.
 */
export function detectSpike(
	series: number[],
	options: SpikeOptions,
): Spike | null {
	const {
		minValue,
		minScore = 3,
		highScore = 6,
		baselineFrom = 0,
		minBaseline = 3,
	} = options;

	const value = series[series.length - 1] ?? 0;
	const baseline = series.slice(baselineFrom, -1);

	if (value < minValue || baseline.length < minBaseline) return null;

	const mean = baseline.reduce((sum, v) => sum + v, 0) / baseline.length;
	const variance =
		baseline.reduce((sum, v) => sum + (v - mean) ** 2, 0) / baseline.length;
	const spread = Math.max(Math.sqrt(variance), mean * 0.25, minValue * 0.1, 1);
	const score = (value - mean) / spread;

	if (score < minScore) return null;

	return {
		value,
		baseline: mean,
		score,
		severity: score >= highScore ? "high" : "medium",
	};
}

/** Index of the first bucket that has any activity, or -1 if the window is empty. */
export function firstActiveBucket(series: number[]): number {
	return series.findIndex((v) => v > 0);
}
