<script setup lang="ts">
// The shell (board 틀 · 화면 부품): the sidebar (open or folded, src/components/shell/Sidebar.vue), the desktop head, and
// on a phone the head bar, the bottom bar and the 더보기 sheet. The width and folding are this browser's
// (src/lib/sidebar.ts). A route with `meta.bare` (the kit gallery) shows without the shell.
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { RouterView, useRoute } from 'vue-router'
import BottomNav from './components/shell/BottomNav.vue'
import DeskHead from './components/shell/DeskHead.vue'
import MoreSheet from './components/shell/MoreSheet.vue'
import PhoneHead from './components/shell/PhoneHead.vue'
import Sidebar from './components/shell/Sidebar.vue'
import { GROUP_OF, pageName, type ShellUser } from './components/shell/menu'
import Toast from './components/ui/Toast.vue'
import { setSideWidth, sideFolded, sideWidth, toggleSide } from './lib/sidebar'
import { api } from './lib/api'
import { store } from './lib/store'
import { hideToast, toast } from './lib/toast'
import { authClient } from './lib/auth-client'
import { goalCount } from './lib/goals'
import { t } from './i18n'

interface Me { name: string; email: string; role: string }
const me = ref<Me | null>(null)
onMounted(async () => {
  try { me.value = (await api<{ user: Me }>('GET', '/api/me')).user } catch { /* the shell works without it */ }
})
const user = computed<ShellUser | null>(() => (me.value ? { name: me.value.name || me.value.email, role: me.value.role === 'admin' ? t('shell.roleAdmin') : t('shell.roleUser'), admin: me.value.role === 'admin' } : null))
const logout = () => authClient.signOut()

const route = useRoute()
const page = computed(() => route.meta.page ?? 'home')
/** What waits on 대기 중인 변경: AI proposals and goal cards. */
const pendingN = computed(() => store.pendingProposals + goalCount.value)

const moreOpen = ref(false)
const moreBack = () => document.querySelector<HTMLElement>('.mnav button[aria-haspopup]')?.focus()
const closeMore = () => { moreOpen.value = false; moreBack() }
watch(() => route.fullPath, () => { moreOpen.value = false })
const wide = window.matchMedia('(min-width: 761px)')
const onWide = (e: MediaQueryListEvent) => { if (e.matches) moreOpen.value = false }
onMounted(() => wide.addEventListener('change', onWide))
onBeforeUnmount(() => wide.removeEventListener('change', onWide))

const toastAction = () => { const f = toast.onAction; hideToast(); f?.() }
</script>

<template>
  <RouterView v-if="route.meta.bare" />
  <div v-else class="app" style="display:flex;min-height:100vh;background:var(--page)">
    <Sidebar :page="page" :pending="pendingN" :user="user" :folded="sideFolded" :width="sideWidth" @fold="toggleSide" @width="setSideWidth" @logout="logout" />
    <div style="flex:1;min-width:0;display:flex;flex-direction:column">
      <DeskHead :group="t(GROUP_OF[page] ?? 'shell.groupOverview')" :page="pageName(page)" :label="t('shell.here')" />
      <PhoneHead :title="pageName(page)" />
      <RouterView />
      <div class="ph-only" aria-hidden="true" style="height:72px;flex:none" />
    </div>
    <BottomNav :page="page" :pending="pendingN" :more-open="moreOpen" @more="moreOpen = true" />
    <MoreSheet v-if="moreOpen" :admin="!!user?.admin" @close="closeMore" @logout="logout" />
  </div>
  <Toast v-if="toast.message" :text="toast.message" :action="toast.actionLabel || undefined" :error="toast.error" @action="toastAction" @close="hideToast" />
</template>
