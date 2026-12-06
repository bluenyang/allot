<script setup lang="ts">
// The shell (spec 022 R-3): the sidebar (open or folded, src/components/shell/Sidebar.vue) with the theme switch, and on
// a phone the head bar (name and theme), the bottom bar and the 더보기 sheet. Each screen owns its head (PageHead). The width and folding are this browser's
// (src/lib/sidebar.ts). A route with `meta.bare` (the kit gallery) shows without the shell.
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { RouterView, useRoute } from 'vue-router'

import BottomNav from './components/shell/BottomNav.vue'
import { pageName, type ShellUser } from './components/shell/menu'
import MoreSheet from './components/shell/MoreSheet.vue'
import PhoneHead from './components/shell/PhoneHead.vue'
import Sidebar from './components/shell/Sidebar.vue'
import Toast from './components/ui/Toast.vue'
import { t } from './i18n'
import { api } from './lib/api'
import { authClient } from './lib/auth-client'
import { goalCount } from './lib/goals'
import { inPreferencesQueue } from './lib/preferences-queue'
import { setSideWidth, sideFolded, sideWidth, toggleSide } from './lib/sidebar'
import { savePreferences, store } from './lib/store'
import { hideToast, showToast, toast } from './lib/toast'

interface Me {
  name: string
  email: string
  role: string
}
const me = ref<Me | null>(null)
onMounted(async () => {
  try {
    me.value = (await api<{ user: Me }>('GET', '/api/me')).user
  } catch {
    /* the shell works without it */
  }
})
const user = computed<ShellUser | null>(() =>
  me.value
    ? {
        name: me.value.name || me.value.email,
        role: me.value.role === 'admin' ? t('shell.roleAdmin') : t('shell.roleUser'),
        admin: me.value.role === 'admin',
      }
    : null,
)
const logout = () => authClient.signOut()

const route = useRoute()
const page = computed(() => route.meta.page ?? 'home')
/** What waits on 대기 중인 변경: AI proposals and goal cards. */
const pendingN = computed(() => store.pendingProposals + goalCount.value)

const moreOpen = ref(false)
const moreBack = () =>
  document.querySelector<HTMLElement>('[data-nav="bottom"] button[aria-haspopup]')?.focus()
const closeMore = () => {
  moreOpen.value = false
  moreBack()
}
watch(
  () => route.fullPath,
  () => {
    moreOpen.value = false
  },
)
const wide = window.matchMedia('(min-width: 761px)')
const onWide = (e: MediaQueryListEvent) => {
  if (e.matches) moreOpen.value = false
}
onMounted(() => wide.addEventListener('change', onWide))
onBeforeUnmount(() => wide.removeEventListener('change', onWide))

/** The theme mode from the shell's switch: saved to the preferences (src/Root.vue applies them). */
const theme = computed<'light' | 'dark' | 'system'>({
  get: () => store.preferences.themeMode,
  set: (m) => {
    if (m === store.preferences.themeMode) return
    // on the same line as 설정's saves, so it never carries the old language or zone over one still on its way
    inPreferencesQueue(() => savePreferences({ ...store.preferences, themeMode: m })).catch(
      (e: Error) => showToast(e.message, { error: true }),
    )
  },
})

const toastAction = () => {
  const f = toast.onAction
  hideToast()
  f?.()
}
</script>

<template>
  <RouterView v-if="route.meta.bare" />
  <div
    v-else
    class="app flex min-h-[100vh] bg-page"
  >
    <Sidebar
      v-model:theme="theme"
      :page="page"
      :pending="pendingN"
      :user="user"
      :folded="sideFolded"
      :width="sideWidth"
      @fold="toggleSide"
      @width="setSideWidth"
      @logout="logout"
    />
    <div class="flex min-w-0 flex-1 flex-col">
      <PhoneHead
        v-model:theme="theme"
        :title="pageName(page)"
      />
      <!-- spec 012 S-4: a page keeps its state when you come back to it (one cached page per menu entry, its tabs inside) -->
      <RouterView v-slot="{ Component }">
        <KeepAlive>
          <component
            :is="Component"
            :key="page"
          />
        </KeepAlive>
      </RouterView>
      <div
        class="hidden h-18 flex-none max-[760px]:flex!"
        aria-hidden="true"
      />
    </div>
    <BottomNav
      :page="page"
      :pending="pendingN"
      :more-open="moreOpen"
      @more="moreOpen = true"
    />
    <MoreSheet
      v-if="moreOpen"
      :admin="!!user?.admin"
      :pending="pendingN"
      @close="closeMore"
      @logout="logout"
    />
  </div>
  <Toast
    v-if="toast.message"
    :text="toast.message"
    :action="toast.actionLabel || undefined"
    :error="toast.error"
    @action="toastAction"
    @close="hideToast"
  />
</template>
