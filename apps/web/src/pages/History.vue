<script setup lang="ts">
import { ymd } from '@allot/core/calc'

// 변경 내역 (spec 005 S-3, spec 010 S-9, spec 013 S-18/S-22; spec 022 R-4: the design canvas's layout). One save = one change
// set, newest first: 언제 (the day with its weekday and the time, in the user's time zone) · 무엇 (what was done and to
// what, its area) · 바뀐 것 (the one before → after when there is one; else how much changed) · 누가 · 되돌리기, with a
// button that opens every changed field before and after. Filters: the area chips (the design's), a search over names
// and amounts, who (전체 / 직접 / AI 키), the item kind and the period; the period goes to the server (`since`/`until`), the
// others and the search work on the sets loaded so far (더 보기 loads more), and so does the CSV.
// A set is reverted like a commit, after the confirm dialog: the opposite change is saved as a new set (a revert can be
// reverted again). The server refuses when a row changed since (409) or a rule would break (400); the dialog shows the
// reason and stays open. On a phone: one card per set. The parts share their data through features/history.
import Button from '../components/ui/Button.vue'
import Note from '../components/ui/Note.vue'
import PageHead from '../components/ui/PageHead.vue'
import HistoryCards from '../features/history/components/HistoryCards.vue'
import HistoryFilters from '../features/history/components/HistoryFilters.vue'
import HistoryTable from '../features/history/components/HistoryTable.vue'
import RevertDialog from '../features/history/components/RevertDialog.vue'
import { provideHistoryPage } from '../features/history/context'
import { exportHistoryCsv } from '../features/history/exportCsv'
import { useHistoryData } from '../features/history/useHistoryData'
import { useHistoryFilters } from '../features/history/useHistoryFilters'
import { useHistoryText } from '../features/history/useHistoryText'
import { useRevert } from '../features/history/useRevert'
import { t } from '../i18n'
import { localToday } from '../lib/now'

const today = ymd(localToday())
const data = useHistoryData()
const { sets, busy, error, phone, load } = data
const text = useHistoryText(sets)
const filters = useHistoryFilters(sets, text.words)
const revert = useRevert(busy, load, text.summary)
provideHistoryPage({ today, data, filters, text, revert })

const exportCsv = () => exportHistoryCsv(filters.shown.value, text, today)
</script>

<template>
  <main
    class="history mx-auto my-0 flex w-full max-w-420 grow flex-col gap-4 px-6 pt-5 pb-10 max-[760px]:gap-3.5! max-[760px]:p-4!"
    data-testid="history"
  >
    <PageHead
      :title="t('history.title')"
      :help="t('history.headDesc')"
      :csv="{ label: t('history.csv'), testid: 'history-csv' }"
      :secondary="{ label: t('history.pendingLink'), to: '/pending' }"
      @csv="exportCsv"
    />
    <Note
      v-if="error"
      warn
      role="alert"
      >{{ error }}
      <Button
        sm
        kind="ghost"
        @click="error = ''"
        >{{ t('common.close') }}</Button
      ></Note
    >

    <HistoryFilters />

    <!-- desktop: the design's table -->
    <HistoryTable v-if="!phone" />
    <!-- phone: one card per set -->
    <HistoryCards v-else />

    <RevertDialog />
  </main>
</template>
