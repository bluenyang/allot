<script setup lang="ts">
// 계정 메뉴 (spec 025 R-3): the initial in a circle and the name; it opens a menu headed by the name, the email (when it
// is not the name) and the role, with 로그인·보안 (설정's tab) and, for an admin, 관리. Signing out is the header's own
// button, never in this menu. `shown`: drawn open (the kit gallery).
import { computed } from 'vue'

import { t } from '../../i18n'
import Icon from '../ui/Icon.vue'
import Menu, { type MenuItem } from '../ui/Menu.vue'
import { pageName, pathOf, type ShellUser } from './menu'

const props = defineProps<{ user: ShellUser | null; shown?: boolean }>()
const initial = computed(() => (props.user?.name || '?').slice(0, 1))
const label = computed(() =>
  props.user?.name ? `${props.user.name} · ${t('shell.accountMenu')}` : t('shell.accountMenu'),
)
const items = computed<MenuItem[]>(() => [
  { label: t('settings.tabs.security'), to: '/settings/security', icon: 'shield' },
  ...(props.user?.admin
    ? [{ label: pageName('admin'), to: pathOf('admin'), icon: 'm-admin' as const }]
    : []),
])
</script>

<template>
  <Menu
    data-testid="account-menu"
    end
    :label="label"
    :items="items"
    :shown="shown"
    btn="flex h-9 max-w-56 min-w-0 cursor-pointer items-center gap-2 rounded-ctl border-0 bg-transparent py-0 pr-2 pl-1 text-14 font-medium text-ink hover:bg-hover aria-expanded:bg-hover"
  >
    <span
      aria-hidden="true"
      class="grid h-7 w-7 flex-none place-items-center rounded-full bg-soft text-12 font-semibold text-label"
      >{{ initial }}</span
    ><span class="min-w-0 truncate">{{ user?.name }}</span
    ><Icon
      class="flex-none text-ink-3"
      name="chev-d"
      :size="16"
    />
    <template #head>
      <b class="block truncate text-14 text-ink">{{ user?.name }}</b>
      <small
        v-if="user?.email && user.email !== user.name"
        class="block truncate text-12 text-ink-3"
        >{{ user.email }}</small
      >
      <small class="block text-12 text-ink-3">{{ user?.role }}</small>
    </template>
  </Menu>
</template>
