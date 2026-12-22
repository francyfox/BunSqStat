import { defineStore } from "pinia";
import type {
	getLogParams,
	TAccessLogMetricsResponse,
	TInsightsResponse,
} from "server/schema";
import { ref, type ShallowRef, shallowRef } from "vue";
import { api } from "@/api.ts";

export const useStatsStore = defineStore("stats", () => {
	const accessLog = shallowRef();
	const accessMetrics: ShallowRef<TAccessLogMetricsResponse | undefined> =
		shallowRef();
	const insights: ShallowRef<TInsightsResponse | undefined> = shallowRef();
	const total = ref();
	const count = ref();
	const loading = ref(true);
	const error = ref(undefined);
	const sortBy = ref<string>("timestamp,DESC");
	const maxMemory = ref(0);

	function setSortBy(column: string, order: string) {
		const redisOrder = order === "ascend" ? "DESC" : "ASC";
		sortBy.value = `${column},${redisOrder}`;
	}

	async function getAccessLogs(query?: getLogParams) {
		loading.value = true;

		const response = await api.stats["access-logs"].get({
			query,
		});

		if (response.error) {
			error.value = response.error.message;
			loading.value = false;

			return response;
		}

		accessLog.value = response.data.items;
		count.value = response.data.count;
		total.value = response.data.total;
		loading.value = false;

		return response;
	}

	async function getAccessMetrics(query?: {
		limit?: number;
		startTime?: number;
		endTime?: number;
	}) {
		loading.value = true;

		// Insights are secondary: if they fail the main metrics must still show
		const [response, insightsResponse] = await Promise.all([
			api.stats["access-logs"].metrics.get({ query }),
			api.stats["access-logs"].metrics.insights.get({
				query: { startTime: query?.startTime, endTime: query?.endTime },
			}),
		]);

		if (!insightsResponse.error) insights.value = insightsResponse.data;

		if (response.error) {
			error.value = response.error.message;

			return;
		}

		accessMetrics.value = response.data;
		loading.value = false;

		return response;
	}

	return {
		error,
		loading,
		count,
		accessLog,
		accessMetrics,
		insights,
		total,
		sortBy,
		maxMemory,
		setSortBy,
		getAccessLogs,
		getAccessMetrics,
	};
});
