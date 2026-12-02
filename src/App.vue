<script setup lang="ts">
// The shell (board 틀 · 화면 부품): the sidebar, open (272px; drag 200–360, double-click for 272) or folded (64px: icons
// with drawn tooltips), the desktop head (where you are), and on a phone the head bar, the bottom bar (현황 · 흐름 ·
// 일정 · AI 제안 · 더보기) and the 더보기 sheet. The menu holds the app's routes (router.ts); the width and folding are
// this browser's (src/lib/sidebar.ts).
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { RouterLink, RouterView, useRoute } from 'vue-router'
import Count from './components/ui/Count.vue'
import Icon from './components/ui/Icon.vue'
import Toast from './components/ui/Toast.vue'
import type { IconName } from './components/ui/icons'
import { SIDE, setSideWidth, sideFolded, sideWidth, toggleSide } from './lib/sidebar'
import { vTip } from './lib/tooltip'
import { api } from './lib/api'
import { store } from './lib/store'
import { hideToast, toast } from './lib/toast'
import { authClient } from './lib/auth-client'
import { goalCount } from './lib/goals'
import { t, type MessageKey } from './i18n'

const label = (id: string) => t(`shell.pages.${id}` as MessageKey)
const ICON: Record<string, IconName> = { home: 'm-home', income: 'm-income', flow: 'm-flow', living: 'm-living', spend: 'm-spend', saving: 'm-save', invest: 'm-invest', events: 'm-events', pending: 'm-pending', history: 'm-history', settings: 'm-settings', admin: 'm-admin' }
const GROUPS = [
  { id: 'shell.groupOverview', items: ['home'] },
  { id: 'shell.groupBudget', items: ['income', 'flow', 'living', 'spend', 'saving', 'invest'] },
  { id: 'shell.groupManage', items: ['events', 'pending', 'history'] },
] as const
/** The address of a menu entry: a tabbed page opens on its first tab. */
const PATH: Record<string, string> = { home: '/', spend: '/spend/general', settings: '/settings/general' }
const pathOf = (id: string) => PATH[id] ?? `/${id}`

interface Me { name: string; email: string; role: string }
const me = ref<Me | null>(null)
onMounted(async () => {
  try { me.value = (await api<{ user: Me }>('GET', '/api/me')).user } catch { /* the shell works without it */ }
})
const isAdmin = computed(() => me.value?.role === 'admin')
const lower = computed(() => ['settings', ...(isAdmin.value ? ['admin'] : [])])
const initial = computed(() => (me.value?.name || me.value?.email || '?').slice(0, 1))
const logout = () => authClient.signOut()

const route = useRoute()
const page = computed(() => route.meta.page ?? 'home')
/** What waits on 대기 중인 변경: AI proposals and goal cards. */
const pendingN = computed(() => store.pendingProposals + goalCount.value)
const GROUP_OF: Record<string, MessageKey> = { home: 'shell.groupOverview', income: 'shell.groupBudget', spend: 'shell.groupBudget', flow: 'shell.groupBudget', living: 'shell.groupBudget', saving: 'shell.groupBudget', invest: 'shell.groupBudget', events: 'shell.groupManage', pending: 'shell.groupManage', history: 'shell.groupManage', settings: 'shell.groupSettings', admin: 'shell.groupSystem', dev: 'shell.groupSystem' }

// ── the grip: drag, ←/→ (16px), Home/End, double-click for the default width
const dragging = ref(false)
let x0 = 0
let w0 = 0
const down = (e: PointerEvent) => {
  if (e.button !== 0) return
  e.preventDefault()
  ;(e.currentTarget as HTMLElement).focus({ preventScroll: true })
  ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
  x0 = e.clientX
  w0 = sideWidth.value
  dragging.value = true
}
const move = (e: PointerEvent) => { if (dragging.value) setSideWidth(w0 + e.clientX - x0, false) }
const up = () => { if (dragging.value) { dragging.value = false; setSideWidth(sideWidth.value) } }
const gripKey = (e: KeyboardEvent) => {
  const n = ({ ArrowLeft: sideWidth.value - 16, ArrowRight: sideWidth.value + 16, Home: SIDE.min, End: SIDE.max } as Record<string, number>)[e.key]
  if (n !== undefined) { e.preventDefault(); setSideWidth(n) }
}
watch(sideFolded, up)

// ── phone: the bottom bar and the 더보기 sheet
const BUDGET = ['income', 'flow', 'spend', 'living', 'saving', 'invest']
const bottom = computed(() => [
  { id: 'home', to: '/', icon: 'm-home' as const, label: t('shell.tabs.home'), on: page.value === 'home', badge: 0 },
  { id: 'flow', to: '/flow', icon: 'm-flow' as const, label: t('shell.tabs.budget'), on: BUDGET.includes(page.value), badge: 0 },
  { id: 'events', to: '/events', icon: 'm-events' as const, label: t('shell.tabs.events'), on: page.value === 'events', badge: 0 },
  { id: 'pending', to: '/pending', icon: 'm-pending' as const, label: t('shell.tabs.pending'), on: page.value === 'pending', badge: pendingN.value },
])
const moreOpen = ref(false)
const moreBtn = ref<HTMLButtonElement | null>(null)
watch(() => route.fullPath, () => { moreOpen.value = false })
const closeMore = () => { moreOpen.value = false; moreBtn.value?.focus() }
const moreKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); closeMore() } }
const sheet = ref<HTMLElement | null>(null)
watch(moreOpen, async (on) => { if (on) { await nextTick(); sheet.value?.querySelector<HTMLElement>('a')?.focus() } })
const wide = window.matchMedia('(min-width: 761px)')
const onWide = (e: MediaQueryListEvent) => { if (e.matches) moreOpen.value = false }
onMounted(() => wide.addEventListener('change', onWide))
onBeforeUnmount(() => wide.removeEventListener('change', onWide))

const toastAction = () => { const f = toast.onAction; hideToast(); f?.() }
const MORE_LINK = 'display:flex;align-items:center;gap:14px;min-height:52px;padding:0 16px;border-radius:8px;color:var(--ink);text-decoration:none;font-weight:600'
const MORE_TILE = 'display:flex;flex-direction:column;align-items:center;gap:6px;padding:10px 4px;border-radius:8px;color:var(--ink);text-decoration:none;font-size:13px;font-weight:600'
</script>

<template>
  <div :class="['app', { dragging }]" style="display:flex;min-height:100vh;background:var(--page)">
    <!-- sidebar, open -->
    <aside v-if="!sideFolded" class="side" :style="{ flex: '0 0 auto', width: `${sideWidth}px`, background: 'var(--card)', borderRight: '1px solid var(--line)', flexDirection: 'column', gap: '20px', padding: '18px 14px', position: 'sticky', top: 0, height: '100vh', display: 'flex' }">
      <div class="brand" style="display:flex;align-items:center;gap:10px;padding:2px 6px 10px;border-bottom:1px solid var(--line)">
        <span aria-hidden="true" style="width:30px;height:30px;border-radius:4px;background:var(--brand);color:var(--on-brand);display:grid;place-items:center;font-weight:700;font-size:15px">A</span>
        <span style="display:flex;flex-direction:column"><b style="font-size:17px">Allot</b><small style="font-size:11px;color:var(--ink-3)">{{ t('shell.tagline') }}</small></span>
        <button v-tip="t('shell.foldClose')" class="fold" type="button" :aria-label="t('shell.foldClose')" aria-expanded="true" @click="toggleSide"><Icon name="m-fold" /></button>
      </div>
      <nav :aria-label="t('shell.menu')" style="display:flex;flex-direction:column;gap:18px;overflow-y:auto;min-height:0">
        <div v-for="g in GROUPS" :key="g.id" style="display:flex;flex-direction:column;gap:2px">
          <span class="grp">{{ t(g.id) }}</span>
          <RouterLink v-for="id in g.items" :key="id" :class="['nav', { on: page === id }]" :to="pathOf(id)" :aria-current="page === id ? 'page' : undefined">
            <Icon :name="ICON[id]!" /><span :style="id === 'pending' ? { flexGrow: 1 } : undefined">{{ label(id) }}</span><Count v-if="id === 'pending' && pendingN" :n="pendingN" warn />
          </RouterLink>
        </div>
      </nav>
      <div class="lower" style="margin-top:auto;display:flex;flex-direction:column;gap:2px;border-top:1px solid var(--line);padding-top:12px">
        <RouterLink v-for="id in lower" :key="id" :class="['nav', { on: page === id }]" :to="pathOf(id)" :aria-current="page === id ? 'page' : undefined"><Icon :name="ICON[id]!" /><span>{{ label(id) }}</span></RouterLink>
        <div class="who" style="display:flex;align-items:center;gap:10px;padding:10px 10px 0">
          <span aria-hidden="true" style="width:32px;height:32px;border-radius:4px;background:var(--ibh);color:var(--label);display:grid;place-items:center;font-weight:600;font-size:13px">{{ initial }}</span>
          <span style="display:flex;flex-direction:column;min-width:0"><b style="font-size:13px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">{{ me?.name || me?.email }}</b><small style="font-size:12px;color:var(--ink-3)">{{ isAdmin ? t('shell.roleAdmin') : t('shell.roleUser') }}</small></span>
          <button v-tip="t('shell.logout')" class="lo" type="button" :aria-label="t('shell.logout')" style="border:0;background:transparent;padding:0;cursor:pointer" @click="logout"><Icon name="logout" :size="17" :stroke="1.9" /></button>
        </div>
      </div>
      <div v-tip="t('shell.sideWidthHint')" class="grip" role="separator" aria-orientation="vertical" :aria-label="t('shell.sideWidth')" tabindex="0" :aria-valuemin="SIDE.min" :aria-valuemax="SIDE.max" :aria-valuenow="sideWidth"
        @pointerdown="down" @pointermove="move" @pointerup="up" @pointercancel="up" @keydown="gripKey" @dblclick="setSideWidth(SIDE.default)"><span class="knob" aria-hidden="true" /></div>
    </aside>
    <!-- sidebar, folded -->
    <aside v-else class="side mini" :aria-label="t('shell.menu')" style="flex:0 0 64px;width:64px;background:var(--card);border-right:1px solid var(--line);display:flex;flex-direction:column;align-items:center;gap:12px;padding:18px 0;position:sticky;top:0;height:100vh">
      <div style="display:flex;flex-direction:column;align-items:center;gap:8px;padding-bottom:10px;border-bottom:1px solid var(--line);width:44px">
        <span aria-hidden="true" style="width:30px;height:30px;border-radius:4px;background:var(--brand);color:var(--on-brand);display:grid;place-items:center;font-weight:700;font-size:15px">A</span>
        <button v-tip="t('shell.foldOpen')" class="fold" type="button" :aria-label="t('shell.foldOpen')" aria-expanded="false" @click="toggleSide"><Icon name="m-fold" /></button>
      </div>
      <nav :aria-label="t('shell.menu')" style="display:flex;flex-direction:column;align-items:center;gap:4px">
        <template v-for="(g, gi) in GROUPS" :key="g.id">
          <span v-if="gi" aria-hidden="true" style="width:28px;height:1px;background:var(--line)" />
          <RouterLink v-for="id in g.items" :key="id" v-tip="id === 'pending' && pendingN ? `${label(id)} ${pendingN}` : label(id)" :class="['nav', { on: page === id }]" :to="pathOf(id)"
            :aria-current="page === id ? 'page' : undefined" :aria-label="id === 'pending' && pendingN ? `${label(id)} ${pendingN}` : label(id)"><Icon :name="ICON[id]!" /><span v-if="id === 'pending' && pendingN" class="dot2" aria-hidden="true" /></RouterLink>
        </template>
      </nav>
      <div style="margin-top:auto;display:flex;flex-direction:column;align-items:center;gap:4px;border-top:1px solid var(--line);padding-top:10px;width:44px">
        <RouterLink v-for="id in lower" :key="id" v-tip="label(id)" :class="['nav', { on: page === id }]" :to="pathOf(id)" :aria-current="page === id ? 'page' : undefined" :aria-label="label(id)"><Icon :name="ICON[id]!" /></RouterLink>
        <span v-tip="me?.name || me?.email" aria-hidden="true" style="width:32px;height:32px;border-radius:4px;background:var(--ibh);color:var(--label);display:grid;place-items:center;font-weight:600;font-size:13px">{{ initial }}</span>
      </div>
    </aside>

    <div style="flex:1;min-width:0;display:flex;flex-direction:column">
      <!-- desktop head: where you are -->
      <header class="dhead" style="display:flex;flex-wrap:wrap;align-items:center;gap:12px;padding:12px max(32px, calc((100% - 1240px) / 2 + 32px));background:var(--card);border-bottom:1px solid var(--line)">
        <nav :aria-label="t('shell.here')" style="display:flex;align-items:center;gap:8px;font-size:13px;color:var(--ink-3)"><span>{{ t(GROUP_OF[page] ?? 'shell.groupOverview') }}</span><span aria-hidden="true">/</span><b style="color:var(--ink)">{{ label(page) }}</b></nav>
      </header>
      <!-- phone head -->
      <div class="mbar" style="align-items:center;gap:8px;padding:10px 12px 10px 16px;background:var(--card);border-bottom:1px solid var(--line)">
        <span aria-hidden="true" style="width:28px;height:28px;border-radius:4px;background:var(--brand);color:var(--on-brand);display:grid;place-items:center;font-weight:700;font-size:14px">A</span>
        <b style="flex-grow:1">{{ label(page) }}</b>
      </div>
      <RouterView />
      <div class="ph-only" aria-hidden="true" style="height:72px;flex:none" />
    </div>

    <!-- phone: bottom bar -->
    <nav class="mnav" :aria-label="t('shell.menu')" style="position:fixed;left:0;right:0;bottom:0;z-index:30;grid-template-columns:repeat(5,minmax(0,1fr));gap:2px;padding:6px 6px;background:var(--card);border-top:1px solid var(--line)">
      <RouterLink v-for="b in bottom" :key="b.id" :class="['mi', { on: b.on }]" :to="b.to" :aria-current="b.on ? 'page' : undefined">
        <Icon :name="b.icon" />{{ b.label }}<span v-if="b.badge" class="b num">{{ b.badge }}</span>
      </RouterLink>
      <button ref="moreBtn" class="mi" type="button" aria-haspopup="dialog" :aria-expanded="moreOpen ? 'true' : 'false'" style="border:0;background:transparent;font:inherit;cursor:pointer" @click="moreOpen = true"><Icon name="m-more" />{{ t('shell.tabs.more') }}</button>
    </nav>
    <!-- phone: 더보기 -->
    <div v-if="moreOpen" style="position:fixed;inset:0;z-index:70;background:var(--scrim);display:flex;flex-direction:column;justify-content:flex-end" @click.self="closeMore" @keydown="moreKey">
      <section ref="sheet" role="dialog" aria-modal="true" :aria-label="t('shell.more')" style="position:sticky;bottom:0;background:var(--card);border:1px solid var(--line-2);border-bottom:0;border-radius:10px 10px 0 0;box-shadow:0 16px 40px var(--sh-18);padding:8px 8px 16px">
        <div aria-hidden="true" style="width:40px;height:4px;border-radius:2px;background:var(--line-2);margin:4px auto 10px" />
        <div style="padding:4px 8px 10px;margin-bottom:6px;border-bottom:1px solid var(--line)">
          <p class="hint" style="margin:0 8px 6px;font-size:12px;font-weight:600">{{ t('shell.groupBudget') }}</p>
          <div style="display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:4px">
            <RouterLink v-for="id in ['income', 'living', 'spend', 'saving', 'invest']" :key="id" :to="pathOf(id)" :style="MORE_TILE">
              <span style="width:40px;height:40px;border-radius:8px;background:var(--brand-bg);color:var(--brand);display:grid;place-items:center"><Icon :name="ICON[id]!" :size="20" /></span>{{ label(id) }}</RouterLink>
          </div>
        </div>
        <RouterLink v-for="id in ['history', ...lower]" :key="id" :to="pathOf(id)" :style="MORE_LINK">{{ label(id) }}</RouterLink>
        <button type="button" :style="`${MORE_LINK};width:100%;margin-top:6px;border:0;border-top:1px solid var(--line);border-radius:0;background:transparent;color:var(--warn-ink);font:inherit;font-weight:600;cursor:pointer`" @click="logout">{{ t('shell.logout') }}</button>
      </section>
    </div>

    <Toast v-if="toast.message" :text="toast.message" :action="toast.actionLabel || undefined" :error="toast.error" @action="toastAction" @close="hideToast" />
  </div>
</template>
