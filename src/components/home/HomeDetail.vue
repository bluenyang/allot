<script setup lang="ts">
// 현황's info box when a KPI tile is chosen (spec 019 S-13; canvas NextHome `sel` inc / send / out / rest): what makes
// the number, shown only — every change goes to its page (수입, 돈의 흐름, 지출). On a phone the same body sits in the
// bottom sheet, whose own title replaces the head (`sheet`).
import { computed, toRef } from 'vue'
import Icon from '../Icon.vue'
import IconButton from '../ui/IconButton.vue'
import Marker from '../ui/Marker.vue'
import { ink, soft, type Tone } from '../ui/tone'
import { store } from '../../lib/store'
import { fmtMoney } from '../../lib/display'
import { monthShort } from '../../lib/format'
import { roundSuffix } from '../../lib/labels'
import { t } from '../../i18n'
import { flowTo, mdShort, signed, useHome } from './useHome'

export type HomeSel = 'inc' | 'send' | 'out' | 'rest'
const props = defineProps<{ sel: HomeSel; ym: string; sheet?: boolean }>()
defineEmits<{ close: []; salary: [] }>()

const h = useHome(toRef(props, 'ym'))
const fig = h.fig

const HEAD: Record<HomeSel, { icon: string; tone: Tone }> = {
  inc: { icon: 'in', tone: 'in' }, send: { icon: 'out', tone: 'out' }, out: { icon: 'receipt', tone: 'spend' }, rest: { icon: 'wallet', tone: 'rest' },
}
const head = computed(() => ({
  ...HEAD[props.sel],
  title: t(`dashboard.home.box.${props.sel}Title`),
  hint: props.sel === 'inc' ? h.basis.value.text
    : props.sel === 'send' ? t('dashboard.home.box.sendHint', { date: mdShort(h.dates.value.transfer.date) })
    : t(`dashboard.home.box.${props.sel}Hint`),
}))

/** The income lines: expected, received and the difference, with the state; then the other incomes of the month. */
const inRows = computed(() => h.income.value.rows.map((r) => {
  const item = r.key === 'salary' ? null : store.incomes.find((i) => i.id === r.key)
  const dated = store.incomeReceipts.filter((x) => x.ym === props.ym && x.itemId === (item ? item.id : null) && x.date).map((x) => x.date!).sort().at(-1)
  return {
    key: r.key, expected: r.expected, received: r.received, diff: r.diff,
    name: r.name ?? t('dashboard.home.salary'),
    when: item?.cycle === 'yearly' && item.month ? t('dashboard.home.yearlyOn', { month: monthShort(item.month), day: r.day }) : t('dashboard.home.monthlyOn', { day: r.day }),
    state: r.received === null ? t('dashboard.home.waiting') : dated ? t('dashboard.home.gotOn', { date: mdShort(dated) }) : t('dashboard.home.got'),
  }
}))
/** The month's spendings taken off 여유 (salary account and cards) that no target sends (rc2-11 item 1), each round once. */
const outRows = computed(() => h.outs.value.map((o) => ({
  key: `${o.spending.id}-${o.round.no}-${o.kind}`, name: o.spending.name, amount: o.amount,
  sub: [roundSuffix(o.spending, o.round) || t('dashboard.spendOne'), mdShort(o.round.date)].join(' · '),
})))
/** The subscriptions paid from the pay account that no target sends (spec 019 S-31): off 여유 too (its transfers are 보냄). */
const payOutRows = computed(() => h.payOuts.value.map((o, i) => ({ key: `po-${o.kind}-${o.id}-${i}`, name: o.name, amount: o.amount, sub: t('dashboard.home.payOutSub', { date: mdShort(o.date) }) })))
</script>

<template>
  <div class="hdet" :data-sel="sel">
    <div v-if="!sheet" class="hd-h">
      <span class="tile" :style="{ background: soft(head.tone), color: ink(head.tone) }" aria-hidden="true"><Icon :name="head.icon" :size="20" /></span>
      <div class="hd-t"><h2>{{ head.title }}</h2><p class="hint">{{ head.hint }}</p></div>
      <IconButton icon="k-x" :label="t('common.close')" @click="$emit('close')" />
    </div>
    <p v-else class="hint hd-sub">{{ head.hint }}</p>

    <!-- 들어온 돈 -->
    <template v-if="sel === 'inc'">
      <section class="sec">
        <div class="sh"><h3>{{ t('dashboard.home.box.received') }}</h3><RouterLink to="/income" class="slink">{{ t('dashboard.home.manageIncome') }}</RouterLink></div>
        <b class="num big" :style="{ color: ink('in') }">{{ fmtMoney(h.income.value.total) }}</b>
        <p class="hint num">{{ t('dashboard.home.expected', { amount: fmtMoney(h.income.value.expected) }) }} · {{ h.income.value.diff === 0 ? t('dashboard.home.kpi.asExpected') : t('dashboard.home.vsExpected', { amount: signed(h.income.value.diff) }) }}</p>
      </section>
      <section class="sec">
        <table class="mtbl">
          <thead><tr><th scope="col">{{ t('dashboard.home.colItem') }}</th><th scope="col" class="r">{{ t('dashboard.home.colExpected') }}</th><th scope="col" class="r">{{ t('dashboard.home.colReceived') }}</th></tr></thead>
          <tbody>
            <tr v-for="r in inRows" :key="r.key">
              <td><div class="c1"><b class="nm">{{ r.name }}</b><small class="hint">{{ r.when }} · {{ r.state }}</small><Marker :state="r.received === null ? 'est' : 'ok'" :name="r.name" :tip="r.received === null ? t('dashboard.home.markEst') : t('dashboard.home.markGot')" /></div></td>
              <td class="r num muted">{{ fmtMoney(r.expected) }}</td>
              <td class="r num"><b>{{ r.received === null ? '—' : fmtMoney(r.received) }}</b><small v-if="r.received !== null && r.diff !== 0" class="d" :style="{ color: ink(r.diff > 0 ? 'in' : 'warn') }">{{ signed(r.diff) }}</small></td>
            </tr>
            <tr v-for="x in h.income.value.extras" :key="x.id">
              <td><div class="c1"><b class="nm">{{ x.name }}</b><small class="hint">{{ mdShort(x.date) }} · {{ t('dashboard.home.extraIncome') }}</small></div></td>
              <td class="r num muted">—</td>
              <td class="r num"><b>{{ fmtMoney(x.amount) }}</b></td>
            </tr>
            <tr class="sum"><td>{{ t('dashboard.total') }}</td><td class="r num">{{ fmtMoney(h.income.value.expected) }}</td><td class="r num">{{ fmtMoney(h.income.value.total) }}</td></tr>
          </tbody>
        </table>
        <p v-if="h.laterIn.value" class="hint">{{ h.laterIn.value }}</p>
      </section>
      <div class="foot">
        <RouterLink class="btn sm" to="/income"><Icon name="k-plus" :size="16" />{{ t('dashboard.home.writeExtra') }}</RouterLink>
        <span class="sp"></span>
        <!-- spec 020 R-5: the salary's actual-amount dialog (the page holds it); with several receipts the income page's list -->
        <button class="btn sm" :class="{ pri: h.salary.value.received === null }" type="button" data-testid="home-salary" @click="$emit('salary')"><Icon name="doc" :size="16" />{{ t('dashboard.home.writeSalary') }}</button>
      </div>
    </template>

    <!-- 보내는 돈 -->
    <template v-else-if="sel === 'send'">
      <section class="sec">
        <b class="num big" :style="{ color: ink('out') }">{{ fmtMoney(fig.send) }}</b>
        <RouterLink v-for="o in h.sends.value" :key="o.key" class="drow" :to="o.to">
          <span class="tile sm" :style="{ background: soft(o.tone), color: ink(o.tone) }" aria-hidden="true"><Icon :name="o.icon" :size="17" /></span>
          <span class="dn"><b class="nm">{{ o.name }}</b><small class="hint">{{ o.sub }}</small></span>
          <b class="num amt">{{ fmtMoney(o.amount) }}</b>
        </RouterLink>
        <p v-if="!h.sends.value.length" class="hint">{{ t('dashboard.home.noOut') }}</p>
      </section>
      <div class="foot">
        <span class="hint grow">{{ t('dashboard.home.box.sendFoot') }}</span>
        <RouterLink class="btn sm" :to="flowTo(ym)"><Icon name="swap" :size="16" />{{ t('dashboard.home.box.flow') }}</RouterLink>
      </div>
    </template>

    <!-- 이 달 지출 -->
    <template v-else-if="sel === 'out'">
      <section class="sec">
        <b class="num big" :style="{ color: ink('spend') }">{{ fmtMoney(fig.out) }}</b>
        <RouterLink v-for="o in outRows" :key="o.key" class="drow" to="/spend/general">
          <span class="tile sm" :style="{ background: soft('spend'), color: ink('spend') }" aria-hidden="true"><Icon name="receipt" :size="17" /></span>
          <span class="dn"><b class="nm">{{ o.name }}</b><small class="hint">{{ o.sub }}</small></span>
          <Marker state="est" :name="o.name" :tip="t('dashboard.home.markEst')" />
          <b class="num amt">{{ fmtMoney(o.amount) }}</b>
        </RouterLink>
        <RouterLink v-for="o in payOutRows" :key="o.key" class="drow" to="/flow" data-testid="payout-row">
          <span class="tile sm" :style="{ background: soft('spend'), color: ink('spend') }" aria-hidden="true"><Icon name="swap" :size="17" /></span>
          <span class="dn"><b class="nm">{{ o.name }}</b><small class="hint">{{ o.sub }}</small></span>
          <Marker state="est" :name="o.name" :tip="t('dashboard.home.markEst')" />
          <b class="num amt">{{ fmtMoney(o.amount) }}</b>
        </RouterLink>
        <p v-if="!outRows.length && !payOutRows.length" class="hint">{{ t('dashboard.home.box.noSpend') }}</p>
      </section>
      <div class="foot">
        <span class="hint grow">{{ fig.subsSpend > 0 ? t('dashboard.home.box.outFootSubs', { amount: fmtMoney(fig.subsSpend) }) : t('dashboard.home.box.outFoot') }}</span>
        <RouterLink class="btn sm" to="/spend/general"><Icon name="doc" :size="16" />{{ t('dashboard.home.box.spend') }}</RouterLink>
      </div>
    </template>

    <!-- 여유 -->
    <template v-else>
      <section class="sec">
        <b class="num big" :style="{ color: ink(fig.short ? 'warn' : 'rest') }" data-testid="box-rest">{{ fmtMoney(fig.rest) }}</b>
        <p class="hint num">{{ t('dashboard.home.kpi.left', { amount: fmtMoney(fig.left) }) }} · {{ t('dashboard.home.kpi.spent', { amount: fig.out ? `−${fmtMoney(fig.out)}` : fmtMoney(0) }) }}</p>
        <p v-if="h.why.value" class="why" :class="{ bad: fig.short }">{{ h.why.value }}</p>
      </section>
      <section class="sec" :aria-label="t('dashboard.home.placeLabel')">
        <div class="sh"><h3>{{ t('dashboard.home.box.placeTitle') }}</h3></div>
        <div v-for="x in h.places.value" :key="x.key" class="drow">
          <span class="tile sm" :style="{ background: soft(fig.short ? 'warn' : 'rest'), color: ink(fig.short ? 'warn' : 'rest') }" aria-hidden="true"><Icon :name="fig.short ? 'alert' : 'wallet'" :size="17" /></span>
          <span class="dn"><b class="nm">{{ x.name }}</b><small class="hint">{{ x.sub }}</small></span>
          <b class="num amt">{{ fmtMoney(x.amount) }}</b>
        </div>
      </section>
      <div class="foot">
        <span class="sp"></span>
        <RouterLink class="btn sm" :to="flowTo(ym)"><Icon name="pencil" :size="16" />{{ t('dashboard.home.editSplit') }}</RouterLink>
      </div>
    </template>
  </div>
</template>

<style scoped>
.hdet{display:flex;flex-direction:column;min-width:0}
.hd-h{display:flex;align-items:flex-start;gap:12px;padding:14px 12px 12px 16px;border-bottom:1px solid var(--border)}
.hd-t{flex:1;min-width:0}
.hd-t h2{margin:0;font-size:16px;font-weight:700}
.hd-t .hint,.hd-sub{margin:2px 0 0}
.hd-sub{padding:0 12px 8px}
.tile{flex:none;width:36px;height:36px;border-radius:8px;display:grid;place-items:center}
.tile.sm{width:32px;height:32px}
.big{font-size:24px;font-weight:800;letter-spacing:-.02em;line-height:1.2;white-space:nowrap}
.sec p{margin:0}
.slink{font-size:12px;font-weight:600;color:var(--primary-text);text-decoration:none}
.slink:hover{text-decoration:underline}
.drow{display:flex;align-items:center;gap:10px;min-height:48px;color:var(--text);text-decoration:none;border-radius:var(--r-ctl)}
a.drow:hover{background:var(--surface-2)}
.dn{flex:1;min-width:0;display:flex;flex-direction:column}
.nm{font-size:14px;font-weight:600;color:var(--muted);overflow-wrap:anywhere}
.dn small{overflow-wrap:anywhere}
.amt{flex:none;white-space:nowrap;font-size:15px;font-weight:800}
.mtbl{width:100%;border-collapse:collapse;font-size:13px}
.mtbl th{font-size:12px;font-weight:600;color:var(--subtle);text-align:left;padding:4px 0;border-bottom:1px solid var(--divider)}
.mtbl td{padding:8px 0;border-bottom:1px solid var(--divider);vertical-align:top}
.mtbl .c1{display:flex;flex-direction:column;gap:2px;align-items:flex-start}
.mtbl .r{text-align:right;white-space:nowrap;padding-left:8px}
.mtbl td.r b{display:block}
.mtbl .d{font-size:11px;font-weight:600}
.mtbl .muted{color:var(--muted)}
.mtbl tr.sum td{font-weight:700;border-bottom:0}
.why{font-size:12px;color:var(--muted)}
.why.bad{color:var(--warn-text)}
.foot{display:flex;flex-wrap:wrap;align-items:center;gap:8px;padding:12px 16px}
.foot .sp,.grow{flex:1;min-width:0}
.foot .hint{margin:0}
</style>

<style>
/* in the phone's bottom sheet (Sheet.vue styles every link of its body as a menu row): the box's links stay links and buttons */
.shd .sh-b .hdet a.slink{display:inline;width:auto;min-height:0;padding:0;font-size:12px;color:var(--primary-text)}
.shd .sh-b .hdet a.drow{min-height:48px;padding:0;gap:10px;font-size:14px}
.shd .sh-b .hdet a.btn{display:inline-flex;width:auto;min-height:0;height:30px;padding:0 10px;gap:6px;font-size:12px;border:1px solid var(--border);border-radius:var(--r-ctl);background:var(--surface);color:var(--muted)}
.shd .sh-b .hdet a.btn.pri{background:var(--primary);border-color:var(--primary);color:var(--primary-ink)}
.shd .sh-b .hdet a.btn.pri:hover{background:var(--primary-hover)}
.shd .sh-b .hdet .sec .sh{align-items:center}
</style>
