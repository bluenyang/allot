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
import Logo from '../ui/Logo.vue'
import ThemeSwitch from '../ui/ThemeSwitch.vue'
import { GROUPS, ICON, SOON, pageName, pathOf, type ShellUser } from './menu'

const props = defineProps<{
  page: string
  pending: number
  user: ShellUser | null
  folded: boolean
  width: number
  frame?: boolean
}>()
const emit = defineEmits<{ fold: []; width: [px: number, done: boolean]; logout: [] }>()
const theme = defineModel<'light' | 'dark' | 'system'>('theme', { required: true })
const soonLabel = (id: string) => `${pageName(id)} · ${t('shell.soon')}`
const lower = computed(() => ['settings', ...(props.user?.admin ? ['admin'] : [])])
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
    v-if="!folded"
    :class="['side', { dragging }]"
    :style="{
      flex: '0 0 auto',
      width: `${width}px`,
      maxWidth: '100%',
      background: 'var(--card)',
      borderRight: '1px solid var(--line)',
      display: 'flex',
      flexDirection: 'column',
      gap: '18px',
      padding: '22px 14px',
      ...height,
    }"
  >
    <div
      class="brand"
      style="display: flex; align-items: center; gap: 10px; padding: 2px 4px 0 10px"
    >
      <Logo word />
      <button
        v-tip="t('shell.foldClose')"
        class="fold"
        type="button"
        :aria-label="t('shell.foldClose')"
        aria-expanded="true"
        @click="emit('fold')"
      >
        <Icon name="m-fold" />
      </button>
    </div>
    <nav
      :aria-label="t('shell.menu')"
      style="
        display: flex;
        flex-direction: column;
        gap: 18px;
        flex: 1 1 auto;
        min-height: 0;
        overflow-y: auto;
      "
    >
      <div
        v-for="g in GROUPS"
        :key="g.id"
        style="display: flex; flex-direction: column; gap: 2px"
      >
        <span class="grp">{{ t(g.id) }}</span>
        <template
          v-for="id in g.items"
          :key="id"
        >
          <span
            v-if="SOON.includes(id)"
            class="nav soon"
            aria-disabled="true"
            :aria-label="soonLabel(id)"
            ><Icon :name="ICON[id]!" /><span>{{ pageName(id) }}</span
            ><span
              class="soonb"
              aria-hidden="true"
              >{{ t('shell.soon') }}</span
            ></span
          >
          <RouterLink
            v-else
            :class="['nav', { on: page === id }]"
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
    <div
      class="lower"
      style="
        margin-top: auto;
        display: flex;
        flex-direction: column;
        gap: 2px;
        border-top: 1px solid var(--line);
        padding-top: 12px;
      "
    >
      <ThemeSwitch
        v-model="theme"
        style="margin-bottom: 8px"
      />
      <RouterLink
        v-for="id in lower"
        :key="id"
        :class="['nav', { on: page === id }]"
        :to="pathOf(id)"
        :aria-current="page === id ? 'page' : undefined"
        ><Icon :name="ICON[id]!" /><span>{{ pageName(id) }}</span></RouterLink
      >
      <div
        class="who"
        style="display: flex; align-items: center; gap: 10px; padding: 10px 10px 0"
      >
        <span
          aria-hidden="true"
          style="
            flex: none;
            width: 32px;
            height: 32px;
            border-radius: 50%;
            background: var(--soft);
            color: var(--label);
            display: grid;
            place-items: center;
            font-weight: 600;
            font-size: 13px;
          "
          >{{ initial }}</span
        >
        <span style="display: flex; flex-direction: column; min-width: 0"
          ><b
            style="font-size: 13px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap"
            >{{ user?.name }}</b
          ><small style="font-size: 12px; color: var(--ink-3)">{{ user?.role }}</small></span
        >
        <button
          v-tip="t('shell.logout')"
          class="lo"
          type="button"
          :aria-label="t('shell.logout')"
          style="border: 0; background: transparent; padding: 0; cursor: pointer"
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
      class="grip"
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
        class="knob"
        aria-hidden="true"
      />
    </div>
  </aside>
  <aside
    v-else
    class="side mini"
    :aria-label="t('shell.menu')"
    :style="{
      flex: '0 0 64px',
      width: '64px',
      background: 'var(--card)',
      borderRight: '1px solid var(--line)',
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      gap: '12px',
      padding: '18px 0',
      ...height,
    }"
  >
    <div
      style="
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 8px;
        padding-bottom: 10px;
        border-bottom: 1px solid var(--line);
        width: 44px;
      "
    >
      <Logo />
      <button
        v-tip="t('shell.foldOpen')"
        class="fold"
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
      style="
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 4px;
        flex: 1 1 auto;
        min-height: 0;
        overflow-y: auto;
      "
    >
      <template
        v-for="(g, gi) in GROUPS"
        :key="g.id"
      >
        <span
          v-if="gi"
          aria-hidden="true"
          style="width: 28px; height: 1px; background: var(--line)"
        />
        <template
          v-for="id in g.items"
          :key="id"
        >
          <span
            v-if="SOON.includes(id)"
            v-tip="soonLabel(id)"
            class="nav soon"
            aria-disabled="true"
            tabindex="0"
            :aria-label="soonLabel(id)"
            ><Icon :name="ICON[id]!"
          /></span>
          <RouterLink
            v-else
            v-tip="pendingLabel(id)"
            :class="['nav', { on: page === id }]"
            :to="pathOf(id)"
            :aria-current="page === id ? 'page' : undefined"
            :aria-label="pendingLabel(id)"
            ><Icon :name="ICON[id]!" /><span
              v-if="id === 'pending' && pending"
              class="dot2"
              aria-hidden="true"
          /></RouterLink>
        </template>
      </template>
    </nav>
    <div
      style="
        margin-top: auto;
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 4px;
        border-top: 1px solid var(--line);
        padding-top: 10px;
        width: 44px;
      "
    >
      <RouterLink
        v-for="id in lower"
        :key="id"
        v-tip="pageName(id)"
        :class="['nav', { on: page === id }]"
        :to="pathOf(id)"
        :aria-current="page === id ? 'page' : undefined"
        :aria-label="pageName(id)"
        ><Icon :name="ICON[id]!"
      /></RouterLink>
      <span
        aria-hidden="true"
        style="
          width: 32px;
          height: 32px;
          border-radius: 50%;
          background: var(--soft);
          color: var(--label);
          display: grid;
          place-items: center;
          font-weight: 600;
          font-size: 13px;
        "
        >{{ initial }}</span
      >
    </div>
  </aside>
</template>
