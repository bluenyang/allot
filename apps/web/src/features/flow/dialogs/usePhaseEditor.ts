import { modeOf, monthMoney, phaseAt, sendKind, splitOf } from '@allot/core/calc'
import type { AllocationKind, BudgetGroup, Phase } from '@allot/core/data/types'
import { computed, ref, watch } from 'vue'

import { mark } from '../../../components/ui/tone'
import { t } from '../../../i18n'
import { fmtMoney } from '../../../lib/display'
import { barName } from '../../../lib/flow-look'
import { homeBar, homeFigures } from '../../../lib/home'
import { thisYm } from '../../../lib/month'
import { store } from '../../../lib/store'
import { useEditor } from '../../../lib/useEditor'

// State of PhaseEditor (spec 010–019, S-17): the editor, the amounts shown, the first month's preview.
export function usePhaseEditor(
  props: {
    initial: Phase | null
    ym: string
    draft?: { from: string; amounts: Record<string, number> }
  },
  emit: (e: 'close') => void,
) {
  const YM = /^\d{4}-(0[1-9]|1[0-2])$/
  const ed = useEditor(
    'phases',
    (): Phase => ({ id: '', label: '', name: '', from: props.ym, to: null, amounts: {}, note: '' }),
    (p) => {
      // An emptied amount field means 0, as the number field did.
      for (const k of Object.keys(p.amounts)) if (typeof p.amounts[k] !== 'number') p.amounts[k] = 0
      return !p.name.trim()
        ? t('payroll.needPhaseName')
        : !YM.test(p.from)
          ? t('payroll.needStart')
          : p.to !== null && (!YM.test(p.to) || p.to < p.from)
            ? t('payroll.endAfterStart')
            : null
    },
  )
  const edit = ed.item
  ed.open(props.initial ?? undefined)
  if (edit.value && !props.initial && props.draft) {
    edit.value.from = props.draft.from
    edit.value.amounts = { ...props.draft.amounts }
  }
  watch(edit, (v) => {
    if (!v) emit('close')
  })
  const isNew = !props.initial
  const title = props.initial ? t('payroll.editPhase') : t('payroll.addPhase')
  const now = thisYm()

  const note = computed({
    get: () => edit.value!.note ?? '',
    set: (v: string) => {
      edit.value!.note = v
    },
  })
  // the month field gives '' for "no end"; the API wants null (the start month: '' is sent as typed and the check answers)
  const to = computed({
    get: () => edit.value!.to ?? '',
    set: (v: string) => {
      edit.value!.to = v || null
    },
  })

  // ---------- the amounts ----------
  const isGroup = (k: AllocationKind): k is BudgetGroup => k === 'saving' || k === 'invest'
  // a target in the 고정 mode takes a phase amount, whatever its label (S-25, S-26); one in the 나가는 만큼 mode has none to set
  const amountTargets = computed(() =>
    store.targets.filter(
      (x) =>
        (sendKind(x) && modeOf(x) === 'amount') ||
        (isGroup(x.kind) && splitOf(x.kind, store.settings) === 'ratio'),
    ),
  )
  const itemSumTargets = computed(() =>
    store.targets.filter((x) => isGroup(x.kind) && splitOf(x.kind, store.settings) === 'amount'),
  )
  const amountOf = (id: string) => (edit.value!.amounts[id] ?? 0) as number | null
  // an emptied field holds null until the save, which makes it 0 (the validate step above)
  const setAmount = (id: string, v: number | null) => {
    edit.value!.amounts[id] = v as number
  }

  // S-17: the editor opens the targets with an amount in that phase (a new phase: in the phase of the month looked at);
  // the others wait behind '+ 이 구간에 넣기'
  const base: Pick<Phase, 'amounts'> | null =
    props.initial ??
    (props.draft ? { amounts: props.draft.amounts } : phaseAt(store.phases, props.ym))
  const shownIds = ref<Set<string>>(
    new Set(
      amountTargets.value.filter((tg) => (base?.amounts[tg.id] ?? 0) !== 0).map((tg) => tg.id),
    ),
  )
  const addOpen = ref(false)
  const shown = computed(() => amountTargets.value.filter((tg) => shownIds.value.has(tg.id)))
  const hidden = computed(() => amountTargets.value.filter((tg) => !shownIds.value.has(tg.id)))
  function showTarget(id: string) {
    shownIds.value = new Set([...shownIds.value, id])
    if (!hidden.value.length) addOpen.value = false
  }

  const MENUS: Record<
    BudgetGroup,
    { key: 'payroll.menuSaving' | 'payroll.menuInvest'; to: string }
  > = {
    saving: { key: 'payroll.menuSaving', to: '/saving' },
    invest: { key: 'payroll.menuInvest', to: '/invest' },
  }
  const menuOf = (k: AllocationKind) =>
    isGroup(k) ? { label: t(MENUS[k].key), to: MENUS[k].to } : null

  // ---------- the preview of the first month ----------
  // The same month's spendings as the real distribution: the preview differs only by the draft phase (the only phase).
  // The bar is in the four amounts' colours (보냄 · 빠짐 · 여유, as on 현황), the labels inside 보냄 in its tooltip.
  const preview = computed(() => {
    const p = edit.value
    if (!p) return null
    const ymP = YM.test(p.from) ? p.from : now
    const draft: Phase = {
      ...p,
      from: '0000-01',
      to: null,
      amounts: Object.fromEntries(Object.entries(p.amounts).map(([k, v]) => [k, Number(v) || 0])),
    }
    const m = monthMoney({ ...store, phases: [draft] }, ymP)
    const f = homeFigures(m)
    const tip = homeBar(m)
      .filter((x) => x.key !== 'spend' && x.key !== 'rest')
      .map((x) => `${barName(x.key)} ${fmtMoney(x.value)}`)
      .join('\n')
    const parts = [
      { label: t('dashboard.home.kpi.send'), value: f.send, color: mark('out'), tip },
      { label: t('dashboard.home.kpi.out'), value: f.out, color: mark('spend') },
      { label: t('dashboard.home.kpi.rest'), value: Math.max(f.rest, 0), color: mark('rest') },
    ].filter((x) => x.value > 0)
    const d = m.dist
    const rt = store.targets.find((x) => x.kind === 'remainder')
    const line = rt
      ? `${rt.name} ${fmtMoney(d.remainder)}`
      : `${d.remainder < 0 ? t('payroll.leftoverShort') : t('payroll.leftoverName')} ${fmtMoney(Math.abs(d.remainder))}`
    return { ym: ymP, parts, line }
  })

  // ---------- delete ----------
  const askDel = ref(false)
  async function confirmDelete() {
    askDel.value = false
    await ed.remove()
  }
  return {
    ed,
    edit,
    isNew,
    title,
    now,
    note,
    to,
    amountTargets,
    itemSumTargets,
    amountOf,
    setAmount,
    addOpen,
    shown,
    hidden,
    showTarget,
    menuOf,
    preview,
    askDel,
    confirmDelete,
  }
}
