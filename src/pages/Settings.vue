<script setup lang="ts">
// 설정 (spec 007 S-12, spec 010 S-11; spec 022 R-4: the design's layout). The head, then the section menu (a list in a
// card beside the content on a desktop, a row that scrolls on a phone) and the section shown. The sections are the
// addresses they were (/settings/general|theme|ai|security); the design's 알림 and 데이터 have no feature yet and are
// in the menu, 준비 중. 테마 keeps only light · dark · system (spec 022 R-2: colours, corners and density are fixed by the
// design; their saved values stay in the database). On a phone the page opens with the account card (name, e-mail,
// role, sign out), as before.
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'

import AiTab from '../components/settings/AiTab.vue'
import GeneralTab from '../components/settings/GeneralTab.vue'
import SecurityTab from '../components/settings/SecurityTab.vue'
import Button from '../components/ui/Button.vue'
import ChoiceCards from '../components/ui/ChoiceCards.vue'
import PageHead from '../components/ui/PageHead.vue'
import SectionNav, { type SectionItem } from '../components/ui/SectionNav.vue'
import type { Preferences } from '../data/types'
import { t } from '../i18n'
import { api } from '../lib/api'
import { authClient } from '../lib/auth-client'
import { savePreferences, sessionScope, store } from '../lib/store'
import { showToast } from '../lib/toast'

const props = defineProps<{ sub?: string }>()
const TABS = ['general', 'theme', 'ai', 'security'] as const
type Tab = (typeof TABS)[number]
const tab = computed<Tab>(() => (TABS.includes(props.sub as Tab) ? (props.sub as Tab) : 'general'))
const ICONS = { general: 'sliders', theme: 'sun', ai: 'link', security: 'shield' } as const
const items = computed<SectionItem[]>(() => [
  ...TABS.map((id) => ({
    id,
    label: t(`settings.tabs.${id}`),
    icon: ICONS[id],
    to: `/settings/${id}`,
  })),
  { id: 'notify', label: t('settings.d22.notify'), icon: 'bell', soon: true },
  { id: 'data', label: t('settings.d22.data'), icon: 'download', soon: true },
])
const desc = computed(() => items.value.map((x) => x.label).join(' · '))
const tabName = computed(() => t(`settings.tabs.${tab.value}`))

// ── 테마: light · dark · system, saved at once (the shell's switch is the same setting) ──
const mode = computed<Preferences['themeMode']>({
  get: () => store.preferences.themeMode,
  set: (m) => {
    if (m === store.preferences.themeMode) return
    const scope = sessionScope()
    savePreferences({ ...store.preferences, themeMode: m })
      .then(() => {
        if (scope.alive()) showToast(t('settings.general.themeApplied'))
        return undefined
      })
      .catch((e: Error) => {
        if (scope.alive()) showToast(e.message, { error: true })
      })
  },
})
const MODES = computed(() => [
  {
    id: 'light' as const,
    label: t('settings.general.light'),
    desc: t('settings.d22.modeDesc.light'),
    icon: 't-sun' as const,
  },
  {
    id: 'dark' as const,
    label: t('settings.general.dark'),
    desc: t('settings.d22.modeDesc.dark'),
    icon: 't-moon' as const,
  },
  {
    id: 'system' as const,
    label: t('settings.general.system'),
    desc: t('settings.d22.modeDesc.system'),
    icon: 't-monitor' as const,
  },
])

// ── the phone's account card ──
interface Me {
  name: string
  email: string
  role: string
}
const me = ref<Me | null>(null)
const phone = window.matchMedia('(max-width: 760px)')
async function loadMe() {
  if (me.value || !phone.matches) return
  const scope = sessionScope()
  try {
    const r = (await api<{ user: Me }>('GET', '/api/me')).user
    scope.ifCurrent(() => {
      me.value = r
    })
  } catch {
    /* the card is left out without it */
  }
}
onMounted(() => {
  void loadMe()
  phone.addEventListener('change', loadMe)
})
onBeforeUnmount(() => phone.removeEventListener('change', loadMe))
const logout = () => authClient.signOut()

const ai = ref<InstanceType<typeof AiTab> | null>(null)
</script>

<template>
  <main
    class="main settings"
    data-testid="settings"
  >
    <section
      v-if="me"
      class="scard setacct ph-only"
      :aria-label="t('settings.myAccount')"
    >
      <span
        class="setava"
        aria-hidden="true"
        >{{ (me.name || me.email).slice(0, 1) }}</span
      >
      <span class="setnm"
        ><b>{{ me.name || me.email }}</b
        ><small
          >{{ me.email }} ·
          {{ me.role === 'admin' ? t('shell.roleAdmin') : t('shell.roleUser') }}</small
        ></span
      >
      <Button
        sm
        kind="bad"
        icon="logout"
        @click="logout"
        >{{ t('shell.logout') }}</Button
      >
    </section>
    <PageHead
      :title="t('settings.title')"
      :desc="desc"
      :add="
        tab === 'ai'
          ? {
              label: t('settings.d22.newKey'),
              icon: 'plus',
              disabled: ai?.full,
              testid: 'settings-new-key',
            }
          : null
      "
      @add="ai?.openNew()"
    >
      <template #desc
        ><span class="dk-only">{{ desc }}</span><span class="ph-only">{{ tabName }}</span></template
      >
    </PageHead>

    <div class="setl">
      <SectionNav
        :items="items"
        :current="tab"
        :label="t('settings.tabsLabel')"
      />
      <div class="setc">
        <GeneralTab v-if="tab === 'general'" />
        <div
          v-else-if="tab === 'theme'"
          class="setcol"
        >
          <section
            class="scard"
            data-testid="set-theme"
          >
            <div class="sch"><h2>{{ t('settings.d22.screen') }}</h2></div>
            <div class="fld">
              <span
                id="set-mode"
                class="lbl"
                >{{ t('settings.general.theme') }}</span
              >
              <ChoiceCards
                v-model="mode"
                :items="MODES"
                labelledby="set-mode"
                class="setmodes"
              />
              <span class="hint">{{ t('settings.d22.modeHint') }}</span>
            </div>
          </section>
        </div>
        <AiTab
          v-else-if="tab === 'ai'"
          ref="ai"
        />
        <SecurityTab v-else />
      </div>
    </div>
  </main>
</template>
