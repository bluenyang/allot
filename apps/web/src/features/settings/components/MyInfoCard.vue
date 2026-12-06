<script setup lang="ts">
import KvList from '../../../components/ui/KvList.vue'
import OpenLink from '../../../components/ui/OpenLink.vue'
import { t } from '../../../i18n'
import type { SecurityState } from '../useSecurityAccount'

defineProps<{ s: SecurityState }>()
</script>

<template>
  <section
    v-if="s.me"
    data-scard
    class="scard group/scard flex min-w-0 flex-col gap-2 overflow-visible rounded-card border border-line bg-card px-4 py-3.5 max-[760px]:p-3"
    data-testid="my-info"
  >
    <div
      data-testid="sch"
      data-sch
      class="sch group/sch flex flex-wrap items-baseline justify-between gap-2"
    >
      <h2 class="m-0 text-15 font-bold">{{ t('account.myInfo') }}</h2>
      <OpenLink
        v-if="s.me.role === 'admin'"
        to="/admin"
        :name="t('shell.pages.admin')"
      />
    </div>
    <KvList
      :items="[
        { k: t('login.email'), v: s.me.email },
        { k: t('account.name'), v: s.me.name },
        {
          k: t('account.role'),
          v: s.me.role === 'admin' ? t('shell.roleAdmin') : t('shell.roleUser'),
        },
      ]"
    />
  </section>
</template>
