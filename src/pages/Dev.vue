<script setup lang="ts">
import { manLegend } from '../lib/format'
import { t } from '../i18n'
import PageHeader from '../components/PageHeader.vue'
import { computed, ref } from 'vue'
import SubTabs from '../components/SubTabs.vue'
import { exportJson } from '../lib/store'
import KpiRow from '../components/ui/KpiRow.vue'
import KpiTile from '../components/ui/KpiTile.vue'
import RatioBar from '../components/ui/RatioBar.vue'
import ListRow from '../components/ui/ListRow.vue'
import InfoBox from '../components/ui/InfoBox.vue'
import InfoSection from '../components/ui/InfoSection.vue'
import Marker from '../components/ui/Marker.vue'
import EmptyState from '../components/ui/EmptyState.vue'
import IconButton from '../components/ui/IconButton.vue'

// The schema lives in server/db/schema.ts and drizzle/; this tab only shows the data.
const tab = ref('json')
const tabs = computed(() => [{ id: 'json', label: t('dev.tabData'), icon: 'dev' }, { id: 'parts', label: t('dev.tabParts'), icon: 'k-layers' }])
// The shared parts of spec 019 S-6 with made-up amounts, so they can be seen and checked before the screens use them.
const won = (n: number) => `₩${n.toLocaleString('en-US')}`
const parts = computed(() => [
  { label: t('dev.parts.living'), value: 900_000, tone: 'living' as const },
  { label: t('dev.parts.spend'), value: 300_000, tone: 'spend' as const },
  { label: t('dev.parts.saving'), value: 700_000, tone: 'saving' as const },
  { label: t('dev.parts.invest'), value: 500_000, tone: 'invest' as const },
  { label: t('dev.parts.rest'), value: 100_000, tone: 'rest' as const },
].map((p) => ({ ...p, amount: manLegend(p.value) })))
const picked = ref(false)

const json = computed(() => exportJson())
const copied = ref('')
async function copy() {
  try {
    await navigator.clipboard.writeText(json.value)
    copied.value = t('dev.copied')
  } catch {
    copied.value = t('dev.copyBlocked')
  }
}
</script>

<template>
  <section>
    <PageHeader :title="t('dev.title')">
      <template #desc><i18n-t keypath="dev.desc" tag="span"><template #seed><code>pnpm db:seed</code></template><template #schema><code>server/db/schema.ts</code></template></i18n-t></template>
    </PageHeader>
    <SubTabs v-model="tab" :tabs="tabs" />
    <template v-if="tab === 'json'">
    <div class="btns" style="margin:0 0 12px">
      <button class="btn pri" type="button" @click="copy">{{ t('dev.copyJson') }}</button>
      <span class="small muted" role="status">{{ copied }}</span>
    </div>
    <pre style="max-height:480px"><code>{{ json }}</code></pre>
    </template>
    <div v-else class="parts">
      <p class="muted">{{ t('dev.parts.lead') }}</p>
      <h2>{{ t('dev.parts.kpi') }}</h2>
      <KpiRow :n="3" :label="t('dev.parts.kpi')">
        <KpiTile icon="in" :label="t('dev.parts.in')" :amount="won(3_200_000)" tone="in" />
        <KpiTile icon="send" :label="t('dev.parts.out')" :amount="won(2_400_000)" tone="out" />
        <KpiTile icon="k-check" :label="t('dev.parts.rest')" :amount="`−${won(78_250)}`" tone="rest" bad :parts="[t('dev.parts.restParts', { a: won(800_000), b: won(878_250) })]" />
      </KpiRow>
      <h2>{{ t('dev.parts.bar') }}</h2>
      <RatioBar :parts="parts" :label="t('dev.parts.bar')" />
      <h2>{{ t('dev.parts.list') }}</h2>
      <div class="card">
        <ListRow :name="t('dev.parts.rowName')" :sub="t('dev.parts.rowSub')" :amount="won(1_234_000)" tone="saving" icon="piggy" :on="picked" @pick="picked = !picked">
          <template #actions><IconButton icon="pencil" size="sm" variant="pri" :label="t('dev.parts.tipEdit')" /></template>
        </ListRow>
      </div>
      <div class="pbox">
        <div>
          <h2>{{ t('dev.parts.marks') }}</h2>
          <p class="mks"><Marker state="est" :tip="t('dev.parts.estTip')" /><Marker state="ok" /><Marker state="off" /><Marker state="none" /></p>
          <h2>{{ t('dev.parts.empty') }}</h2>
          <div class="card"><EmptyState icon="k-list" :text="t('dev.parts.emptyText')" /></div>
        </div>
        <InfoBox :title="t('dev.parts.boxTitle')">
          <InfoSection :title="t('dev.parts.boxSec')"><span>{{ t('dev.parts.boxLine') }}</span></InfoSection>
        </InfoBox>
      </div>
    </div>
  </section>
</template>

<style scoped>
.parts{display:flex;flex-direction:column;gap:12px}
.parts h2{margin:8px 0 0;font-size:15px;font-weight:600}
.parts p{margin:0}
.pbox{display:flex;gap:20px;align-items:flex-start;flex-wrap:wrap}
.pbox > div{flex:1 1 320px;display:flex;flex-direction:column;gap:12px}
.mks{display:flex;gap:12px;align-items:center}
</style>
