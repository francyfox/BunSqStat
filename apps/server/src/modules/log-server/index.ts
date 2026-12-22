import { config } from "@/config";
import { IngestStatsStore } from "@/libs/ingest-stats";
import { logger } from "@/libs/logger";
import { REDIS_WS_CHANNEL, redisClient } from "@/libs/redis";
import { AccessLogService } from "@/modules/access-logs/service";
import { ParserService } from "@/modules/parser/service";

export const LogServer = {
	get listeners() {
		return config.SQUID_LISTENERS.trim()
			.split(",")
			.map((i) => {
				const [host, port] = i.split(":");

				if (!host || !port) {
					throw new Error("Invalid host or port");
				}

				return {
					host,
					port,
				};
			});
	},

	async start() {
		await ParserService.createIndex();
		await ParserService.addPrefix();

		for (const listener of this.listeners) {
			try {
				const socket = await Bun.udpSocket({
					hostname: listener.host,
					port: Number(listener.port),
					socket: {
						async data(_, data, _$1, address) {
							const startTime = performance.now();
							const logEntries = data.toString("utf8").trim().split("\n");
							const id = address.replaceAll(".", "");
							const { items, total } = await ParserService.getAll();
							const origin = items.find((i: any) => i.id === id);
							const prefix = origin?.prefix ?? `o${total + 1}`;

							if (!origin) {
								await ParserService.add(id, undefined, address, prefix);
							} else {
								if (!origin.listen) return;
							}

							// One bad line must not drop the whole datagram
							const { skipped, stored, lastTimestamp } =
								await AccessLogService.readLogs(logEntries, prefix, {
									skipInvalid: true,
								});

							for (const { index, error } of skipped) {
								logger.error(
									{
										operation: "parse_udp_line",
										url: `${listener.host}:${listener.port}`,
									},
									`${error instanceof Error ? error.message : String(error)} | line: ${logEntries[index]?.slice(0, 300)}`,
								);
							}

							await IngestStatsStore.record({
								stored,
								skipped: skipped.length,
								lastLineAt: lastTimestamp,
							});
							redisClient.publish(
								REDIS_WS_CHANNEL,
								JSON.stringify({ changedLinesCount: stored }),
							);
							logger.info(
								{
									operation: "process_data",
									startTime,
									count: stored,
									url: `${listener.host}:${listener.port}`,
								},
								"store",
							);
						},
						error(_, error) {
							logger.error(
								{
									operation: "process_data",
									url: `${listener.host}:${listener.port}`,
								},
								error.message,
							);
						},
					},
				});
				console.log(
					`📦 Created UDP socket ${socket.address.address}:${socket.address.port}`,
				);
				logger.info(
					{
						operation: "udp_add",
						startTime: 0,
						url: `${listener.host}:${listener.port}`,
					},
					`${listener.host}:${listener.port} udp started`,
				);

				const shutdown = () => {
					console.log("Graceful shutdown: closing UDP socket...");
					socket.close();
				};

				process.on("SIGINT", shutdown);
				process.on("SIGTERM", shutdown);
			} catch (e) {
				const error = e as Error;
				logger.error(
					{
						operation: "udp_add",
						url: `${listener.host}:${listener.port}`,
					},
					error.message,
				);
			}
		}
	},
};
