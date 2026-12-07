<script setup lang="ts">
// 고정 헤더 (spec 025 R-1–R-3, D-2): over the content column only, kept at the top while the page scrolls. Left: the
// search box (Ctrl/⌘+K, as the sidebar's was). Right: the notice bell, the account menu and the sign-out button, always
// shown. No screen name or path here (spec 022 D-4). Hidden on a phone, where the phone head does this.
import { t } from '../../i18n'
import { vTip } from '../../lib/tooltip'
import Icon from '../ui/Icon.vue'
import IconButton from '../ui/IconButton.vue'
import Kbd from '../ui/Kbd.vue'
import AccountMenu from './AccountMenu.vue'
import type { ShellUser } from './menu'
import NoticeBell from './NoticeBell.vue'

defineProps<{
  user: ShellUser | null
  /** the account menu drawn open (the kit gallery) */
  menuShown?: boolean
  /** inside a kit frame: not sticky */
  frame?: boolean
}>()
const emit = defineEmits<{ search: []; notices: []; logout: [] }>()
</script>

<template>
  <header
    data-testid="top-bar"
    class="top-0 z-30 flex h-14 flex-none border-b border-line bg-card max-[760px]:hidden!"
    :class="frame ? 'relative' : 'sticky'"
    :aria-label="t('shell.header')"
  >
    <div class="mx-auto flex w-full max-w-420 min-w-0 items-center gap-3 px-6">
      <button
        v-tip="t('shell.searchOpen')"
        class="flex h-9.5 min-w-0 flex-[0_1_320px] cursor-pointer items-center gap-2 rounded-ctl border border-line bg-field px-3 py-0 text-left text-14 text-ink-3 hover:bg-hover hover:text-ink-2"
        type="button"
        aria-haspopup="dialog"
        :aria-label="t('shell.searchOpen')"
        @click="emit('search')"
      >
        <Icon
          name="search"
          :size="16"
        /><span class="min-w-0 flex-1 truncate">{{ t('shell.searchPlaceholder') }}</span
        ><span
          class="flex flex-none gap-0.75 max-[1100px]:hidden"
          aria-hidden="true"
          ><Kbd>Ctrl</Kbd><Kbd>K</Kbd></span
        >
      </button>
      <div class="ml-auto flex flex-none items-center gap-1">
        <NoticeBell @click="emit('notices')" />
        <AccountMenu
          :user="user"
          :shown="menuShown"
        />
        <IconButton
          icon="logout"
          kind="danger"
          :label="t('shell.logout')"
          @click="emit('logout')"
        />
      </div>
    </div>
  </header>
</template>
