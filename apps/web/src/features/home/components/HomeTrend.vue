<script setup lang="ts">
import Card from '../../../components/ui/Card.vue'
import MiniBars from '../../../components/ui/MiniBars.vue'
import Note from '../../../components/ui/Note.vue'
import { t } from '../../../i18n'
import { signed } from '../homeUi'
import { useHomeCtx } from '../useHomeCtx'

const { trendBars, trendLabel, trendChange } = useHomeCtx()
</script>

<template>
  <Card
    :title="t('dashboard.trend')"
    :desc="t('dashboard.trendAux')"
    data-testid="home-trend"
  >
    <div
      data-sec
      class="group/sec flex flex-col gap-2 border-b border-b-pale px-3.5 py-2.5 [border-bottom:0]!"
    >
      <MiniBars
        :bars="trendBars"
        :label="trendLabel"
        width="100%"
        current="none-ink"
      />
      <Note v-if="trendChange"
        >{{
          trendChange.plan
            ? t('dashboard.trendNote', {
                date: trendChange.when,
                name: trendChange.name,
                plan: trendChange.plan,
              })
            : t('dashboard.trendNotePrice', {
                date: trendChange.when,
                name: trendChange.name,
              })
        }}
        ·
        <b class="tabular-nums"
          >{{ signed(trendChange.delta) }}{{ t('dashboard.perMonth') }}</b
        ></Note
      >
    </div>
  </Card>
</template>
