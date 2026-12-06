<script setup lang="ts">
import Button from '../../../components/ui/Button.vue'
import HelpButton from '../../../components/ui/HelpButton.vue'
import IconTile from '../../../components/ui/IconTile.vue'
import { t } from '../../../i18n'
import type { SecurityState } from '../useSecurityAccount'

defineProps<{ s: SecurityState }>()
</script>

<template>
  <section
    data-scard
    class="scard group/scard flex min-w-0 flex-col gap-2 overflow-visible rounded-card border border-line bg-card px-4 py-3.5 max-[760px]:p-3"
    data-testid="my-methods"
  >
    <div
      data-testid="sch"
      data-sch
      class="sch group/sch flex flex-wrap items-baseline justify-between gap-2"
    >
      <h2 class="m-0 text-15 font-bold">
        {{ t('account.methods') }}<HelpButton :text="t('account.lede')" />
      </h2>
    </div>
    <ul class="m-0 flex list-none flex-col p-0">
      <li
        class="flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-t-line px-0 py-3"
        v-for="a in s.linked"
        :key="a.id"
      >
        <IconTile
          icon="shield"
          tone="none"
        />
        <span class="flex min-w-0 [flex:1_1_180px] flex-col gap-0.5"
          ><b
            class="flex flex-wrap items-center gap-1.5 text-14 font-semibold wrap-anywhere break-keep"
            >{{ s.nameOf(a.providerId) }}</b
          ><small class="text-12 wrap-anywhere text-ink-3 tabular-nums">{{
            t('account.since', { date: s.fmt(a.createdAt) })
          }}</small></span
        >
        <Button
          sm
          :disabled="s.busy || s.linked.length <= 1"
          @click="s.askUnlink(a)"
          >{{ t('account.unlink') }}</Button
        >
      </li>
    </ul>
    <span
      v-if="s.linkable().length"
      class="flex flex-wrap items-center gap-1.5"
    >
      <Button
        v-for="m in s.linkable()"
        :key="m.id"
        sm
        icon="link"
        :disabled="s.busy"
        @click="s.link(m.id)"
        >{{ t('account.link', { name: m.name }) }}</Button
      >
    </span>
  </section>
</template>
