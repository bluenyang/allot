<script setup lang="ts">
import { computed } from 'vue'

import Button from '../../../components/ui/Button.vue'
import IconTile from '../../../components/ui/IconTile.vue'
import Note from '../../../components/ui/Note.vue'
import Pill from '../../../components/ui/Pill.vue'
import Switch from '../../../components/ui/Switch.vue'
import { t } from '../../../i18n'
import { TITLE, type OAuthSwitch, type Provider } from '../admin'
import { oauthPillOf, PROV_ICON, provPill, SIGNUP } from '../providerView'

const props = defineProps<{
  providers: readonly Provider[]
  oauth: OAuthSwitch | null
  busy: boolean
}>()
const emit = defineEmits<{ config: [provider: Provider] }>()
const oauthOn = defineModel<boolean>('oauthOn', { required: true })
const oauthPill = computed(() => oauthPillOf(props.oauth))
</script>

<template>
  <div class="grid grid-cols-[repeat(auto-fit,_minmax(min(100%,_420px),_1fr))] items-start gap-5">
    <section
      v-for="p in providers"
      :key="p.id"
      data-scard
      class="scard group/scard flex min-w-0 flex-col gap-2 overflow-visible rounded-card border border-line bg-card px-4 py-3.5 max-[760px]:p-3"
      :data-provider="p.id"
    >
      <div
        data-testid="sch"
        data-sch
        class="sch group/sch flex flex-wrap items-baseline justify-between gap-2"
      >
        <span class="flex flex-wrap items-center gap-2"
          ><IconTile
            :icon="PROV_ICON[p.id]"
            tone="none"
            size="sm"
          />
          <h2 class="m-0 text-15 font-bold">
            {{ TITLE(p.id)
            }}<span
              v-if="p.id === 'oidc' && p.values.name !== 'OIDC'"
              class="text-12 text-ink-3"
            >
              · {{ p.values.name }}</span
            >
          </h2></span
        ><Pill :tone="provPill(p).tone">{{ provPill(p).text }}</Pill>
      </div>
      <span class="text-12 text-ink-3">{{
        p.id === 'password'
          ? t('admin.pwPolicyHint')
          : t('admin.signupIs', { how: SIGNUP(p.values.signup) })
      }}</span>
      <Note
        v-if="p.problem"
        warn
        >{{ p.problem }}</Note
      >
      <span
        v-if="Object.values(p.source).includes('env')"
        class="text-12 text-ink-3"
        >{{ t('admin.someEnv') }}</span
      >
      <span
        ><Button
          sm
          icon="sliders"
          :aria-label="t('admin.configLabel', { name: TITLE(p.id) })"
          @click="emit('config', p)"
          >{{ t('admin.config') }}</Button
        ></span
      >
    </section>
  </div>
  <section
    v-if="oauth"
    data-scard
    class="scard group/scard flex min-w-0 flex-col gap-2 overflow-visible rounded-card border border-line bg-card px-4 py-3.5 max-[760px]:p-3"
    data-testid="admin-oauth"
  >
    <div
      data-testid="sch"
      data-sch
      class="sch group/sch flex flex-wrap items-baseline justify-between gap-2"
    >
      <h2 class="m-0 text-15 font-bold">{{ t('oauth.admin.title') }}</h2>
      <Pill
        v-if="oauthPill"
        :tone="oauthPill.tone"
        >{{ oauthPill.text }}</Pill
      >
    </div>
    <div
      class="setsrow flex flex-wrap items-center justify-between gap-x-3 gap-y-2 px-0 py-2.5 [.setsub_.setsrow+&]:border-t [.setsub_.setsrow+&]:border-t-line"
    >
      <span class="flex min-w-0 [flex:1_1_180px] flex-col gap-0.5"
        ><b
          class="flex flex-wrap items-center gap-1.5 text-14 font-semibold wrap-anywhere break-keep"
          >{{ t('oauth.admin.label') }}</b
        ><small class="text-12 wrap-anywhere text-ink-3">{{ t('oauth.admin.desc') }}</small></span
      >
      <Switch
        v-model="oauthOn"
        :label="t('oauth.admin.label')"
        :disabled="oauth.locked || busy"
      />
    </div>
    <Note
      v-if="!oauth.possible"
      warn
      >{{ t('oauth.admin.impossible') }}</Note
    >
    <span
      v-if="oauth.locked"
      class="text-12 text-ink-3"
      >{{ t('admin.envLocked', { env: 'ALLOT_OAUTH_ENABLED' }) }}</span
    >
  </section>
</template>
