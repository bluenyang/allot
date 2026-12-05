<script setup lang="ts">
// 섹션 메뉴 (spec 022 D-3, the design's 설정 메뉴): the sections of a screen as a vertical list in a card beside the
// content (desktop) and as a row of round buttons that scrolls sideways (phone). Each section is an address (a router
// link, aria-current="page" on the one shown). A section with no feature behind it yet is shown greyed with the 준비 중
// badge and cannot be pressed (aria-disabled).
import { RouterLink, type RouteLocationRaw } from 'vue-router'

import { t } from '../../i18n'
import Icon from './Icon.vue'
import type { IconName } from './icons'

export interface SectionItem {
  id: string
  label: string
  icon: IconName
  to?: RouteLocationRaw
  soon?: boolean
}
defineProps<{ items: readonly SectionItem[]; current: string; label: string }>()
</script>

<template>
  <nav
    class="snav"
    :aria-label="label"
  >
    <template
      v-for="x in items"
      :key="x.id"
    >
      <span
        v-if="x.soon || !x.to"
        class="sni soon"
        aria-disabled="true"
        :aria-label="`${x.label} · ${t('shell.soon')}`"
        :data-section="x.id"
      >
        <Icon
          :name="x.icon"
          :size="17"
        /><span class="snl">{{ x.label }}</span
        ><span
          class="soonb"
          aria-hidden="true"
          >{{ t('shell.soon') }}</span
        >
      </span>
      <RouterLink
        v-else
        :to="x.to"
        :class="['sni', { on: x.id === current }]"
        :aria-current="x.id === current ? 'page' : undefined"
        :data-section="x.id"
      >
        <Icon
          :name="x.icon"
          :size="17"
        /><span class="snl">{{ x.label }}</span>
      </RouterLink>
    </template>
  </nav>
</template>
