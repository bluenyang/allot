<script setup lang="ts">
import { ymLabel } from '@allot/core/calc'
import type { Notice, NoticeGroup } from '@allot/core/notices'
// 알림 (spec 013 S-20, spec 016, spec 022: drawn with the kit): what needs the user, from the state (src/lib/notices.ts):
// AI proposals and goal cards waiting, the next charges and rounds, 여유 short, a yearly limit near or over, a buffer
// short, a card bill short, an old balance record or none since a card bill (spec 029). A kind filter, 모두 읽음, and a read mark per notice that is kept on the account (src/lib/notice-store.ts, read
// again each time this opens: review rc.2-1 R1-1). Pressing a notice marks it read and goes to its page.
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'

import { t, type MessageKey } from '../../i18n'
import { fmtDate, fmtMoney } from '../../lib/display'
import { refreshMarks } from '../../lib/notice-marks'
import { isRead, markAllRead, markRead, notices, unread } from '../../lib/notice-store'
import Button from '../ui/Button.vue'
import Dialog from '../ui/Dialog.vue'
import type { IconName } from '../ui/icons'
import IconTile from '../ui/IconTile.vue'
import Seg from '../ui/Seg.vue'
import type { Tone } from '../ui/tone'

const emit = defineEmits<{ close: [] }>()
const router = useRouter()
onMounted(() => void refreshMarks())

const GROUPS = ['all', 'pending', 'pay', 'budget'] as const
const filter = ref<(typeof GROUPS)[number]>('all')
const items = computed(() =>
  GROUPS.map((g) => ({ id: g, label: t(`shell.noticeGroups.${g}` as MessageKey) })),
)
const shown = computed(() =>
  notices.value.filter((n) => filter.value === 'all' || n.group === filter.value),
)
const LOOK: Record<NoticeGroup, { icon: IconName; tone: Tone }> = {
  pending: { icon: 'clock', tone: 'warn' },
  pay: { icon: 'receipt', tone: 'spend' },
  budget: { icon: 'wallet', tone: 'rest' },
}

const dday = (n: number) => (n <= 0 ? t('shell.noticeToday') : t('shell.noticeDday', { n }))
function text(n: Notice): { title: string; body: string } {
  switch (n.kind) {
    case 'proposals':
      return {
        title: t('shell.notice.proposalsTitle', { n: n.count }),
        body: t('shell.notice.proposalsBody'),
      }
    case 'goals':
      return {
        title: t('shell.notice.goalsTitle', { n: n.count }),
        body: t('shell.notice.goalsBody'),
      }
    case 'maturities':
      return {
        title: t('shell.notice.maturitiesTitle', { n: n.count }),
        body: t('shell.notice.maturitiesBody'),
      }
    case 'charge':
      return {
        title: t('shell.notice.chargeTitle', { name: n.name, dday: dday(n.dday) }),
        body: t('shell.notice.chargeBody', { date: fmtDate(n.date), amount: fmtMoney(n.amount) }),
      }
    case 'round':
      return {
        title: t(n.how === 'buffer' ? 'shell.notice.refillTitle' : 'shell.notice.roundTitle', {
          name: n.name,
          round: n.round,
          of: n.of,
          dday: dday(n.dday),
        }),
        body: t('shell.notice.roundBody', { date: fmtDate(n.date), amount: fmtMoney(n.amount) }),
      }
    case 'remainderShort':
      return {
        title: t('shell.notice.remainderTitle', { month: ymLabel(n.month) }),
        body: t('shell.notice.remainderBody', { amount: fmtMoney(-n.remainder) }),
      }
    case 'yearLimit':
      return {
        title: n.over
          ? t('shell.notice.limitOverTitle', { name: n.name })
          : t('shell.notice.limitNearTitle', {
              name: n.name,
              pct: Math.floor((n.contribution / n.limit) * 100),
            }),
        body: t('shell.notice.limitBody', {
          year: n.year,
          contribution: fmtMoney(n.contribution),
          limit: fmtMoney(n.limit),
        }),
      }
    case 'bufferShort':
      return {
        title: t('shell.notice.bufferTitle', { name: n.name }),
        body: t('shell.notice.bufferBody', {
          buffer: fmtMoney(n.buffer),
          used: fmtMoney(n.used),
          left: fmtMoney(-n.left),
        }),
      }
    case 'billShort':
      return {
        title: t('shell.notice.billTitle', { name: n.name, date: fmtDate(n.date) }),
        body: t('shell.notice.billBody', {
          need: fmtMoney(n.need),
          have: fmtMoney(n.have),
          short: fmtMoney(n.need - n.have),
        }),
      }
    case 'balanceStale':
      return {
        title: t('shell.notice.staleTitle', { name: n.name, n: n.days }),
        body: t('shell.notice.staleBody', { date: fmtDate(n.lastDate) }),
      }
    case 'balanceAfterBill':
      return {
        title: t('shell.notice.afterBillTitle', { name: n.name, date: fmtDate(n.billDate) }),
        body: t('shell.notice.afterBillBody'),
      }
  }
}
function pick(n: Notice) {
  markRead(n.id)
  emit('close')
  void router.push(n.path)
}
</script>

<template>
  <Dialog
    :title="t('shell.notifications')"
    :width="480"
    @close="emit('close')"
  >
    <Seg
      v-model="filter"
      :items="items"
      :label="t('shell.noticeFilter')"
    />
    <p
      v-if="!shown.length"
      class="m-0 px-1 py-3 text-13 text-ink-3"
    >
      {{ t('shell.noticeEmpty') }}
    </p>
    <ul
      v-else
      class="m-0 -mx-2 flex max-h-[min(420px,50vh)] list-none flex-col overflow-y-auto p-0"
    >
      <li
        v-for="n in shown"
        :key="n.id"
      >
        <button
          type="button"
          :class="[
            'flex w-full cursor-pointer items-center gap-3 rounded-[8px] border-0 px-2 py-2 text-left text-ink [font:inherit] hover:bg-hover',
            isRead(n.id) ? 'bg-transparent' : 'bg-tile',
          ]"
          @click="pick(n)"
        >
          <IconTile
            :icon="LOOK[n.group].icon"
            :tone="LOOK[n.group].tone"
            size="sm"
          />
          <span class="flex min-w-0 flex-1 flex-col gap-0.5"
            ><b class="text-14">{{ text(n).title }}</b
            ><small class="text-12 text-ink-3">{{ text(n).body }}</small></span
          >
          <i
            v-if="!isRead(n.id)"
            class="size-2 flex-none rounded-full bg-warn"
            role="img"
            :aria-label="t('shell.noticeUnread')"
          />
        </button>
      </li>
    </ul>
    <template #foot>
      <span class="grow text-13 text-ink-3">{{ t('shell.noticeFoot') }}</span>
      <Button
        sm
        :disabled="!unread"
        @click="markAllRead"
        >{{ t('shell.noticeReadAll') }}</Button
      >
    </template>
  </Dialog>
</template>
