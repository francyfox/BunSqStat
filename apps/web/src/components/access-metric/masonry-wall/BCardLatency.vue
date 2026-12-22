<script setup lang="ts">
import type { TInsightsResponse } from "server/schema";
import BCardMetric from "@/components/BCardMetric.vue";
import { formatLatency } from "@/utils/string.ts";

const { latency } = defineProps<{
	latency?: TInsightsResponse["latency"];
}>();

const percentiles = ["p50", "p95", "p99"] as const;
</script>

<template>
  <BCardMetric>
    <dl class="grid grid-cols-3 gap-2 text-center">
      <div v-for="p in percentiles" :key="p">
        <dt class="text-sm font-300 uppercase">{{ p }}</dt>
        <dd class="m-0 font-900 text-3xl">{{ formatLatency(latency?.[p]) }}</dd>
      </div>
    </dl>

    <p class="text-sm font-300 mt-4 mb-0">
      {{ $t('latencyAvg') }} {{ formatLatency(latency?.avg) }}
      · {{ $t('latencyMax') }} {{ formatLatency(latency?.max) }}
      · {{ latency?.count ?? 0 }} {{ $t('latencyRequests') }}
    </p>

    <template #name>
      {{ $t('latencyTitle') }}
    </template>
  </BCardMetric>
</template>
