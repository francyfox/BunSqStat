import { t } from "elysia";
import type { Static } from "typebox";

export const statusCodes = t.Object({
	items: t.Array(
		t.Object({
			status: t.String(),
			count: t.Number(),
		}),
	),
	count: t.Number(),
});

export const contentTypeStats = t.Object({
	items: t.Array(
		t.Object({
			contentType: t.String(),
			requestCount: t.Number(),
			bytes: t.Number(),
			hitRatePercent: t.Number(),
		}),
	),
	count: t.Number(),
});

export const AccessLogMetricsSchema = t.Object({
	currentStates: t.Object({
		/** requests per second over the last minute of the window */
		rps: t.Number(),
		/** requests in the whole selected window */
		requests: t.Number(),
		statusCodes,
		maxMemory: t.Number(),
		usedMemory: t.Number(),
	}),
	globalStates: t.Object({
		bytes: t.Number(),
		duration: t.Number(),
		statusCodes,
		bandwidth: t.Number(),
		hitRatePercent: t.Number(),
		successRatePercent: t.Number(),
		contentTypes: contentTypeStats,
		rpsHistory: t.Array(t.Number()),
	}),
	users: t.Array(
		t.Object({
			user: t.String(),
			currentSpeed: t.Number(),
			speed: t.Number(),
			clientIP: t.String(),
			totalBytes: t.Number(),
			totalDuration: t.Number(),
			largeRequestUrl: t.String(),
			lastActivity: t.Number(),
		}),
	),
});

export type TAccessLogMetricsResponse = Static<typeof AccessLogMetricsSchema>;

export interface IMetricBytesAndDuration {
	clientIP: string;
	totalBytes: number;
	totalDuration: number;
	largeRequestUrl?: string;
	lastActivity?: number;
}

export const MetricDomainItemSchema = t.Object({
	domain: t.Union([t.String(), t.Null()]),
	requestCount: t.Number(),
	bytes: t.Number(),
	duration: t.Number(),
	lastActivity: t.Number(),
	errorsRate: t.Number(),
});

export const MetricDomainOptionsSchema = t.Object({
	search: t.String(),
	page: t.Number({ default: 1 }),
	limit: t.Number({ default: 20, maximum: 100 }),
	sortBy: t.Union([
		t.Literal("requestCount"),
		t.Literal("bytes"),
		t.Literal("duration"),
		t.Literal("lastActivity"),
		t.Literal("errorsRate"),
	]),
	sortOrder: t.Union([t.Literal("ASC"), t.Literal("DESC")]),
	startTime: t.Number({ description: `Timestamp like ${Date.now()}` }),
	endTime: t.Number({ description: `Timestamp like ${Date.now()}` }),
});

export type TMetricDomainOptions = Static<typeof MetricDomainOptionsSchema>;
export type TMetricDomainItem = Static<typeof MetricDomainItemSchema>;
