import { tmpdir } from "node:os";
import { writeHeapSnapshot } from "node:v8";
import { Elysia, t } from "elysia";
import { redisClient } from "@/libs/redis";
import {
	ANOMALY_DEFAULTS,
	AnomalySettingsSchema,
	AnomalySettingsService,
} from "@/modules/access-logs/metrics/anomaly-settings";
import { AccessLogService } from "@/modules/access-logs/service";
import { ParserService } from "@/modules/parser/service";
import { SettingsService } from "@/modules/settings/service";
import { chuck } from "@/utils/array";

export const Settings = new Elysia()
	.get("settings/origin/prefix", async () => {
		const response = await ParserService.getPrefix();

		return {
			item: response,
		};
	})
	.post(
		"settings/origin/prefix",
		{
			body: t.Object({
				prefix: t.String({ description: "prefix from origin: o1, o2, ..." }),
			}),
			response: t.Object({
				success: t.Boolean(),
			}),
		},
		async ({ body }) => {
			const { prefix } = body;
			await ParserService.addPrefix(prefix);
			await AccessLogService.createIndex(prefix);

			return {
				success: true,
			};
		},
	)
	.get(
		"settings/origin",
		{
			detail: { description: "Get origin from UDP logs" },
			response: t.Object({
				items: t.Array(
					t.Object({
						id: t.String(),
						prefix: t.String(),
						host: t.String(),
						listen: t.Boolean(),
					}),
				),
				total: t.Number(),
			}),
		},
		async () => {
			const response = await ParserService.getAll();

			return response;
		},
	)
	.post(
		"/settings/origin/:id",
		{
			body: t.Object({
				id: t.String(),
				prefix: t.String(),
				host: t.String(),
				listen: t.Boolean(),
			}),
			response: t.Object({
				success: t.Boolean(),
			}),
		},
		async ({ params: { id }, body: { host, listen, prefix } }) => {
			await ParserService.add(
				id,
				{
					listen,
				},
				host,
				prefix,
			);

			return { success: true };
		},
	)
	.get(
		"settings/aliases",
		{
			detail: { description: "Get aliases" },
			response: t.Object({ items: t.Array(t.Any()), count: t.Number() }),
			query: t.Partial(
				t.Object({
					ipMap: t.String(),
				}),
			),
		},
		async ({ query }) => {
			const { ipMap } = query;

			const items = await SettingsService.getAliases(ipMap?.split(","));
			return {
				items,
				count: items.length,
			};
		},
	)
	.post(
		"settings/aliases",
		{
			body: t.Object({
				aliases: t.String({
					description: "Example: '127.0.0.1 username 127.0.0.2 username2 ...'",
				}),
			}),
			response: t.Object({ success: t.Boolean() }),
		},
		async ({ body }) => {
			const { aliases } = body;

			const recordAliases = chuck(aliases.trim().split(" "), 2).reduce(
				(acc: Record<string, any>, v) => {
					if (v.length === 2) acc[v[0]] = v[1];
					return acc;
				},
				{},
			);
			await SettingsService.setAliases(recordAliases);

			return { success: true };
		},
	)
	.delete(
		"settings/aliases",
		{
			detail: { description: "Drop aliases" },
			response: t.Object({ success: t.Boolean() }),
		},
		async () => {
			await SettingsService.dropAliases();
			return { success: true };
		},
	)
	.get(
		"settings/anomalies",
		{
			detail: { description: "Thresholds used to detect anomalies" },
			response: t.Object({
				values: AnomalySettingsSchema,
				defaults: AnomalySettingsSchema,
			}),
		},
		async () => ({
			values: await AnomalySettingsService.get(),
			defaults: ANOMALY_DEFAULTS,
		}),
	)
	.post(
		"settings/anomalies",
		{
			body: AnomalySettingsSchema,
			detail: { description: "Save anomaly thresholds" },
			response: AnomalySettingsSchema,
		},
		({ body }) => AnomalySettingsService.set(body),
	)
	.delete(
		"settings/anomalies",
		{
			detail: { description: "Restore default anomaly thresholds" },
			response: t.Object({ success: t.Boolean() }),
		},
		async () => {
			await AnomalySettingsService.reset();
			return { success: true };
		},
	)
	.get(
		"settings/redis/maxmemory",
		{
			detail: { description: "Get current Redis maxmemory" },
			response: t.Object({ item: t.Number() }),
		},
		async () => {
			const { maxmemory } = await redisClient.send("CONFIG", [
				"GET",
				"maxmemory",
			]);
			return { item: Number(maxmemory) };
		},
	)
	.post(
		"settings/redis/maxmemory",
		{
			body: t.Object({ maxMemory: t.Number() }),
			detail: { description: "Set Redis maxmemory" },
			response: t.Object({ success: t.Boolean() }),
		},
		async ({ body }) => {
			const { maxMemory } = body;

			await redisClient.send("CONFIG", [
				"SET",
				"maxmemory",
				maxMemory.toString(),
			]);
			return { success: true };
		},
	)
	.get(
		"settings/heap",
		{
			detail: { description: "Get HeapSnapshot file" },
			response: t.Any(),
		},
		() => {
			const temporaryName = `${tmpdir()}/heap_${Date.now()}.heapsnapshot`;
			const snapshotPath = writeHeapSnapshot(temporaryName);

			return Bun.file(snapshotPath);
		},
	);
