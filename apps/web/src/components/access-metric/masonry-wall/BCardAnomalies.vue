<script setup lang="ts">
import { NTag } from "naive-ui";
import type { TAnomaly } from "server/schema";
import { useI18n } from "vue-i18n";
import BCardMetric from "@/components/BCardMetric.vue";
import { formatBytes } from "@/utils/string.ts";

const { anomalies = [] } = defineProps<{
	anomalies?: TAnomaly[];
}>();

const { t } = useI18n();

const titles: Record<TAnomaly["type"], string> = {
	traffic_spike: "anomalyTrafficSpike",
	error_spike: "anomalyErrorSpike",
	client_spike: "anomalyClientSpike",
	client_errors: "anomalyClientErrors",
};

const metricNames: Record<TAnomaly["metric"], string> = {
	requests: "anomalyMetricRequests",
	bytes: "anomalyMetricBytes",
	errors: "anomalyMetricErrors",
};

const amount = (a: TAnomaly, value: number) =>
	a.metric === "bytes" ? formatBytes(value) : String(Math.round(value));
</script>

<template>
  <BCardMetric>
    <ul v-if="anomalies.length" class="list-none p-0 m-0 text-start text-base font-400">
      <li
          v-for="a in anomalies"
          :key="`${a.type}-${a.subject}-${a.metric}`"
          class="flex gap-2 items-start mb-3"
      >
        <NTag :type="a.severity === 'high' ? 'error' : 'warning'" size="small" class="shrink-0">
          {{ t(titles[a.type]) }}
        </NTag>
        <span class="break-all">
          <strong>{{ a.subject }}</strong>
          · {{ amount(a, a.value) }} {{ t(metricNames[a.metric]) }}
          <span class="font-300">
            ({{ t('anomalyNormal') }} {{ amount(a, a.baseline) }})
          </span>
        </span>
      </li>
    </ul>
    <p v-else class="text-base font-300 m-0">
      {{ $t('anomaliesEmpty') }}
    </p>

    <template #name>
      {{ $t('anomaliesTitle') }}
    </template>
  </BCardMetric>
</template>
