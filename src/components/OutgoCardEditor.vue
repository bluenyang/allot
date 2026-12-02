<script setup lang="ts">
// 지출 카드 추가·수정 (spec 019 S-35, W-20; the user's model 2026-12-01): a bundle of what goes out, attached to the card it
// was opened from — an account card, the pay card or an income card (its source, shown, not changed here). Kind
// 정기지출 (subscriptions, living items) or 일반지출 (spendings, credit cards): the items as check boxes — one already in
// another outgo card cannot be ticked and says which card holds it, one paid from another account cannot be ticked and
// says which (the user's two rules; the API refuses them too). 예적금: one account, the card shows what goes into it.
// Name and icon. EditSheet + useEditor; the API's message is shown.
import { computed, watch } from 'vue'
import { t } from '../i18n'
import EditSheet from './EditSheet.vue'
import Seg from './Seg.vue'
import Select from './Select.vue'
import IconPicker from './ui/IconPicker.vue'
import { useEditor } from '../lib/useEditor'
import { store } from '../lib/store'
import { fmtMoney } from '../lib/display'
import { OUTGO_ICON, accName } from '../lib/flow-look'
import type { OutgoCard, OutgoItemType } from '../data/types'

const props = defineProps<{ initial: OutgoCard | null; source?: { accountId?: string; income?: string } }>()
const emit = defineEmits<{ close: [] }>()

const blank = (): OutgoCard => ({
  id: '', kind: 'regular', name: '', icon: null, items: [],
  sourceAccountId: props.source?.accountId ?? null, sourceIncome: props.source?.accountId ? null : props.source?.income ?? 'salary', depositAccountId: null,
})
const check = (x: OutgoCard) => (!x.name.trim() ? t('flow.ocEd.needName') : x.kind === 'deposit' && !x.depositAccountId ? t('flow.ocEd.needAccount') : null)
const { item: edit, error, busy, open, close, save: saveEdit, remove } = useEditor('outgoCards', blank, check)
open(props.initial ?? undefined)
watch(edit, (v) => { if (!v) emit('close') })
const title = props.initial ? t('flow.ocEd.edit') : t('flow.ocEd.add')

const KINDS = computed(() => (['regular', 'general', 'deposit'] as const).map((id) => ({ id, label: t(`flow.oc.kind.${id}`) })))
const iconModel = computed({ get: () => edit.value?.icon ?? null, set: (v: string | null) => { edit.value!.icon = v } })
/** where the card hangs (shown): the account, or the income ('salary' = 월급) */
const sourceText = computed(() => {
  const x = edit.value
  if (!x) return ''
  if (x.sourceAccountId) return accName(x.sourceAccountId)
  if (!x.sourceIncome || x.sourceIncome === 'salary') return t('flow.salary')
  return store.incomes.find((i) => i.id === x.sourceIncome)?.name ?? '—'
})
/** the account the card leaves (its source; an income card's is the account the salary comes into) */
const sourceAccount = computed(() => edit.value?.sourceAccountId ?? store.settings.payAccountId ?? null)
const cardAccount = (cardId: string | null | undefined) => (cardId ? store.cards.find((c) => c.id === cardId)?.accountId ?? null : null)

interface Row { type: OutgoItemType; id: string; name: string; sub: string; why: string }
const GROUPS: Record<'regular' | 'general', OutgoItemType[]> = { regular: ['subscription', 'living'], general: ['spending', 'card'] }
/** the rows of one item type, each with why it cannot be ticked ('' = it can) */
function rowsOf(type: OutgoItemType): Row[] {
  const x = edit.value
  const holder = (id: string) => store.outgoCards.find((c) => c.id !== x?.id && c.kind !== 'deposit' && c.items.some((i) => i.type === type && i.id === id))
  const why = (id: string, own: string | null) => {
    const h = holder(id)
    if (h) return t('flow.ocEd.taken', { card: h.name })
    if (own && own !== sourceAccount.value) return t('flow.ocEd.account', { account: accName(own) })
    return ''
  }
  if (type === 'subscription') return store.subscriptions.map((s) => {
    const own = s.cardId ? cardAccount(s.cardId) : s.accountId ?? null
    return { type, id: s.id, name: s.name, sub: s.cardId ? (store.cards.find((c) => c.id === s.cardId)?.name ?? '') : s.accountId ? accName(s.accountId) : '', why: why(s.id, own) }
  })
  if (type === 'living') return store.livingItems.map((l) => ({ type, id: l.id, name: l.name, sub: fmtMoney(l.amount), why: why(l.id, null) }))
  // a cancelled spending is shown while the card holds it (so it is never sent unseen, rc2-15c)
  if (type === 'spending') return store.spendings.filter((s) => !s.cancelled || x?.items.some((i) => i.type === type && i.id === s.id)).map((s) => {
    const own = s.payBy === 'card' ? cardAccount(s.cardId) : null
    return { type, id: s.id, name: s.name, sub: fmtMoney(s.amount), why: why(s.id, own) }
  })
  return store.cards.map((c) => ({ type, id: c.id, name: c.name, sub: c.accountId ? accName(c.accountId) : '', why: why(c.id, c.accountId ?? null) }))
}
const groups = computed(() => (edit.value && edit.value.kind !== 'deposit' ? GROUPS[edit.value.kind].map((type) => ({ type, rows: rowsOf(type) })) : []))
const ticked = (r: Row) => !!edit.value?.items.some((i) => i.type === r.type && i.id === r.id)
function toggle(r: Row) {
  const x = edit.value
  if (!x || r.why) return
  x.items = ticked(r) ? x.items.filter((i) => !(i.type === r.type && i.id === r.id)) : [...x.items, { type: r.type, id: r.id }]
}
/**
 * rc2-15c (review rc2-r10 F-3): the dialog sends only the items it shows — those of the kind's item types that still exist
 * (an item deleted since, or one of the other kind's types after the kind changed, is not sent); a deposit card has none.
 */
function save() {
  const x = edit.value
  if (x) {
    const shown = new Set(groups.value.flatMap((g) => g.rows.map((r) => `${r.type}:${r.id}`)))
    x.items = x.items.filter((i) => shown.has(`${i.type}:${i.id}`))
  }
  return saveEdit()
}
const depositOpts = computed(() => [{ value: '', label: t('flow.ocEd.pick') }, ...store.accounts.map((a) => ({ value: a.id, label: a.name }))])
const depositModel = computed({ get: () => edit.value?.depositAccountId ?? '', set: (v: string) => { edit.value!.depositAccountId = v || null } })
const fallback = computed(() => OUTGO_ICON[edit.value?.kind ?? 'regular'])
</script>

<template>
  <EditSheet
    v-if="edit" :title="title" :desc="t('flow.ocEd.desc')" :error="error" :busy="busy"
    :can-delete="!!edit.id" :delete-name="edit.name" @save="save" @cancel="close" @delete="remove"
  >
    <div class="g2">
      <div class="field">
        <label for="oc-name">{{ t('flow.ocEd.name') }} <span class="star" aria-hidden="true">*</span></label>
        <input id="oc-name" v-model="edit.name" class="in" autocomplete="off" maxlength="60">
      </div>
      <IconPicker id="oc-icon" v-model="iconModel" :fallback="fallback" />
    </div>
    <div class="g2">
      <div class="field">
        <span id="oc-kind-l" class="lbl">{{ t('flow.ocEd.kind') }}</span>
        <Seg :options="KINDS" :model-value="edit.kind" labelledby="oc-kind-l" data-testid="outgo-kind" @update:model-value="edit.kind = $event" />
      </div>
      <div class="field">
        <span class="lbl">{{ t('flow.ocEd.source') }}</span>
        <div class="ro" data-testid="outgo-source"><b>{{ sourceText }}</b></div>
      </div>
    </div>
    <div v-if="edit.kind === 'deposit'" class="field">
      <label for="oc-dep">{{ t('flow.ocEd.deposit') }} <span class="star" aria-hidden="true">*</span></label>
      <Select id="oc-dep" v-model="depositModel" :options="depositOpts" />
      <span class="hint">{{ t('flow.ocEd.depositHint') }}</span>
    </div>
    <div v-else class="field">
      <span class="lbl">{{ t('flow.ocEd.items') }}</span>
      <span class="hint">{{ t('flow.ocEd.itemsHint') }}</span>
      <div v-for="g in groups" :key="g.type" class="grp" role="group" :aria-label="t(`flow.ocEd.group.${g.type}`)" :data-group="g.type">
        <span class="gl">{{ t(`flow.ocEd.group.${g.type}`) }}</span>
        <p v-if="!g.rows.length" class="hint">{{ t('flow.ocEd.noItems') }}</p>
        <button v-for="r in g.rows" :key="r.id" class="chk" type="button" role="checkbox" :aria-checked="ticked(r) ? 'true' : 'false'" :aria-disabled="r.why ? 'true' : undefined" :disabled="!!r.why"
          data-testid="outgo-item-pick" :data-name="r.name" @click="toggle(r)">
          <span class="box" aria-hidden="true"><svg v-if="ticked(r)" viewBox="0 0 16 16" width="14" height="14"><path d="M3 8.5l3 3 7-7" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" /></svg></span>
          <span class="cn"><b>{{ r.name }}</b><small v-if="r.why || r.sub">{{ r.why || r.sub }}</small></span>
        </button>
      </div>
    </div>
  </EditSheet>
</template>

<style scoped>
.lbl{font-size:12px;font-weight:600;color:var(--text-2)}
.hint{font-size:12px;color:var(--subtle);margin:0}
.ro{display:flex;align-items:center;height:44px;padding:0 12px;border:1px solid var(--border);border-radius:var(--r-ctl);background:var(--surface-2);font-size:14px;min-width:0}
.ro b{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.grp{display:flex;flex-direction:column;gap:6px;margin-top:6px}
.gl{font-size:12px;font-weight:700;color:var(--muted)}
.chk{display:flex;align-items:center;gap:10px;min-height:44px;padding:6px 12px;border:1px solid var(--border);border-radius:6px;background:var(--surface);color:var(--text);font:inherit;text-align:left;cursor:pointer}
.chk:hover:not(:disabled){border-color:var(--primary)}
.chk:disabled{cursor:not-allowed;background:var(--surface-2);color:var(--muted)}
.chk[aria-checked="true"]{border-color:var(--primary-text)}
.box{flex:none;width:20px;height:20px;border:2px solid var(--border-strong);border-radius:5px;display:grid;place-items:center;color:#fff}
.chk[aria-checked="true"] .box{background:var(--primary);border-color:var(--primary)}
.cn{flex:1;min-width:0;display:flex;flex-direction:column}
.cn b{font-size:14px;font-weight:600;overflow-wrap:anywhere}
.cn small{font-size:12px;color:var(--subtle);overflow-wrap:anywhere}
.chk:disabled .cn small{color:var(--warn-text)}
</style>
