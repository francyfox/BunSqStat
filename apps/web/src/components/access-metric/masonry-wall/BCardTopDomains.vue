<script setup lang="ts">
import { NProgress, NTabPane, NTabs } from "naive-ui";
import type { TInsightsResponse } from "server/schema";
import BCardMetric from "@/components/BCardMetric.vue";
import { formatBytes } from "@/utils/string.ts";

const { topDomains } = defineProps<{
	topDomains?: TInsightsResponse["topDomains"];
}>();

const share = (value: number, total?: number) =>
	total ? Math.round((value / total) * 1000) / 10 : 0;
</script>

<template>
  <BCardMetric>
    <NTabs type="segment" size="small" animated>
      <NTabPane name="bytes" :tab="$t('topDomainsByTraffic')">
        <ol class="list-none p-0 m-0 text-start text-base font-400">
          <li v-for="d in topDomains?.byBytes" :key="d.domain" class="mb-2">
            <div class="flex justify-between gap-3">
              <span class="truncate" :title="d.domain">{{ d.domain }}</span>
              <span class="shrink-0">{{ formatBytes(d.bytes) }}</span>
            </div>
            <NProgress
                type="line"
                :height="6"
                :show-indicator="false"
                :percentage="share(d.bytes, topDomains?.totalBytes)"
            />
          </li>
        </ol>
      </NTabPane>

      <NTabPane name="requests" :tab="$t('topDomainsByRequests')">
        <ol class="list-none p-0 m-0 text-start text-base font-400">
          <li v-for="d in topDomains?.byRequests" :key="d.domain" class="mb-2">
            <div class="flex justify-between gap-3">
              <span class="truncate" :title="d.domain">{{ d.domain }}</span>
              <span class="shrink-0">{{ d.requests }}</span>
            </div>
            <NProgress
                type="line"
                :height="6"
                :show-indicator="false"
                :percentage="share(d.requests, topDomains?.totalRequests)"
            />
          </li>
        </ol>
      </NTabPane>
    </NTabs>

    <p v-if="!topDomains?.byBytes.length" class="text-sm font-300">
      {{ $t('topDomainsEmpty') }}
    </p>

    <template #name>
      {{ $t('topDomainsTitle') }}
    </template>
  </BCardMetric>
</template>
