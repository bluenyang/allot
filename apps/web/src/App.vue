<script setup lang="ts">
// The shell (spec 022 R-3): the sidebar (open or folded, src/components/shell/Sidebar.vue) with the theme switch, the fixed
// header over the content column with search, notices, the account and sign-out (spec 025, TopBar.vue), and on a phone
// the head bar (name and theme), the bottom bar and the 더보기 sheet. Each screen owns its head (PageHead). The width and folding are this browser's
// (src/lib/sidebar.ts). A route with `meta.bare` (the kit gallery) shows without the shell.
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { RouterView, useRoute } from 'vue-router'

import BottomNav from './components/shell/BottomNav.vue'
import { API_DOCS, pageName, type ShellUser } from './components/shell/menu'
import MoreSheet from './components/shell/MoreSheet.vue'
import NoticeDialog from './components/shell/NoticeDialog.vue'
import PhoneHead from './components/shell/PhoneHead.vue'
import SearchDialog from './components/shell/SearchDialog.vue'
import Sidebar from './components/shell/Sidebar.vue'
import TopBar from './components/shell/TopBar.vue'
import Button from './components/ui/Button.vue'
import Note from './components/ui/Note.vue'
import Toast from './components/ui/Toast.vue'
import { t } from './i18n'
import { api } from './lib/api'
import { authClient } from './lib/auth-client'
import { goalCount } from './lib/goals'
import { monthKey, thisMonthKey } from './lib/month'
import { inPreferencesQueue } from './lib/preferences-queue'
import { setSideWidth, sideFolded, sideWidth, toggleSide } from './lib/sidebar'
import { savePreferences, status, store } from './lib/store'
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
        email: me.value.email,
        role: me.value.role === 'admin' ? t('shell.roleAdmin') : t('shell.roleUser'),
        admin: me.value.role === 'admin',
      }
    : null,
)
const logout = () => authClient.signOut()

const route = useRoute()
const page = computed(() => route.meta.page ?? 'home')
// A kept page worked out "this month" when it was made. When the user changes what a month is (spec 018 S-3) the pages are
// made again on their next visit, so none shows the month of the old basis (the settings page, where the change is made,
// stays as it is). The same when this month itself becomes another one under the same basis: the holiday dates arrived
// after the first screen, or a holiday set was edited (review 2 F-1). With the calendar basis the key is the page.
const pageKey = computed(() =>
  page.value === 'settings' || monthKey.value === 'calendar'
    ? page.value
    : `${page.value}|${monthKey.value}|${thisMonthKey.value}`,
)
/** What waits on 대기 중인 변경: AI proposals and goal cards. */
const pendingN = computed(() => store.pendingProposals + goalCount.value)

// 검색 (spec 013 S-19): the header's box, the phone head's button, and Ctrl/⌘+K from anywhere.
const searchOpen = ref(false)
// 알림 (spec 013 S-20): the bell of the header and of the phone head opens the list of what needs the user.
const noticesOpen = ref(false)
const onSearchKey = (e: KeyboardEvent) => {
  if ((e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'k') {
    e.preventDefault()
    // not over an open editor or confirmation: leaving its page from the search would drop what is typed there
    if (!searchOpen.value && document.querySelector('[role="dialog"],[role="alertdialog"]')) return
    searchOpen.value = true
  }
}
onMounted(() => window.addEventListener('keydown', onSearchKey))
onBeforeUnmount(() => window.removeEventListener('keydown', onSearchKey))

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
    searchOpen.value = false
    noticesOpen.value = false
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

// ── the footer (spec 013 S-21)
const version = __APP_VERSION__
const REPO = 'https://github.com/bluenyang/allot'
const LINK = 'font-medium text-ink-2 no-underline hover:text-brand hover:underline'
const FOOT_LINKS = computed(() => [
  { label: 'GitHub', href: REPO },
  { label: t('shell.changelog'), href: `${REPO}/releases` },
  { label: t('shell.issues'), href: `${REPO}/issues` },
  { label: t('shell.apiDocs'), href: API_DOCS },
])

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
      :folded="sideFolded"
      :width="sideWidth"
      @fold="toggleSide"
      @width="setSideWidth"
    />
    <div class="flex min-w-0 flex-1 flex-col">
      <TopBar
        :user="user"
        @search="searchOpen = true"
        @notices="noticesOpen = true"
        @logout="logout"
      />
      <PhoneHead
        v-model:theme="theme"
        :title="pageName(page)"
        @search="searchOpen = true"
        @notices="noticesOpen = true"
      />
      <!-- a failed save: the screen has gone back to the saved values; this says why, until it is closed (store.ts `save`) -->
      <div
        v-if="status.error"
        class="mx-auto w-full max-w-420 px-6 pt-4 max-[760px]:px-4 max-[760px]:pt-0"
      >
        <Note
          warn
          role="alert"
          data-testid="save-error"
          class="flex items-center justify-between gap-3"
        >
          <span class="min-w-0">{{ status.error }}</span>
          <Button
            sm
            kind="ghost"
            @click="status.error = ''"
            >{{ t('common.close') }}</Button
          >
        </Note>
      </div>
      <!-- spec 012 S-4: a page keeps its state when you come back to it (one cached page per menu entry, its tabs inside) -->
      <RouterView v-slot="{ Component }">
        <KeepAlive>
          <component
            :is="Component"
            :key="pageKey"
          />
        </KeepAlive>
      </RouterView>
      <!-- the footer (spec 013 S-21): the version, the project's links and the API docs the server makes for a signed-in user -->
      <footer
        data-testid="foot-bar"
        class="mx-auto flex w-full max-w-420 flex-wrap items-center gap-x-4 gap-y-1.5 px-6 pt-2 pb-6 text-12 text-ink-3 max-[760px]:px-4"
      >
        <div class="flex items-center gap-1.5">
          <b class="text-ink-2">Allot</b><span class="font-mono">v{{ version }}</span
          ><span aria-hidden="true">·</span><span>{{ t('shell.footerTagline') }}</span>
        </div>
        <nav
          class="flex flex-wrap gap-x-3.5 gap-y-1"
          :aria-label="t('shell.footerLabel')"
        >
          <a
            v-for="l in FOOT_LINKS"
            :key="l.href"
            :class="LINK"
            :href="l.href"
            target="_blank"
            rel="noopener noreferrer"
            >{{ l.label }}</a
          >
        </nav>
        <span class="ml-auto max-[760px]:ml-0">{{ t('shell.dataNote') }}</span>
      </footer>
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
  <SearchDialog
    v-if="searchOpen && !route.meta.bare"
    :admin="!!user?.admin"
    @close="searchOpen = false"
  />
  <NoticeDialog
    v-if="noticesOpen && !route.meta.bare"
    @close="noticesOpen = false"
  />
  <Toast
    v-if="toast.message"
    :text="toast.message"
    :action="toast.actionLabel || undefined"
    :error="toast.error"
    @action="toastAction"
    @close="hideToast"
  />
</template>
