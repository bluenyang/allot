<script setup lang="ts">
import CodeBox from '../../../components/ui/CodeBox.vue'
import HelpButton from '../../../components/ui/HelpButton.vue'
import Seg from '../../../components/ui/Seg.vue'
import { t } from '../../../i18n'
import { useAppConfig } from '../mcpConfig'
const { cfg, CFGS, cfgText } = useAppConfig()
</script>

<template>
  <section
    data-scard
    class="scard group/scard flex min-w-0 flex-col gap-2 overflow-visible rounded-card border border-line bg-card px-4 py-3.5 max-[760px]:p-3"
    data-testid="app-config"
  >
    <div
      data-testid="sch"
      data-sch
      class="sch group/sch flex flex-wrap items-baseline justify-between gap-2"
    >
      <h2 class="m-0 text-15 font-bold">
        {{ t('settings.d22.cfgTitle')
        }}<HelpButton
          :text="cfg === 'oauth' ? t('settings.d22.cfgOauth') : t('settings.d22.cfgKey')"
        />
      </h2>
      <Seg
        v-model="cfg"
        :items="CFGS"
        :label="t('settings.d22.cfgHow')"
      />
    </div>
    <CodeBox
      :value="cfgText"
      :label="t('settings.d22.copyCfg')"
      :what="t('settings.d22.cfgWhat')"
      :failed="t('settingsAi.copyFailed')"
    />
  </section>
</template>
