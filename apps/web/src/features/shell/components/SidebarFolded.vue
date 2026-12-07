<script setup lang="ts">
import type { StyleValue } from 'vue'
import { RouterLink } from 'vue-router'

import { GROUPS, ICON, SOON, pageName, pathOf } from '../../../components/shell/menu'
import WorkspaceSwitcher from '../../../components/shell/WorkspaceSwitcher.vue'
import Icon from '../../../components/ui/Icon.vue'
import Logo from '../../../components/ui/Logo.vue'
import { t } from '../../../i18n'
import { vTip } from '../../../lib/tooltip'

// The folded sidebar (64px): icons only, their names as drawn tooltips, a warning dot on 대기 중인 변경 (spec 022 R-3).
// As the open one (spec 025 R-6): the logo on a 56px row lined up with the header, settings and the workspace tile below.
defineProps<{
  page: string
  pending: number
  height: StyleValue
}>()
const emit = defineEmits<{ fold: [] }>()
const soonLabel = (id: string) => `${pageName(id)} · ${t('shell.soon')}`
const pendingLabel = (id: string, pending: number) =>
  id === 'pending' && pending ? `${pageName(id)} ${pending}` : pageName(id)
</script>

<template>
  <aside
    data-testid="side"
    class="relative flex w-16 flex-none flex-col items-center gap-3 border-r border-line bg-card px-0 pt-0 pb-4.5 max-[760px]:hidden!"
    :aria-label="t('shell.menu')"
    :style="height"
  >
    <div class="flex h-14 w-full flex-none items-center justify-center border-b border-line">
      <Logo />
    </div>
    <div class="flex w-11 flex-col items-center border-b border-b-line pb-2.5">
      <button
        v-tip="t('shell.foldOpen')"
        class="ml-0 inline-grid h-8 w-8 flex-none place-items-center rounded-[7px] border-0 bg-transparent p-0 text-ink-3 hover:bg-pale hover:text-ink max-[760px]:hidden!"
        type="button"
        :aria-label="t('shell.foldOpen')"
        aria-expanded="false"
        @click="emit('fold')"
      >
        <Icon name="m-fold" />
      </button>
    </div>
    <nav
      :aria-label="t('shell.menu')"
      class="flex min-h-0 [flex:1_1_auto] flex-col items-center gap-1 overflow-y-auto"
    >
      <template
        v-for="(g, gi) in GROUPS"
        :key="g.id"
      >
        <span
          v-if="gi"
          aria-hidden="true"
          class="h-0.25 w-7 bg-line"
        />
        <template
          v-for="id in g.items"
          :key="id"
        >
          <span
            v-if="SOON.includes(id)"
            v-tip="soonLabel(id)"
            class="relative flex h-10 min-h-10 w-11 cursor-default items-center justify-center gap-0 rounded-ctl p-0 text-14 font-medium text-ink-3 no-underline hover:bg-transparent"
            aria-disabled="true"
            tabindex="0"
            :aria-label="soonLabel(id)"
            ><Icon :name="ICON[id]!"
          /></span>
          <RouterLink
            class="relative flex h-10 min-h-10 w-11 items-center justify-center gap-0 rounded-ctl p-0 text-14 font-medium text-ink no-underline hover:bg-hover"
            v-else
            v-tip="pendingLabel(id, pending)"
            :class="[{ 'on bg-nav-on font-bold! text-brand!': page === id }]"
            :to="pathOf(id)"
            :aria-current="page === id ? 'page' : undefined"
            :aria-label="pendingLabel(id, pending)"
            ><Icon :name="ICON[id]!" /><span
              v-if="id === 'pending' && pending"
              class="absolute top-1.5 right-1.5 h-2 w-2 rounded-full border-2 border-card bg-warn"
              aria-hidden="true"
          /></RouterLink>
        </template>
      </template>
    </nav>
    <div class="mt-auto flex w-11 flex-col items-center gap-1 border-t border-t-line pt-2.5">
      <RouterLink
        v-tip="pageName('settings')"
        class="relative flex h-10 min-h-10 w-11 items-center justify-center gap-0 rounded-ctl p-0 text-14 font-medium text-ink no-underline hover:bg-hover"
        :class="[{ 'on bg-nav-on font-bold! text-brand!': page === 'settings' }]"
        :to="pathOf('settings')"
        :aria-current="page === 'settings' ? 'page' : undefined"
        :aria-label="pageName('settings')"
        ><Icon :name="ICON.settings!"
      /></RouterLink>
      <WorkspaceSwitcher
        class="mt-1.5"
        folded
      />
    </div>
  </aside>
</template>
