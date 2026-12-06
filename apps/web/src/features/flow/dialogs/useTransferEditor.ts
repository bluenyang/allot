import type { AccountTransfer, DayShift } from '@allot/core/data/types'
import { computed, ref, watch } from 'vue'

import type { IconName } from '../../../components/ui/icons'
import { t } from '../../../i18n'
import { knownIcon, transferDefault } from '../../../lib/icon-pick'
import { startsInPast, thisYm } from '../../../lib/month'
import { store } from '../../../lib/store'
import { useEditor } from '../../../lib/useEditor'

// State of TransferEditor (spec 019 S-8, S-9, S-24, W-7): the editor, the fields' models and the past-month line.
export function useTransferEditor(
  props: { initial: AccountTransfer | null; fromId?: string; toId?: string },
  emit: (e: 'close') => void,
) {
  const now = thisYm()
  const blank = (): AccountTransfer => ({
    id: '',
    name: '',
    fromAccountId: props.fromId ?? '',
    toAccountId: props.toId ?? '',
    amount: null as unknown as number,
    day: store.settings.transferDay,
    fromYm: now,
    stopYm: null,
    shift: 'none',
    note: '',
  })
  const check = (x: AccountTransfer) =>
    !x.name.trim()
      ? t('transfers.needName')
      : !x.fromAccountId || !x.toAccountId
        ? t('transfers.needAccounts')
        : x.fromAccountId === x.toAccountId
          ? t('transfers.sameAccount')
          : typeof x.amount !== 'number' || !(x.amount >= 1)
            ? t('transfers.needAmount')
            : !x.fromYm
              ? t('transfers.needFrom')
              : x.stopYm && x.stopYm <= x.fromYm
                ? t('transfers.stopEarly')
                : null
  const ed = useEditor('transfers', blank, check)
  const edit = ed.item
  ed.open(props.initial ?? undefined)
  watch(edit, (v) => {
    if (!v) emit('close')
  })
  const isNew = !props.initial
  const title = props.initial ? t('transfers.editTitle') : t('transfers.addTitle')

  const accountOpts = computed(() => [
    ['', t('transfers.pick')] as const,
    ...store.accounts.map((a) => [a.id, a.name] as const),
  ])
  const dayOpts = Array.from(
    { length: 31 },
    (_, i) => [String(i + 1), t('transfers.dayOf', { n: i + 1 })] as const,
  )
  const day = computed({
    get: () => String(edit.value!.day),
    set: (v: string) => {
      edit.value!.day = Number(v)
    },
  })
  const SHIFTS = computed(() =>
    (['before', 'none', 'after'] as const).map((id) => ({
      id,
      label: t(`settings.general.shiftShort.${id}`),
    })),
  )
  const shift = computed({
    get: (): DayShift => edit.value!.shift ?? 'none',
    set: (v: DayShift) => {
      edit.value!.shift = v
    },
  })
  const amount = computed({
    get: () => (typeof edit.value!.amount === 'number' ? edit.value!.amount : null),
    set: (v: number | null) => {
      edit.value!.amount = v as number
    },
  })
  // '' in the month field is "no end" (null)
  const stop = computed({
    get: () => edit.value?.stopYm ?? '',
    set: (v: string) => {
      edit.value!.stopYm = v || null
    },
  })
  const fromYm = computed({
    get: () => edit.value?.fromYm ?? '',
    set: (v: string) => {
      edit.value!.fromYm = v
    },
  })
  const note = computed({
    get: () => edit.value?.note ?? '',
    set: (v: string) => {
      edit.value!.note = v
    },
  })
  // S-24: null = the default, the icon of the account it goes to; a stored name the picker does not know is kept (S-22)
  const fallback = computed(() =>
    transferDefault(store.accounts.find((a) => a.id === edit.value?.toAccountId)),
  )
  const iconDef = computed(() => !knownIcon(edit.value?.icon))
  const icon = computed({
    get: (): IconName => knownIcon(edit.value?.icon) ?? fallback.value,
    set: (v: IconName) => {
      edit.value!.icon = v
    },
  })
  /**
   * rc2-10 item 11: a transfer saved with a start month before this month changes the past months' numbers — said in the
   * foot before saving (never refused). For an edit, only when something that moves money changed.
   */
  const MONEY_KEYS = [
    'fromAccountId',
    'toAccountId',
    'amount',
    'day',
    'fromYm',
    'stopYm',
    'shift',
  ] as const
  const pastWarn = computed(() => {
    const x = edit.value
    if (!x || !startsInPast(x.fromYm)) return ''
    const o = props.initial
    const v = (r: AccountTransfer, k: (typeof MONEY_KEYS)[number]) =>
      k === 'shift' ? (r.shift ?? 'none') : (r[k] ?? null)
    return !o || MONEY_KEYS.some((k) => v(x, k) !== v(o, k)) ? t('flow.pastWarn') : ''
  })

  // ---------- delete ----------
  const askDel = ref(false)
  async function confirmDelete() {
    askDel.value = false
    await ed.remove()
  }
  return {
    now,
    ed,
    edit,
    isNew,
    title,
    accountOpts,
    dayOpts,
    day,
    SHIFTS,
    shift,
    amount,
    stop,
    fromYm,
    note,
    iconDef,
    icon,
    pastWarn,
    askDel,
    confirmDelete,
  }
}
