<script setup lang="ts">
import { Copy } from "@vicons/ionicons5";
import { Icon } from "@vicons/utils";
import { useClipboard } from "@vueuse/core";
import { NTooltip } from "naive-ui";

const { text } = defineProps<{
	text: string;
}>();

const { copy, copied, isSupported } = useClipboard({
	source: text,
	legacy: true,
});
</script>

<template>
  <n-tooltip placement="bottom" trigger="hover">
    <template #trigger>
      <button
          type="button"
          class="copy flex items-center gap-2 text-start"
          @click="copy(text)"
      >
        <Icon aria-hidden="true">
          <Copy />
        </Icon>

        <span>{{ text }}</span>
      </button>
    </template>
    <template v-if="!isSupported">
      <span>{{ text }}</span>
    </template>
    <template v-else>
      <span v-if="!copied">{{ $t('copy') }}: {{ text }}</span>
      <span v-else>{{ $t('copied') }}</span>
    </template>
  </n-tooltip>
</template>

<style scoped>

</style>