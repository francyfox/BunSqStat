<script setup lang="ts">
import { NButton, NFormItem, NInputNumber, useMessage } from "naive-ui";
import type { TAnomalySettings } from "server/schema";
import { onMounted, ref } from "vue";
import { useI18n } from "vue-i18n";
import { useSettingsStore } from "@/stores/settings.ts";

const { t } = useI18n();
const store = useSettingsStore();
const message = useMessage();

/** Edited copy: nothing is applied until "Save" */
const form = ref<TAnomalySettings>();
const saving = ref(false);

type Field = {
	key: keyof TAnomalySettings;
	label: string;
	min: number;
	max?: number;
	step?: number;
	suffix?: string;
};

const groups: { title: string; hint?: string; fields: Field[] }[] = [
	{
		title: "anomalySensitivity",
		hint: "anomalySensitivityHint",
		fields: [
			{ key: "minScore", label: "anomalyMinScore", min: 1, step: 0.5 },
			{ key: "highScore", label: "anomalyHighScore", min: 1, step: 0.5 },
			{ key: "minBuckets", label: "anomalyMinBuckets", min: 1, max: 11 },
		],
	},
	{
		title: "anomalyAllTraffic",
		hint: "anomalyPerIntervalHint",
		fields: [
			{ key: "trafficRequests", label: "anomalyRequests", min: 0 },
			{
				key: "trafficMegabytes",
				label: "anomalyTraffic",
				min: 0,
				suffix: "MiB",
			},
			{ key: "errors", label: "anomalyErrors", min: 0 },
		],
	},
	{
		title: "anomalyOneClient",
		hint: "anomalyPerIntervalHint",
		fields: [
			{ key: "clientRequests", label: "anomalyRequests", min: 0 },
			{
				key: "clientMegabytes",
				label: "anomalyTraffic",
				min: 0,
				suffix: "MiB",
			},
			{ key: "clientErrors", label: "anomalyErrors", min: 0 },
		],
	},
];

async function load() {
	await store.getAnomalySettings();
	form.value = store.anomalies ? { ...store.anomalies } : undefined;
}

async function save() {
	if (!form.value) return;

	saving.value = true;
	try {
		const response = await store.setAnomalySettings(form.value);
		if (response.error) {
			message.error(store.error);
		} else {
			form.value = { ...response.data };
			message.success(t("anomalySettingsSaved"));
		}
	} catch (e) {
		message.error((e as Error).message);
	} finally {
		saving.value = false;
	}
}

async function reset() {
	saving.value = true;
	try {
		await store.resetAnomalySettings();
		await load();
		message.success(t("anomalySettingsReset"));
	} catch (e) {
		message.error((e as Error).message);
	} finally {
		saving.value = false;
	}
}

onMounted(async () => {
	try {
		await load();
	} catch (e) {
		message.error((e as Error).message);
	}
});
</script>

<template>
  <div class="flex flex-col gap-2">
    <div class="text-lg font-500">{{ $t('anomalySettingsTitle') }}</div>
    <p class="m-0 text-sm font-300">{{ $t('anomalySettingsIntro') }}</p>

    <form
        v-if="form"
        class="flex flex-col gap-4"
        @submit.prevent="save"
    >
      <fieldset
          v-for="group in groups"
          :key="group.title"
          class="border border-solid border-gray-600 rounded-md p-3"
      >
        <legend class="px-1 font-500">{{ $t(group.title) }}</legend>
        <p v-if="group.hint" class="mt-0 text-sm font-300">{{ $t(group.hint) }}</p>

        <div class="grid grid-cols-1 md:grid-cols-3 gap-x-4">
          <NFormItem
              v-for="field in group.fields"
              :key="field.key"
              :label="$t(field.label)"
          >
            <NInputNumber
                v-model:value="form[field.key]"
                class="w-full"
                :min="field.min"
                :max="field.max"
                :step="field.step ?? 1"
            >
              <template v-if="field.suffix" #suffix>{{ field.suffix }}</template>
            </NInputNumber>
          </NFormItem>
        </div>
      </fieldset>

      <div class="flex gap-2">
        <NButton
            type="primary"
            attr-type="submit"
            :loading="saving"
            :disabled="saving"
            class="min-w-[120px]"
        >
          {{ $t('anomalySave') }}
        </NButton>
        <NButton :disabled="saving" @click="reset">
          {{ $t('anomalyResetDefaults') }}
        </NButton>
      </div>
    </form>
  </div>
</template>
