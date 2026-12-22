import { config } from "@/config";
import { IngestStatsStore } from "@/libs/ingest-stats";
import { logger } from "@/libs/logger";
import { REDIS_WS_CHANNEL, redisClient } from "@/libs/redis";
import { AccessLogService } from "@/modules/access-logs/service";
import { ParserService } from "@/modules/parser/service";
import { FileTailer, type TailLine, type TailState } from "./tail";

const ORIGIN_ID = "file";
const stateKey = (path: string) => `logtail:state:${path}`;

async function loadState(path: string): Promise<TailState | null> {
	const raw = await redisClient.get(stateKey(path));
	if (!raw) return null;

	const state = JSON.parse(raw) as Partial<TailState>;
	return typeof state.inode === "number" && typeof state.offset === "number"
		? { inode: state.inode, offset: state.offset }
		: null;
}

/** Finds (or registers) the origin the file's lines are filed under. */
async function resolvePrefix(path: string) {
	const { items, total } = await ParserService.getAll();
	const origin = items.find((i: { id: string }) => i.id === ORIGIN_ID);

	if (origin) return { prefix: origin.prefix as string, listen: origin.listen };

	const prefix = `o${total + 1}`;
	await ParserService.add(ORIGIN_ID, undefined, path, prefix);
	return { prefix, listen: true };
}

let tailer: FileTailer | null = null;

/**
 * Reads the Squid access log from a file instead of UDP. Slower to show up
 * (Squid flushes files in blocks) but nothing is lost while the backend is
 * down: the position is stored in Redis and picked up on the next start.
 */
export const LogFile = {
	async start() {
		const path = config.LOG_FILE;
		await ParserService.createIndex();
		await ParserService.addPrefix();

		tailer = new FileTailer({
			path,
			fromStart: config.LOG_FROM_START,
			pollMs: config.LOG_POLL_MS,
			loadState: () => loadState(path),
			saveState: async (state) => {
				await redisClient.set(stateKey(path), JSON.stringify(state));
			},
			onLines: async (lines: TailLine[], inode: number) => {
				const startTime = performance.now();
				const { prefix, listen } = await resolvePrefix(path);
				if (!listen) return;

				// (inode, offset) never repeats, so reading a line twice only overwrites it
				const { skipped, stored, lastTimestamp } =
					await AccessLogService.readLogs(
						lines.map((l) => l.text),
						prefix,
						{
							skipInvalid: true,
							idSuffix: (index) => `${inode}-${lines[index]?.offset}`,
						},
					);

				for (const { index, error } of skipped) {
					logger.error(
						{ operation: "parse_file_line", url: path },
						`offset ${lines[index]?.offset}: ${error instanceof Error ? error.message : String(error)} | line: ${lines[index]?.text.slice(0, 300)}`,
					);
				}

				await IngestStatsStore.record({
					stored,
					skipped: skipped.length,
					lastLineAt: lastTimestamp,
				});
				await redisClient.publish(
					REDIS_WS_CHANNEL,
					JSON.stringify({ changedLinesCount: stored }),
				);
				logger.info(
					{
						operation: "process_data",
						startTime,
						count: stored,
						url: path,
					},
					"store",
				);
			},
			onError: (error) => {
				logger.error(
					{ operation: "tail_file", url: path },
					error instanceof Error ? error.message : String(error),
				);
			},
		});

		tailer.start();
		console.log(`📄 Following ${path} (poll ${config.LOG_POLL_MS} ms)`);
	},

	async stop() {
		await tailer?.stop();
		tailer = null;
	},
};
