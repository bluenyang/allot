<script setup lang="ts">
import HelpButton from '../../../components/ui/HelpButton.vue'
import IconTile from '../../../components/ui/IconTile.vue'
import Pill from '../../../components/ui/Pill.vue'
import RowActions from '../../../components/ui/RowActions.vue'
import { t } from '../../../i18n'
import type { KeyItem } from '../../../lib/keys'
import { dateOf, scopeText, used, writes } from '../keyText'
// API 키: n / max, active, the proposals keys made; each key with its scope, start, made, expiry, last use and 관리
defineProps<{
  keys: KeyItem[]
  max: number
  loaded: boolean
  proposalTotal: number | null
  madeCapped: boolean
}>()
const emit = defineEmits<{ manage: [key: KeyItem] }>()
</script>

<template>
  <section
    data-scard
    class="scard group/scard flex min-w-0 flex-col gap-2 overflow-visible rounded-card border border-line bg-card px-4 py-3.5 max-[760px]:p-3"
    data-testid="api-keys"
  >
    <div
      data-testid="sch"
      data-sch
      class="sch group/sch flex flex-wrap items-baseline justify-between gap-2"
    >
      <span class="flex flex-wrap items-center gap-2"
        ><h2 class="m-0 text-15 font-bold">
          {{ t('settingsAi.apiKey') }}<HelpButton :text="t('settings.d22.keySub')" />
        </h2>
        <span class="text-12 text-ink-3 tabular-nums">{{ keys.length }} / {{ max }}</span></span
      >
    </div>
    <span
      class="text-12 text-ink-3"
      data-testid="keys-sum"
      >{{ t('settingsAi.activeN', { n: keys.length })
      }}<template v-if="proposalTotal !== null">
        · {{ t('settingsAi.writeProposals') }}
        <b class="tabular-nums">{{ proposalTotal }}{{ madeCapped ? '+' : '' }}</b></template
      ></span
    >
    <ul
      v-if="keys.length"
      class="m-0 flex list-none flex-col p-0"
    >
      <li
        class="flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-t-line px-0 py-3"
        v-for="k in keys"
        :key="k.id"
        :data-key="k.name"
      >
        <IconTile
          icon="key"
          tone="none"
        />
        <span class="flex min-w-0 [flex:1_1_180px] flex-col gap-0.5"
          ><b
            class="flex flex-wrap items-center gap-1.5 text-14 font-semibold wrap-anywhere break-keep"
            >{{ k.name }} <Pill :tone="writes(k) ? 'in' : 'none'">{{ scopeText(k) }}</Pill></b
          >
          <small class="font-['IBM_Plex_Mono',_monospace] text-12 wrap-anywhere text-ink-3"
            >{{ k.start }}…</small
          >
          <small class="text-12 wrap-anywhere text-ink-3"
            >{{ t('settings.d22.keyMade', { date: dateOf(k.createdAt) }) }} ·
            {{ t('settings.d22.keyUsed', { at: used(k.lastUsedAt) }) }} ·
            {{
              t('settingsAi.expiresShort', {
                date: k.expiresAt ? dateOf(k.expiresAt) : t('common.none'),
              })
            }}</small
          ></span
        >
        <RowActions
          :items="[
            {
              icon: 'sliders',
              label: t('settingsAi.manageLabel', { name: k.name }),
              tip: t('settingsAi.manage'),
              onClick: () => emit('manage', k),
            },
          ]"
        />
      </li>
    </ul>
    <span
      v-if="loaded && !keys.length"
      class="text-12 text-ink-3"
      >{{ t('settingsAi.none') }}</span
    >
  </section>
</template>
