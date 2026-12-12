<script setup lang="ts">
import Button from '../../../components/ui/Button.vue'
import CapList from '../../../components/ui/CapList.vue'
import LedgerRow from '../../../components/ui/LedgerRow.vue'
import OpenLink from '../../../components/ui/OpenLink.vue'
import RowActions from '../../../components/ui/RowActions.vue'
import { t } from '../../../i18n'
import { vEll } from '../../../lib/ell'
import { monthShort } from '../../../lib/format'
import { payName } from '../homePays'
import { useHomeCtx } from '../useHomeCtx'

const { todos, soon, payMark, openPay, schedRows, bare } = useHomeCtx()
</script>

<template>
  <aside
    data-paside
    class="flex min-w-0 [flex:0_0_340px] flex-col gap-4"
    :aria-label="t('dashboard.home.box.label')"
    data-box=""
  >
    <section
      data-scard
      class="group/scard flex min-w-0 flex-col gap-2 overflow-visible rounded-card border border-line bg-card px-4 py-3.5 max-[760px]:p-3"
      data-testid="home-todo"
    >
      <h2 class="m-0 text-15 font-bold">
        {{ t('dashboard.home.todo.title') }}
        <span
          v-if="todos.length"
          class="text-13 font-semibold text-warn-ink tabular-nums"
          >{{ todos.length }}</span
        >
      </h2>
      <div
        v-for="x in todos"
        :key="x.key"
        class="flex items-center gap-2.5 rounded-[10px] bg-soft p-2.5"
        :data-todo="x.key"
      >
        <span
          data-testid="nm"
          data-nm
          class="group/nm flex min-w-0 flex-1 flex-col gap-0.5"
          ><b
            class="block max-w-full min-w-0 overflow-hidden text-14 font-semibold text-ellipsis whitespace-nowrap"
            v-ell
            >{{ x.title }}</b
          ><small
            class="block max-w-full min-w-0 overflow-hidden text-12 text-ellipsis whitespace-nowrap text-ink-3"
            v-ell
            >{{ x.reason }}</small
          ></span
        >
        <Button
          sm
          :kind="x.key === 'salary' ? 'pri' : undefined"
          :aria-label="`${x.title} ${x.btn}`"
          @click="x.go()"
          >{{ x.btn }}</Button
        >
      </div>
      <span
        v-if="!todos.length"
        class="text-12 text-ink-3"
        >{{ t('dashboard.home.todo.none') }}</span
      >
    </section>
    <section
      data-scard
      class="group/scard flex min-w-0 flex-col gap-2 overflow-visible rounded-card border border-line bg-card px-4 py-3.5 max-[760px]:p-3"
      data-testid="home-soon"
    >
      <div
        data-testid="sch"
        data-sch
        class="group/sch flex flex-wrap items-baseline justify-between gap-2"
      >
        <h2 class="m-0 text-15 font-bold">
          {{ t('dashboard.home.soon') }}
          <span class="text-12 font-normal text-ink-3">{{ t('dashboard.home.soonAux') }}</span>
        </h2>
        <OpenLink
          to="/spend/subs"
          :name="t('dashboard.home.soon')"
        />
      </div>
      <div>
        <LedgerRow
          v-for="p in soon"
          :key="p.key"
          :name="payName(p)"
          :sub="`${monthShort(p.date.getMonth() + 1)} ${p.date.getDate()} · D-${p.dday}`"
          :chip="{
            text: payMark(p).label,
            dashed: payMark(p).cls !== 'ok',
            tone: payMark(p).cls === 'ok' ? 'in' : 'none',
          }"
          :amount="payMark(p).main"
          tone="spend"
        >
          <RowActions
            v-if="p.kind !== 'bufferPay'"
            :items="[
              {
                icon: 'receipt',
                label: `${payName(p)} ${payMark(p).cls === 'ok' ? t('kit.actEdit') : t('kit.actAdd')}`,
                tip: payMark(p).cls === 'ok' ? t('kit.actEdit') : t('kit.actAdd'),
                onClick: () => openPay(p),
              },
            ]"
          />
        </LedgerRow>
      </div>
      <span
        v-if="!soon.length"
        class="text-12 text-ink-3"
        >{{ t('dashboard.home.noSoon') }}</span
      >
    </section>
    <section
      data-scard
      class="group/scard flex min-w-0 flex-col gap-2 overflow-visible rounded-card border border-line bg-card px-4 py-3.5 max-[760px]:p-3"
      data-testid="home-events"
    >
      <CapList
        :rows="schedRows"
        :max="3"
        :key-of="(e) => e.key"
        :title="t('dashboard.upcomingEvents')"
        more-to="/events"
        :more-label="bare(t('dashboard.home.eventsLink'))"
      >
        <template #default="{ row: e }"
          ><LedgerRow
            :block="e.block"
            :name="e.name"
            :sub="e.note"
        /></template>
      </CapList>
    </section>
  </aside>
</template>
