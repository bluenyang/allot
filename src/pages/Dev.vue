<script setup lang="ts">
// 개발 (rebuilt in the design's look, 0.1.10): two tabs as before. 현재 데이터: the account's data as JSON (exportJson,
// the same lists /api/state answers, spec 001 V-11) with the JSON 복사 button in the head. 공통 부품: the shared parts
// with made-up amounts, now the kit's (the whole kit is on the gallery, /_kit). The schema lives in server/db/schema.ts
// and drizzle/; this page only shows the data.
import { computed, ref } from 'vue'

import EmptyState from '../components/ui/EmptyState.vue'
import InfoPanel from '../components/ui/InfoPanel.vue'
import ListRow from '../components/ui/ListRow.vue'
import { markOf } from '../components/ui/mark'
import Mark from '../components/ui/Mark.vue'
import { won } from '../components/ui/num'
import PageHead from '../components/ui/PageHead.vue'
import PanelSection from '../components/ui/PanelSection.vue'
import RatioBar from '../components/ui/RatioBar.vue'
import StatTile from '../components/ui/StatTile.vue'
import Tabs from '../components/ui/Tabs.vue'
import { mark } from '../components/ui/tone'
import { t } from '../i18n'
import { copyText } from '../lib/clipboard'
import { exportJson } from '../lib/store'
import { showToast } from '../lib/toast'

type Tab = 'json' | 'parts'
const tab = ref<Tab>('json')
const tabs = computed(() => [
  { id: 'json' as const, label: t('dev.tabData') },
  { id: 'parts' as const, label: t('dev.tabParts') },
])

const json = computed(() => exportJson())
async function copy() {
  if (await copyText(json.value)) showToast(t('dev.copied'))
  else showToast(t('dev.copyBlocked'), { error: true })
}

// the parts with made-up amounts (spec 019 S-6), so they can be seen next to each other
const parts = computed(() => [
  { label: t('dev.parts.living'), value: 900_000, color: mark('living') },
  { label: t('dev.parts.spend'), value: 300_000, color: mark('spend') },
  { label: t('dev.parts.saving'), value: 700_000, color: mark('saving') },
  { label: t('dev.parts.invest'), value: 500_000, color: mark('invest') },
  { label: t('dev.parts.rest'), value: 100_000, color: mark('rest') },
])
const marks = computed(() => [
  markOf(1_234_000, null),
  markOf(1_234_000, { amt: 1_234_000 }),
  markOf(0, null, { off: true }),
  markOf(0, null, { none: true }),
])
const picked = ref(false)
</script>

<template>
  <main
    class="main"
    data-testid="dev"
  >
    <PageHead
      :title="t('dev.title')"
      :add="tab === 'json' ? { label: t('dev.copyJson'), icon: 'copy' } : null"
      :secondary="tab === 'json' ? null : { label: t('dev.parts.gallery'), to: '/_kit' }"
      @add="copy"
    >
      <template #desc
        ><i18n-t
          keypath="dev.desc"
          tag="span"
          ><template #seed><code>pnpm db:seed</code></template
          ><template #schema><code>server/db/schema.ts</code></template></i18n-t
        ></template
      >
    </PageHead>
    <Tabs
      v-model="tab"
      :items="tabs"
      :label="t('dev.title')"
    />

    <section
      v-if="tab === 'json'"
      class="scard"
      :aria-label="t('dev.tabData')"
    >
      <pre class="devjson mono"><code>{{ json }}</code></pre>
    </section>

    <div
      v-else
      class="devparts"
    >
      <p class="hint">{{ t('dev.parts.lead') }}</p>
      <section class="scard">
        <h2>{{ t('dev.parts.kpi') }}</h2>
        <section
          class="stats"
          :aria-label="t('dev.parts.kpi')"
        >
          <StatTile
            tone="in"
            :label="t('dev.parts.in')"
            :value="won(3_200_000)"
          />
          <StatTile
            tone="out"
            :label="t('dev.parts.out')"
            :value="won(2_400_000)"
          />
          <StatTile
            tone="rest"
            :label="t('dev.parts.rest')"
            :value="won(-78_250)"
            :sub="t('dev.parts.restParts', { a: won(800_000), b: won(878_250) })"
            :warn="t('dev.parts.short')"
          />
        </section>
      </section>
      <section class="scard">
        <h2>{{ t('dev.parts.bar') }}</h2>
        <RatioBar
          :parts="parts"
          :label="t('dev.parts.bar')"
        />
      </section>
      <div class="pgrid">
        <div class="pmain">
          <section class="scard">
            <h2>{{ t('dev.parts.list') }}</h2>
            <div role="list">
              <ListRow
                icon="piggy"
                tone="saving"
                :name="t('dev.parts.rowName')"
                :sub="t('dev.parts.rowSub')"
                :amount="won(1_234_000)"
                :on="picked"
                :edit-label="t('dev.parts.tipEdit')"
                @pick="picked = !picked"
              />
            </div>
          </section>
          <section class="scard">
            <h2>{{ t('dev.parts.marks') }}</h2>
            <p class="devmarks">
              <Mark
                v-for="(m, i) in marks"
                :key="i"
                :mark="m"
                focusable
              />
            </p>
          </section>
          <section class="scard">
            <h2>{{ t('dev.parts.empty') }}</h2>
            <EmptyState :title="t('dev.parts.emptyText')" />
          </section>
        </div>
        <div class="paside">
          <InfoPanel
            :title="t('dev.parts.boxTitle')"
            :label="t('dev.parts.box')"
          >
            <PanelSection :title="t('dev.parts.boxSec')"
              ><span>{{ t('dev.parts.boxLine') }}</span></PanelSection
            >
          </InfoPanel>
        </div>
      </div>
    </div>
  </main>
</template>
