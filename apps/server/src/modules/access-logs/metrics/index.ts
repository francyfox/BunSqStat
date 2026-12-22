import { Elysia, t } from "elysia";
import { AccessLogsInsightsService } from "@/modules/access-logs/metrics/insights";
import { InsightsSchema } from "@/modules/access-logs/metrics/insights-types";
import { AccessLogsMetricsService } from "@/modules/access-logs/metrics/service";
import {
	AccessLogMetricsSchema,
	MetricDomainItemSchema,
	MetricDomainOptionsSchema,
} from "@/modules/access-logs/metrics/types";

export const AccessLogsMetrics = new Elysia()
	.get(
		"/stats/access-logs/metrics",
		{
			query: t.Partial(
				t.Object({
					limit: t.Number({ default: 50 }),
					startTime: t.Number({ description: `Timestamp like ${Date.now()}` }),
					endTime: t.Number({ description: `Timestamp like ${Date.now()}` }),
				}),
			),
			response: {
				"200": AccessLogMetricsSchema,
			},
		},
		async ({ query }) => {
			const { limit } = query;

			const now = Date.now();
			const startTime = query.startTime || now - 60 * 60 * 1000;
			const endTime = query.endTime || now;

			const { items } = await AccessLogsMetricsService.getTotalSum(
				limit,
				false,
				60000,
				startTime,
				endTime,
			);
			const userInfo = await AccessLogsMetricsService.getUsersInfo(items);
			const total = await AccessLogsMetricsService.getTotal(items, {
				startTime,
				endTime,
			});

			return {
				...total,
				users: userInfo,
			};
		},
	)
	.get(
		"/stats/access-logs/metrics/insights",
		{
			query: t.Partial(
				t.Object({
					startTime: t.Number({ description: `Timestamp like ${Date.now()}` }),
					endTime: t.Number({ description: `Timestamp like ${Date.now()}` }),
				}),
			),
			response: {
				"200": InsightsSchema,
			},
		},
		({ query }) =>
			AccessLogsInsightsService.getInsights(query.startTime, query.endTime),
	)
	.get(
		"/stats/access-logs/metrics/domains",
		{
			query: t.Partial(MetricDomainOptionsSchema),
			response: {
				"200": t.Object({
					count: t.Number(),
					items: t.Array(MetricDomainItemSchema),
				}),
			},
		},
		async ({ query }) => {
			const response = await AccessLogsMetricsService.getDomainsInfo(
				query as any,
			); // TODO: types
			return response;
		},
	);
