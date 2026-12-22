import { parse } from "@repo/parser";
import { nanoid } from "nanoid";
import { config } from "@/config";
import { fieldTypes, regexMap } from "@/consts";
import { InvalidSearchError, isSearchSyntaxError } from "@/libs/errors";
import { redisClient } from "@/libs/redis";
import type { getLogParams } from "@/modules/access-logs/types";
import { extractDomain } from "@/utils/string";

export const AccessLogService = {
	name: "access",
	regexMap,
	fieldTypes,

	async dropLogs() {
		const logKeys = await redisClient.keys("log:access:*");
		const fileKeys = await redisClient.keys("file:access*");

		if (logKeys.length > 0) {
			await redisClient.del(...logKeys);
		}

		if (fileKeys.length > 0) {
			await redisClient.del(...fileKeys);
		}
	},

	/**
	 * @description Use after readAccessLogs, because we need check field types
	 */
	async createIndex(prefix: string = "") {
		try {
			await redisClient.send("FT.DROPINDEX", ["log_idx"]);
		} catch (_) {
			// No existing index, continue with creation
		}

		const indexes = [];

		for (const key of this.regexMap.keys()) {
			indexes.push(key);
			indexes.push(this.fieldTypes.get(key));
		}

		const args =
			`log_idx on HASH PREFIX 1 log:access:${prefix} SCHEMA ${indexes.join(" ")}`.split(
				" ",
			);

		try {
			await redisClient.send("FT.CREATE", args);
		} catch (_) {
			// No existing index, continue with creation
		}
	},

	/**
	 * Parses and stores log lines.
	 * @param idSuffix makes the id deterministic (the same line always gets the
	 *   same key), so re-reading a line overwrites it instead of duplicating it.
	 * @param skipInvalid store the good lines even if some can't be parsed
	 * @returns how many lines were skipped
	 */
	async readLogs(
		logLines: string[],
		prefix = "o",
		options: {
			idSuffix?: (index: number) => string;
			skipInvalid?: boolean;
		} = {},
	): Promise<{
		skipped: { index: number; error: unknown }[];
		stored: number;
		/** Timestamp (ms) of the newest stored line */
		lastTimestamp: number;
	}> {
		const skipped: { index: number; error: unknown }[] = [];
		if (logLines.length === 0) return { skipped, stored: 0, lastTimestamp: 0 };

		const toExtra = (index: number) => (i: Record<string, string>) => ({
			id: `access:${prefix}:${i["timestamp"]}_${options.idSuffix?.(index) ?? nanoid(5)}`,
			from: prefix,
			domain: extractDomain(i["url"] ?? ""),
		});

		const parsed: Record<string, string>[] = [];
		if (options.skipInvalid) {
			for (const [index, line] of logLines.entries()) {
				try {
					parsed.push(...parse([line], toExtra(index), config.LOG_FORMAT));
				} catch (error) {
					skipped.push({ index, error });
				}
			}
		} else {
			// parse() visits the lines in order
			let index = 0;
			parsed.push(
				...parse(logLines, (i) => toExtra(index++)(i), config.LOG_FORMAT),
			);
		}

		await Promise.all(
			parsed.flatMap((item) => {
				const logKey = `log:${item["id"]}`;
				return [
					redisClient.hset(logKey, item),
					redisClient.expire(logKey, 604800), // 7 days
				];
			}),
		);

		const lastTimestamp = parsed.reduce(
			(max, item) => Math.max(max, Number(item["timestamp"]) || 0),
			0,
		);

		return { skipped, stored: parsed.length, lastTimestamp };
	},

	async getLogs({ search, sortBy, page, fields, prefix }: getLogParams = {}) {
		const keys = await redisClient.keys(`log:${prefix ?? "*"}`);
		const total = keys.length;

		const pageSize = 10;
		const returnFields = fields ? `RETURN ${fields.join(" ")}` : "";

		const args = [
			"log_idx",
			search || "*",
			"SORTBY",
			...(sortBy || "timestamp,DESC").split(",").map((s) => s.trim()),
			"LIMIT",
			(((page || 1) - 1) * pageSize).toString(),
			pageSize.toString(),
			returnFields,
		]
			.flat()
			.filter(Boolean) as string[];

		let response: Awaited<ReturnType<typeof redisClient.send>>;
		try {
			response = await redisClient.send("FT.SEARCH", args);
		} catch (error) {
			// search/sortBy come from the user: a bad one is a 400, not a server failure
			if (isSearchSyntaxError(error))
				throw new InvalidSearchError(error.message);
			throw error;
		}
		const items = response.results.map((i: any) => i.extra_attributes);

		return {
			items,
			total,
			count: response.total_results,
		};
	},
};
