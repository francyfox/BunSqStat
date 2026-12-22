<script setup lang="ts">
import { NTag } from "naive-ui";
import type { TInsightsResponse } from "server/schema";
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import BCardMetric from "@/components/BCardMetric.vue";
import { formatBytes, formatLatency } from "@/utils/string.ts";

const { system } = defineProps<{
	system?: TInsightsResponse["system"];
}>();

const { t } = useI18n();

/** Nothing written for this long usually means Squid or the pipe is down */
const STALE_MS = 5 * 60 * 1000;

const lastWrite = computed(() => {
	const ms = system?.idleMs ?? 0;
	if (!ms) return t("never");
	if (ms < 60_000) return t("agoSeconds", { n: Math.round(ms / 1000) });
	if (ms < 3_600_000) return t("agoMinutes", { n: Math.round(ms / 60_000) });
	return t("agoHours", { n: Math.round(ms / 3_600_000) });
});

const stale = computed(() => (system?.idleMs ?? 0) > STALE_MS);
</script>

<template>
  <BCardMetric>
    <dl class="grid grid-cols-[1fr_auto] gap-x-4 gap-y-2 text-start text-base font-400 m-0">
      <dt>{{ $t('systemSource') }}</dt>
      <dd class="m-0 text-end uppercase">{{ system?.source ?? '-' }}</dd>

      <dt>{{ $t('systemLastWrite') }}</dt>
      <dd class="m-0 text-end">
        {{ lastWrite }}
        <NTag v-if="stale" type="warning" size="small">{{ $t('systemNoLogs') }}</NTag>
      </dd>

      <dt>{{ $t('systemDelay') }}</dt>
      <dd class="m-0 text-end">{{ formatLatency(system?.delayMs) }}</dd>

      <dt>{{ $t('systemStored') }}</dt>
      <dd class="m-0 text-end">{{ system?.stored ?? 0 }}</dd>

      <dt>{{ $t('systemSkipped') }}</dt>
      <dd class="m-0 text-end">
        <NTag v-if="system?.skipped" type="warning" size="small">{{ system.skipped }}</NTag>
        <template v-else>0</template>
      </dd>

      <dt>{{ $t('systemIndexed') }}</dt>
      <dd class="m-0 text-end">{{ system?.indexedLogs ?? 0 }}</dd>

      <template v-if="system?.file">
        <dt>{{ $t('systemBacklog') }}</dt>
        <dd class="m-0 text-end">
          <NTag v-if="!system.file.exists" type="error" size="small">{{ $t('systemFileMissing') }}</NTag>
          <template v-else>{{ formatBytes(system.file.behindBytes) }}</template>
        </dd>
      </template>
    </dl>

    <template #name>
      {{ $t('systemTitle') }}
    </template>
  </BCardMetric>
</template>
