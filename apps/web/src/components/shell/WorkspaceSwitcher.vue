<script setup lang="ts">
// 워크스페이스 전환기 (spec 025 R-5, R-6): only its place for now (the feature is 0.1.11). Shaped as the team switchers
// of shadcn and Nuxt UI: a square icon tile, the name over a small "personal" line, the up-down arrows. It cannot be
// pressed (aria-disabled, faint) and carries the 준비 중 badge; its name says so too. `folded`: the tile alone, the name
// as a drawn tooltip.
import { computed } from 'vue'

import { t } from '../../i18n'
import { vTip } from '../../lib/tooltip'
import Icon from '../ui/Icon.vue'

defineProps<{ folded?: boolean }>()
const label = computed(() => `${t('shell.workspaceName')} · ${t('shell.soon')}`)
const tipText = computed(() => `${t('shell.workspace')} · ${t('shell.soon')}`)
</script>

<template>
  <button
    v-if="folded"
    v-tip="tipText"
    data-testid="workspace"
    class="grid h-10 w-11 flex-none cursor-default place-items-center rounded-ctl border-0 bg-transparent p-0 opacity-55"
    type="button"
    aria-disabled="true"
    :aria-label="label"
  >
    <span class="grid h-8 w-8 place-items-center rounded-[8px] bg-brand-soft text-brand"
      ><Icon
        name="layers"
        :size="17"
    /></span>
  </button>
  <button
    v-else
    data-testid="workspace"
    class="flex w-full min-w-0 cursor-default items-center gap-2.5 rounded-ctl border border-line bg-transparent px-2 py-1.5 text-left opacity-55"
    type="button"
    aria-disabled="true"
    :aria-label="label"
  >
    <span class="grid h-8 w-8 flex-none place-items-center rounded-[8px] bg-brand-soft text-brand"
      ><Icon
        name="layers"
        :size="17"
    /></span>
    <span class="flex min-w-0 flex-1 flex-col leading-[1.3]"
      ><b class="truncate text-13 text-ink">{{ t('shell.workspaceName') }}</b
      ><small class="truncate text-12 text-ink-3">{{ t('shell.workspaceKind') }}</small></span
    ><span
      class="flex-none rounded-full bg-soft px-1.75 py-0.25 text-11 font-semibold whitespace-nowrap text-ink-3"
      aria-hidden="true"
      >{{ t('shell.soon') }}</span
    ><Icon
      class="flex-none text-ink-3"
      name="chev-ud"
      :size="16"
    />
  </button>
</template>
