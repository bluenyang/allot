<script setup lang="ts">
import type { Preferences } from '@allot/core/data/types'
// 설정 (spec 007 S-12, spec 010 S-11; spec 022 R-4: the design's layout). The head, then the section menu (a list in a
// card beside the content on a desktop, a row that scrolls on a phone) and the section shown. The sections are the
// addresses they were (/settings/general|theme|ai|security), and 알림 (/settings/notify, spec 029 R-2: the balance record
// notice); the design's 데이터 has no feature yet and is in the menu, 준비 중. 테마 keeps only light · dark · system (spec 022 R-2: colours, corners and density are fixed by the
// design; their saved values stay in the database). On a phone the page opens with the account card (name, e-mail,
// role, sign out), as before.
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'

import AiTab from '../components/settings/AiTab.vue'
import GeneralTab from '../components/settings/GeneralTab.vue'
import NotifyTab from '../components/settings/NotifyTab.vue'
import SecurityTab from '../components/settings/SecurityTab.vue'
import Button from '../components/ui/Button.vue'
import ChoiceCards from '../components/ui/ChoiceCards.vue'
import HelpButton from '../components/ui/HelpButton.vue'
import PageHead from '../components/ui/PageHead.vue'
import SectionNav, { type SectionItem } from '../components/ui/SectionNav.vue'
import { t } from '../i18n'
import { api } from '../lib/api'
import { authClient } from '../lib/auth-client'
import { inPreferencesQueue } from '../lib/preferences-queue'
import { savePreferences, sessionScope, store } from '../lib/store'
import { showToast } from '../lib/toast'

const props = defineProps<{ sub?: string }>()
const TABS = ['general', 'theme', 'ai', 'security', 'notify'] as const
type Tab = (typeof TABS)[number]
const tab = computed<Tab>(() => (TABS.includes(props.sub as Tab) ? (props.sub as Tab) : 'general'))
const ICONS = {
  general: 'sliders',
  theme: 'sun',
  notify: 'bell',
  ai: 'link',
  security: 'shield',
} as const
const items = computed<SectionItem[]>(() => [
  ...TABS.map((id) => ({
    id,
    label: t(`settings.tabs.${id}`),
    icon: ICONS[id],
    to: `/settings/${id}`,
  })),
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
    // after any earlier preferences save, on the preferences as they are then (src/lib/preferences-queue.ts)
    inPreferencesQueue(() => savePreferences({ ...store.preferences, themeMode: m }))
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
    class="settings mx-auto my-0 flex w-full max-w-420 grow flex-col gap-4 px-6 pt-5 pb-10 max-[760px]:gap-3.5! max-[760px]:p-4!"
    data-testid="settings"
  >
    <section
      v-if="me"
      data-scard
      class="group/scard hidden min-w-0 flex-row items-center gap-3 overflow-visible rounded-card border border-line bg-card px-4 py-3.5 max-[760px]:flex! max-[760px]:p-3"
      :aria-label="t('settings.myAccount')"
    >
      <span
        class="grid h-10 w-10 flex-none place-items-center rounded-[12px] bg-brand-soft font-bold text-brand"
        aria-hidden="true"
        >{{ (me.name || me.email).slice(0, 1) }}</span
      >
      <span class="flex min-w-0 [flex:1_1_180px] flex-col gap-0.5"
        ><b
          class="flex flex-wrap items-center gap-1.5 text-14 font-semibold wrap-anywhere break-keep"
          >{{ me.name || me.email }}</b
        ><small class="text-12 wrap-anywhere text-ink-3"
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
        ><span class="max-[760px]:hidden!">{{ desc }}</span
        ><span class="hidden max-[760px]:flex!">{{ tabName }}</span></template
      >
    </PageHead>

    <div class="flex flex-wrap items-start gap-5 max-[760px]:gap-3.5">
      <SectionNav
        :items="items"
        :current="tab"
        :label="t('settings.tabsLabel')"
      />
      <div class="max-w-225 min-w-0 [flex:999_1_600px] max-[760px]:[flex-basis:100%]">
        <GeneralTab v-if="tab === 'general'" />
        <div
          v-else-if="tab === 'theme'"
          class="flex flex-col gap-4"
        >
          <section
            data-scard
            class="group/scard flex min-w-0 flex-col gap-2 overflow-visible rounded-card border border-line bg-card px-4 py-3.5 max-[760px]:p-3"
            data-testid="set-theme"
          >
            <div
              data-testid="sch"
              data-sch
              class="group/sch flex flex-wrap items-baseline justify-between gap-2"
            >
              <h2 class="m-0 text-15 font-bold">{{ t('settings.d22.screen') }}</h2>
            </div>
            <div
              data-testid="field"
              data-fld
              class="group/fld flex min-w-0 flex-col gap-1.5"
            >
              <span
                data-testid="field-label"
                id="set-mode"
                class="m-0 block text-12 font-semibold text-label"
                >{{ t('settings.general.theme') }}<HelpButton :text="t('settings.d22.modeHint')"
              /></span>
              <ChoiceCards
                v-model="mode"
                :items="MODES"
                labelledby="set-mode"
              />
            </div>
          </section>
        </div>
        <NotifyTab v-else-if="tab === 'notify'" />
        <AiTab
          v-else-if="tab === 'ai'"
          ref="ai"
        />
        <SecurityTab v-else />
      </div>
    </div>
  </main>
</template>
