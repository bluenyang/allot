<script setup lang="ts">
// 사이드바 (spec 022 R-3). Open: the logo and the fold button, the menu by group (the chosen entry on the pale brand
// ground, the pending count in the warning colours, an entry without a feature greyed with a 준비 중 badge), the theme
// switch, settings and admin, the user with sign-out, and the grip on the edge (drag 200–360, ←/→ 16px, Home/End,
// double-click for 272). Folded (64px): icons only, their names as drawn tooltips, a warning dot on 대기 중인 변경.
import { computed, ref, watch } from 'vue'
import { RouterLink } from 'vue-router'

import { t } from '../../i18n'
import { SIDE } from '../../lib/sidebar'
import { vTip } from '../../lib/tooltip'
import Count from '../ui/Count.vue'
import Icon from '../ui/Icon.vue'
import IconButton from '../ui/IconButton.vue'
import Kbd from '../ui/Kbd.vue'
import Logo from '../ui/Logo.vue'
import ThemeSwitch from '../ui/ThemeSwitch.vue'
import { GROUPS, ICON, SOON, pageName, pathOf, type ShellUser } from './menu'
import NoticeBell from './NoticeBell.vue'

const props = defineProps<{
  page: string
  pending: number
  user: ShellUser | null
  folded: boolean
  width: number
  frame?: boolean
}>()
const emit = defineEmits<{
  fold: []
  width: [px: number, done: boolean]
  logout: []
  search: []
  notices: []
}>()
const theme = defineModel<'light' | 'dark' | 'system'>('theme', { required: true })
const soonLabel = (id: string) => `${pageName(id)} · ${t('shell.soon')}`
const lower = computed(() => ['settings', ...(props.user?.admin ? ['admin'] : [])])
/** The key hint fits in the search box only when the sidebar is wide enough. */
const roomy = computed(() => props.width >= 248)
const initial = computed(() => (props.user?.name || '?').slice(0, 1))
const height = computed(() =>
  props.frame ? {} : { position: 'sticky' as const, top: 0, height: '100vh' },
)
const pendingLabel = (id: string) =>
  id === 'pending' && props.pending ? `${pageName(id)} ${props.pending}` : pageName(id)

const dragging = ref(false)
let x0 = 0
let w0 = 0
function down(e: PointerEvent) {
  if (e.button !== 0) return
  e.preventDefault()
  ;(e.currentTarget as HTMLElement).focus({ preventScroll: true })
  ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
  x0 = e.clientX
  w0 = props.width
  dragging.value = true
}
const clamp = (n: number) => Math.min(SIDE.max, Math.max(SIDE.min, Math.round(n)))
function move(e: PointerEvent) {
  if (dragging.value) emit('width', clamp(w0 + e.clientX - x0), false)
}
function up() {
  if (dragging.value) {
    dragging.value = false
    emit('width', props.width, true)
  }
}
function key(e: KeyboardEvent) {
  const n = (
    {
      ArrowLeft: props.width - 16,
      ArrowRight: props.width + 16,
      Home: SIDE.min,
      End: SIDE.max,
    } as Record<string, number>
  )[e.key]
  if (n !== undefined) {
    e.preventDefault()
    emit('width', clamp(n), true)
  }
}
watch(() => props.folded, up)
</script>

<template>
  <aside
    data-testid="side"
    class="relative flex max-w-full flex-none flex-col gap-4.5 border-r border-line bg-card px-3.5 py-5.5 max-[760px]:hidden!"
    v-if="!folded"
    :class="[{ 'dragging [cursor:col-resize] select-none': dragging }]"
    :style="{ width: `${width}px`, ...height }"
  >
    <div class="brand flex items-center gap-2.5 pt-0.5 pr-1 pb-0 pl-2.5">
      <Logo word />
      <button
        v-tip="t('shell.foldClose')"
        class="ml-auto inline-grid h-8 w-8 flex-none place-items-center rounded-[7px] border-0 bg-transparent p-0 text-ink-3 hover:bg-pale hover:text-ink max-[760px]:hidden!"
        type="button"
        :aria-label="t('shell.foldClose')"
        aria-expanded="true"
        @click="emit('fold')"
      >
        <Icon name="m-fold" />
      </button>
    </div>
    <div class="flex items-center gap-1.5">
      <button
        v-tip="t('shell.searchOpen')"
        class="flex h-9.5 min-w-0 flex-1 cursor-pointer items-center gap-2 rounded-ctl border border-line bg-field px-3 py-0 text-left text-14 text-ink-3 hover:bg-hover hover:text-ink-2"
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
          v-if="roomy"
          class="flex flex-none gap-0.75"
          aria-hidden="true"
          ><Kbd>Ctrl</Kbd><Kbd>K</Kbd></span
        >
      </button>
      <NoticeBell @click="emit('notices')" />
    </div>
    <nav
      :aria-label="t('shell.menu')"
      class="flex min-h-0 [flex:1_1_auto] flex-col gap-4.5 overflow-y-auto"
    >
      <div
        v-for="g in GROUPS"
        :key="g.id"
        class="flex flex-col gap-0.5"
      >
        <span class="px-3 pt-0 pb-1.5 text-11 font-semibold text-ink-3">{{ t(g.id) }}</span>
        <template
          v-for="id in g.items"
          :key="id"
        >
          <span
            v-if="SOON.includes(id)"
            class="flex min-h-9.5 cursor-default items-center gap-2.5 rounded-ctl px-3 py-0 text-14 font-medium text-ink-3 no-underline hover:bg-transparent"
            aria-disabled="true"
            :aria-label="soonLabel(id)"
            ><Icon :name="ICON[id]!" /><span>{{ pageName(id) }}</span
            ><span
              class="ml-auto rounded-full bg-soft px-1.75 py-0.25 text-11 font-semibold whitespace-nowrap text-ink-3"
              aria-hidden="true"
              >{{ t('shell.soon') }}</span
            ></span
          >
          <RouterLink
            class="flex min-h-9.5 items-center gap-2.5 rounded-ctl px-3 py-0 text-14 font-medium text-ink no-underline hover:bg-hover"
            v-else
            :class="[{ 'on bg-nav-on font-bold! text-brand!': page === id }]"
            :to="pathOf(id)"
            :aria-current="page === id ? 'page' : undefined"
          >
            <Icon :name="ICON[id]!" /><span
              :style="id === 'pending' ? { flexGrow: 1 } : undefined"
              >{{ pageName(id) }}</span
            ><Count
              v-if="id === 'pending' && pending"
              :n="pending"
              warn
            />
          </RouterLink>
        </template>
      </div>
    </nav>
    <div class="lower mt-auto flex flex-col gap-0.5 border-t border-t-line pt-3">
      <ThemeSwitch
        v-model="theme"
        class="mb-2!"
      />
      <RouterLink
        class="flex min-h-9.5 items-center gap-2.5 rounded-ctl px-3 py-0 text-14 font-medium text-ink no-underline hover:bg-hover"
        v-for="id in lower"
        :key="id"
        :class="[{ 'on bg-nav-on font-bold! text-brand!': page === id }]"
        :to="pathOf(id)"
        :aria-current="page === id ? 'page' : undefined"
        ><Icon :name="ICON[id]!" /><span>{{ pageName(id) }}</span></RouterLink
      >
      <div class="who flex items-center gap-2.5 px-2.5 pt-2.5 pb-0">
        <span
          aria-hidden="true"
          class="grid h-8 w-8 flex-none place-items-center rounded-full bg-soft text-13 font-semibold text-label"
          >{{ initial }}</span
        >
        <span class="flex min-w-0 flex-col"
          ><b class="overflow-hidden text-13 text-ellipsis whitespace-nowrap">{{ user?.name }}</b
          ><small class="text-12 text-ink-3">{{ user?.role }}</small></span
        >
        <button
          v-tip="t('shell.logout')"
          class="ml-auto grid h-8 w-8 flex-none cursor-pointer place-items-center rounded-[7px] border-0 bg-transparent! p-0 text-ink-3 no-underline hover:bg-warn-box hover:text-warn-ink"
          type="button"
          :aria-label="t('shell.logout')"
          @click="emit('logout')"
        >
          <Icon
            name="logout"
            :size="17"
            :stroke="1.9"
          />
        </button>
      </div>
    </div>
    <div
      v-tip="t('shell.sideWidthHint')"
      class="grip absolute top-0 -right-1.5 bottom-0 z-5 w-3 [cursor:col-resize] [touch-action:none] after:absolute after:top-0 after:bottom-0 after:left-1.25 after:w-0.5 after:bg-transparent hover:after:bg-brand focus-visible:outline-none focus-visible:after:bg-brand max-[760px]:hidden! [.dragging_&]:after:bg-brand"
      role="separator"
      aria-orientation="vertical"
      :aria-label="t('shell.sideWidth')"
      tabindex="0"
      :aria-valuemin="SIDE.min"
      :aria-valuemax="SIDE.max"
      :aria-valuenow="width"
      @pointerdown="down"
      @pointermove="move"
      @pointerup="up"
      @pointercancel="up"
      @keydown="key"
      @dblclick="emit('width', SIDE.default, true)"
    >
      <span
        class="absolute top-90 left-[50%] h-11 w-2.5 [transform:translateX(-50%)] rounded-[5px] border border-line-2 bg-card shadow-[0_1px_3px_rgba(0,_0,_0,_0.08)] after:absolute after:top-3.25 after:left-0.75 after:h-4 after:w-0.5 after:bg-neutral [.dragging_.grip_&]:border-brand [.grip:focus-visible_&]:border-brand [.grip:hover_&]:border-brand"
        aria-hidden="true"
      />
    </div>
  </aside>
  <aside
    data-testid="side"
    v-else
    class="relative flex w-16 flex-none flex-col items-center gap-3 border-r border-line bg-card px-0 py-4.5 max-[760px]:hidden!"
    :aria-label="t('shell.menu')"
    :style="height"
  >
    <div class="flex w-11 flex-col items-center gap-2 border-b border-b-line pb-2.5">
      <Logo />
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
            v-tip="pendingLabel(id)"
            :class="[{ 'on bg-nav-on font-bold! text-brand!': page === id }]"
            :to="pathOf(id)"
            :aria-current="page === id ? 'page' : undefined"
            :aria-label="pendingLabel(id)"
            ><Icon :name="ICON[id]!" /><span
              v-if="id === 'pending' && pending"
              class="absolute top-1.5 right-1.5 h-2 w-2 rounded-full border-2 border-card bg-warn"
              aria-hidden="true"
          /></RouterLink>
        </template>
      </template>
    </nav>
    <div class="mt-auto flex w-11 flex-col items-center gap-1 border-t border-t-line pt-2.5">
      <IconButton
        icon="search"
        aria-haspopup="dialog"
        :label="t('shell.searchOpen')"
        @click="emit('search')"
      />
      <NoticeBell @click="emit('notices')" />
      <RouterLink
        class="relative flex h-10 min-h-10 w-11 items-center justify-center gap-0 rounded-ctl p-0 text-14 font-medium text-ink no-underline hover:bg-hover"
        v-for="id in lower"
        :key="id"
        v-tip="pageName(id)"
        :class="[{ 'on bg-nav-on font-bold! text-brand!': page === id }]"
        :to="pathOf(id)"
        :aria-current="page === id ? 'page' : undefined"
        :aria-label="pageName(id)"
        ><Icon :name="ICON[id]!"
      /></RouterLink>
      <span
        aria-hidden="true"
        class="grid h-8 w-8 place-items-center rounded-full bg-soft text-13 font-semibold text-label"
        >{{ initial }}</span
      >
    </div>
  </aside>
</template>
