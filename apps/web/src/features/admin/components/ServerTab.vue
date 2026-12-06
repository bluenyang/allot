<script setup lang="ts">
import HelpButton from '../../../components/ui/HelpButton.vue'
import IconTile from '../../../components/ui/IconTile.vue'
import OpenLink from '../../../components/ui/OpenLink.vue'
import Pill from '../../../components/ui/Pill.vue'
import SoonButton from '../../../components/ui/SoonButton.vue'
import Switch from '../../../components/ui/Switch.vue'
import { t } from '../../../i18n'
</script>

<template>
  <div
    class="grid grid-cols-[repeat(auto-fit,_minmax(min(100%,_420px),_1fr))] items-start gap-5"
    data-testid="admin-server"
  >
    <section
      data-scard
      class="scard group/scard flex min-w-0 flex-col gap-2 overflow-visible rounded-card border border-line bg-card px-4 py-3.5 max-[760px]:p-3"
    >
      <div
        data-testid="sch"
        data-sch
        class="sch group/sch flex flex-wrap items-baseline justify-between gap-2"
      >
        <span class="flex flex-wrap items-center gap-2"
          ><IconTile
            icon="server"
            tone="none"
            size="sm" />
          <h2 class="m-0 text-15 font-bold">
            {{ t('admin.d22.server') }}<HelpButton :text="t('admin.d22.serverDesc')" /></h2></span
        ><Pill>{{ t('shell.soon') }}</Pill>
      </div>
      <span class="flex flex-wrap items-center gap-1.5"
        ><SoonButton sm>{{ t('admin.d22.changes') }}</SoonButton
        ><SoonButton
          sm
          icon="download"
          >{{ t('admin.d22.update') }}</SoonButton
        ></span
      >
    </section>
    <section
      data-scard
      class="scard group/scard flex min-w-0 flex-col gap-2 overflow-visible rounded-card border border-line bg-card px-4 py-3.5 max-[760px]:p-3"
    >
      <div
        data-testid="sch"
        data-sch
        class="sch group/sch flex flex-wrap items-baseline justify-between gap-2"
      >
        <span class="flex flex-wrap items-center gap-2"
          ><IconTile
            icon="layers"
            tone="none"
            size="sm" />
          <h2 class="m-0 text-15 font-bold">
            {{ t('admin.d22.backup') }}<HelpButton :text="t('admin.d22.backupDesc')" /></h2></span
        ><Pill>{{ t('shell.soon') }}</Pill>
      </div>
      <div
        class="setsrow flex flex-wrap items-center justify-between gap-x-3 gap-y-2 px-0 py-2.5 [.setsub_.setsrow+&]:border-t [.setsub_.setsrow+&]:border-t-line"
      >
        <span class="flex min-w-0 [flex:1_1_180px] flex-col gap-0.5"
          ><b
            class="flex flex-wrap items-center gap-1.5 text-14 font-semibold wrap-anywhere break-keep"
            >{{ t('admin.d22.autoBackup') }}</b
          ><small class="text-12 wrap-anywhere text-ink-3">{{ t('shell.soon') }}</small></span
        ><Switch
          :model-value="false"
          disabled
          :label="`${t('admin.d22.autoBackup')} · ${t('shell.soon')}`"
        />
      </div>
      <span class="flex flex-wrap items-center gap-1.5"
        ><SoonButton
          sm
          icon="download"
          >{{ t('admin.d22.backupNow') }}</SoonButton
        ><SoonButton
          sm
          icon="upload"
          >{{ t('admin.d22.restore') }}</SoonButton
        ></span
      >
    </section>
    <section
      data-scard
      class="scard group/scard flex min-w-0 flex-col gap-2 overflow-visible rounded-card border border-line bg-card px-4 py-3.5 max-[760px]:p-3"
    >
      <div
        data-testid="sch"
        data-sch
        class="sch group/sch flex flex-wrap items-baseline justify-between gap-2"
      >
        <span class="flex flex-wrap items-center gap-2"
          ><IconTile
            icon="shield"
            tone="none"
            size="sm" />
          <h2 class="m-0 text-15 font-bold">
            {{ t('admin.d22.security')
            }}<HelpButton :text="t('admin.d22.securityDesc')" /></h2></span
        ><OpenLink
          to="/settings/security"
          :name="t('admin.d22.mySecurity')"
        />
      </div>
      <div
        class="setsrow flex flex-wrap items-center justify-between gap-x-3 gap-y-2 px-0 py-2.5 [.setsub_.setsrow+&]:border-t [.setsub_.setsrow+&]:border-t-line"
      >
        <span class="flex min-w-0 [flex:1_1_180px] flex-col gap-0.5"
          ><b
            class="flex flex-wrap items-center gap-1.5 text-14 font-semibold wrap-anywhere break-keep"
            >{{ t('settings.d22.twoFactor') }}</b
          ><small class="text-12 wrap-anywhere text-ink-3">{{ t('shell.soon') }}</small></span
        ><Pill>{{ t('shell.soon') }}</Pill>
      </div>
    </section>
    <section
      data-scard
      class="scard group/scard flex min-w-0 flex-col gap-2 overflow-visible rounded-card border border-line bg-card px-4 py-3.5 max-[760px]:p-3"
    >
      <div
        data-testid="sch"
        data-sch
        class="sch group/sch flex flex-wrap items-baseline justify-between gap-2"
      >
        <span class="flex flex-wrap items-center gap-2"
          ><IconTile
            icon="file"
            tone="none"
            size="sm" />
          <h2 class="m-0 text-15 font-bold">
            {{ t('admin.d22.logs') }}<HelpButton :text="t('admin.d22.logsDesc')" /></h2></span
        ><Pill>{{ t('shell.soon') }}</Pill>
      </div>
      <span class="flex flex-wrap items-center gap-1.5"
        ><SoonButton
          sm
          icon="download"
          >{{ t('admin.d22.logsDownload') }}</SoonButton
        ></span
      >
    </section>
  </div>
</template>
