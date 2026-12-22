<script setup lang="ts">
import { MasonryWall } from "@yeger/vue-masonry-wall";
import { storeToRefs } from "pinia";
import { computed, h } from "vue";
import BCardAnomalies from "@/components/access-metric/masonry-wall/BCardAnomalies.vue";
import BCardBytes from "@/components/access-metric/masonry-wall/BCardBytes.vue";
import BCardContentStats from "@/components/access-metric/masonry-wall/BCardContentStats.vue";
import BCardDuration from "@/components/access-metric/masonry-wall/BCardDuration.vue";
import BCardLatency from "@/components/access-metric/masonry-wall/BCardLatency.vue";
import BCardOptimization from "@/components/access-metric/masonry-wall/BCardOptimization.vue";
import BCardRedis from "@/components/access-metric/masonry-wall/BCardRedis.vue";
import BCardRPS from "@/components/access-metric/masonry-wall/BCardRPS.vue";
import BCardStatus from "@/components/access-metric/masonry-wall/BCardStatus.vue";
import BCardSystem from "@/components/access-metric/masonry-wall/BCardSystem.vue";
import BCardTopDomains from "@/components/access-metric/masonry-wall/BCardTopDomains.vue";
import { useStatsStore } from "@/stores/stats.ts";

const statsStore = useStatsStore();
const { accessMetrics, insights } = storeToRefs(statsStore);

const form = defineModel<{
	limit: number;
	time?: [number, number];
}>({
	default: {
		limit: 50,
		time: undefined,
	},
});

const items = computed(() => [
	{
		component: h(BCardRPS, {
			rps: accessMetrics.value?.currentStates?.rps,
			requests: accessMetrics.value?.currentStates?.requests,
			time: form.value.time,
			rpsHistory: accessMetrics.value?.globalStates?.rpsHistory || [],
		}),
	},
	{
		component: h(BCardContentStats, {
			items: accessMetrics.value?.globalStates?.contentTypes?.items,
		}),
	},
	{
		component: h(BCardBytes, {
			bytes: accessMetrics.value?.globalStates?.bytes,
		}),
	},
	{
		component: h(BCardStatus, {
			items: accessMetrics.value?.globalStates?.statusCodes?.items,
		}),
	},
	{
		component: h(BCardDuration, {
			duration: accessMetrics.value?.globalStates?.duration,
		}),
	},
	{
		component: h(BCardOptimization, {
			bandwidth: accessMetrics.value?.globalStates?.bandwidth,
			hitRatePercent: accessMetrics.value?.globalStates?.hitRatePercent,
			successRatePercent: accessMetrics.value?.globalStates?.successRatePercent,
		}),
	},
	{
		component: h(BCardLatency, { latency: insights.value?.latency }),
	},
	{
		component: h(BCardTopDomains, { topDomains: insights.value?.topDomains }),
	},
	{
		component: h(BCardAnomalies, { anomalies: insights.value?.anomalies }),
	},
	{
		component: h(BCardSystem, { system: insights.value?.system }),
	},
	{
		component: h(BCardRedis, {
			maxMemory: accessMetrics.value?.currentStates?.maxMemory,
			usedMemory: accessMetrics.value?.currentStates?.usedMemory,
		}),
	},
]);
</script>

<template>
  <MasonryWall
      v-bind="{ items }"
      :max-columns="4"
      :gap="16"
  >
    <template #default="{ item }">
      <component :is="item.component" />
    </template>
  </MasonryWall>
</template>

<style scoped>

</style>