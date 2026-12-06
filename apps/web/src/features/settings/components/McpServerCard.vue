<script setup lang="ts">
import { ref } from 'vue'

import CopyRow from '../../../components/ui/CopyRow.vue'
import HelpButton from '../../../components/ui/HelpButton.vue'
import Pill from '../../../components/ui/Pill.vue'
import Switch from '../../../components/ui/Switch.vue'
import { t } from '../../../i18n'
import { oldUrl, url } from '../mcpConfig'
// MCP 서버: this server's address with copy, what the tools can do. The on/off switch has no feature yet: 준비 중.
const mcpOn = ref(true)
</script>

<template>
  <section
    data-scard
    class="scard group/scard flex min-w-0 flex-col gap-2 overflow-visible rounded-card border border-line bg-card px-4 py-3.5 max-[760px]:p-3"
    data-testid="mcp-server"
  >
    <div
      data-testid="sch"
      data-sch
      class="sch group/sch flex flex-wrap items-baseline justify-between gap-2"
    >
      <span class="flex flex-wrap items-center gap-2"
        ><h2 class="m-0 text-15 font-bold">
          {{ t('settings.d22.mcpTitle')
          }}<HelpButton
            :text="
              [
                t('settings.d22.mcpDesc'),
                t('settingsAi.keyScope'),
                t('oauth.apps.keyPath', { old: oldUrl }),
              ].join('\n')
            "
          /></h2
      ></span>
      <span class="flex flex-wrap items-center gap-2"
        ><Pill>{{ t('shell.soon') }}</Pill
        ><Switch
          v-model="mcpOn"
          disabled
          :label="`${t('settings.d22.mcpSwitch')} · ${t('shell.soon')}`"
      /></span>
    </div>
    <div
      data-testid="field"
      data-fld
      class="group/fld flex min-w-0 flex-col gap-1.5"
    >
      <span
        data-testid="field-label"
        class="m-0 block text-12 font-semibold text-label"
        >{{ t('settings.d22.mcpUrl') }}</span
      ><CopyRow
        :value="url"
        :label="t('settings.d22.copyUrl')"
        :what="t('settingsAi.whatUrl')"
        data-testid="mcp-url"
      />
    </div>
    <span class="flex flex-wrap gap-2">
      <Pill
        tone="in"
        icon="check"
        >{{ t('settings.d22.toolRead') }}</Pill
      >
      <Pill
        tone="in"
        icon="check"
        >{{ t('settings.d22.toolPropose') }}</Pill
      >
      <Pill
        icon="info"
        :tip="t('settings.d22.toolApplyTip')"
        >{{ t('settings.d22.toolApply') }}</Pill
      >
    </span>
  </section>
</template>
