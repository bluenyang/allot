import { addYm, cardBillDate, needsHolidays, usagePeriod, ymd } from '@allot/core/calc'
import type { Card } from '@allot/core/data/types'
import { computed, ref, watch } from 'vue'

import { t } from '../../../i18n'
import { offDays } from '../../../lib/holidays-lazy'
import { monthChange } from '../../../lib/month'
import { localToday } from '../../../lib/now'
import { store } from '../../../lib/store'
import { useEditor } from '../../../lib/useEditor'

// State of CardEditor (spec 013 S-13, spec 018 S-2/S-4): the editor, the month-basis question and the fields' models.
export function useCardEditor(props: { initial: Card | null }, emit: (e: 'close') => void) {
  const blank = (): Card => ({
    id: '',
    name: '',
    last4: '',
    accountId: null,
    billingDay: null,
    usageFrom: null,
    note: '',
  })
  const check = (c: Card) => (!c.name.trim() ? t('accounts.cardEditor.needName') : null)
  const ed = useEditor('cards', blank, check)
  const edit = ed.item
  ed.open(props.initial ?? undefined)
  watch(edit, (v) => {
    if (!v) emit('close')
  })
  const isNew = !props.initial
  const title = props.initial
    ? t('accounts.cardEditor.editTitle')
    : t('accounts.cardEditor.addTitle')

  const ask = ref<{ before: string; after: string; run: () => Promise<unknown> } | null>(null)
  function askOr(
    cards: (id: string) => Parameters<typeof monthChange>[0]['cards'],
    run: () => Promise<unknown>,
  ) {
    const c = edit.value
    const change = c?.id ? monthChange({ cards: cards(c.id) }) : null
    if (change) ask.value = { ...change, run }
    else void run()
  }
  function saveAsked() {
    const problem = edit.value ? check(edit.value) : null
    if (problem) return (ed.error.value = problem)
    askOr((id) => store.cards.map((x) => (x.id === id ? edit.value! : x)), ed.save)
  }
  const askDel = ref(false)
  function removeAsked() {
    askDel.value = false
    askOr((id) => store.cards.filter((x) => x.id !== id), ed.remove)
  }
  async function confirmAsk() {
    const a = ask.value
    if (!a) return
    ask.value = null
    await a.run()
  }

  const last4 = computed({
    get: () => edit.value?.last4 ?? '',
    set: (v: string) => {
      edit.value!.last4 = v
    },
  })
  const note = computed({
    get: () => edit.value?.note ?? '',
    set: (v: string) => {
      edit.value!.note = v
    },
  })
  // '' in a drawn select is "none" (null); the days are their numbers' text
  const account = computed({
    get: () => edit.value?.accountId ?? '',
    set: (v: string) => {
      edit.value!.accountId = v || null
    },
  })
  const accountOpts = computed(() => [
    ['', t('accounts.cardEditor.accountNone')] as const,
    ...store.accounts.map((a) => [a.id, a.name] as const),
  ])
  const days = (none: string) => [
    ['', none] as const,
    ...Array.from(
      { length: 31 },
      (_, i) => [String(i + 1), t('accounts.cards.dayOf', { n: i + 1 })] as const,
    ),
  ]
  const day = computed({
    get: () => (edit.value?.billingDay != null ? String(edit.value.billingDay) : ''),
    set: (v: string) => {
      edit.value!.billingDay = v ? Number(v) : null
    },
  })
  const dayOpts = computed(() =>
    days(t('accounts.cardEditor.dayDefault', { n: store.settings.billingDay })),
  )
  const usage = computed({
    get: () => (edit.value?.usageFrom != null ? String(edit.value.usageFrom) : ''),
    set: (v: string) => {
      edit.value!.usageFrom = v ? Number(v) : null
    },
  })
  const usageOpts = computed(() => days(t('accounts.cardEditor.usageNone')))
  /** The usage period that holds today and the bill it goes to, with the days picked here (not saved yet). */
  const usageNow = computed(() => {
    const c = edit.value
    if (!c?.usageFrom) return ''
    const today = ymd(localToday())
    // the card's own usage period and bill, by dates: they do not follow the month basis (the calendar month only sets the holiday range)
    const ym = today.slice(0, 7)
    const off = needsHolidays(store.settings, store.schedules)
      ? (offDays(store.holidaySets, `${addYm(ym, -1)}-01`, `${addYm(ym, 4)}-01`) ??
        new Set<string>())
      : new Set<string>()
    const p = usagePeriod(today, c.usageFrom)
    const md = (d: string) => `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`
    return t('accounts.cardEditor.usageNow', {
      start: md(p.start),
      end: md(p.end),
      bill: md(cardBillDate(today, c, store.settings, off)),
    })
  })
  return {
    ed,
    edit,
    isNew,
    title,
    ask,
    askDel,
    saveAsked,
    removeAsked,
    confirmAsk,
    last4,
    note,
    account,
    accountOpts,
    day,
    dayOpts,
    usage,
    usageOpts,
    usageNow,
  }
}
