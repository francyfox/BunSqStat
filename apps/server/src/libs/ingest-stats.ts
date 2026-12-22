import { redisClient } from "@/libs/redis";

const KEY = "stats:ingest";

export interface IngestStats {
	stored: number;
	skipped: number;
	/** When the backend last wrote a line (ms). */
	lastStoredAt: number;
	/** Timestamp of the newest stored log line itself (ms). */
	lastLineAt: number;
}

/**
 * Counters live in Redis, not in memory: the primary process ingests, while
 * the worker that answers the HTTP request may be a different process.
 */
export const IngestStatsStore = {
	async record(batch: {
		stored: number;
		skipped: number;
		lastLineAt?: number;
	}) {
		try {
			await Promise.all([
				redisClient.send("HINCRBY", [KEY, "stored", String(batch.stored)]),
				redisClient.send("HINCRBY", [KEY, "skipped", String(batch.skipped)]),
				redisClient.send("HSET", [
					KEY,
					"lastStoredAt",
					String(Date.now()),
					...(batch.lastLineAt ? ["lastLineAt", String(batch.lastLineAt)] : []),
				]),
			]);
		} catch (error) {
			// Statistics must never break ingestion
			console.error("Failed to record ingest stats:", error);
		}
	},

	async read(): Promise<IngestStats> {
		const [stored, skipped, lastStoredAt, lastLineAt] = (await redisClient.send(
			"HMGET",
			[KEY, "stored", "skipped", "lastStoredAt", "lastLineAt"],
		)) as (string | null)[];

		return {
			stored: Number(stored ?? 0),
			skipped: Number(skipped ?? 0),
			lastStoredAt: Number(lastStoredAt ?? 0),
			lastLineAt: Number(lastLineAt ?? 0),
		};
	},
};
