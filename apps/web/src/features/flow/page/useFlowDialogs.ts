import type {
  Account,
  AccountTransfer,
  AllocationKind,
  AllocationTarget,
  Card as CardRow,
  OutgoCard,
  Phase,
} from '@allot/core/data/types'
import type { MfAccount } from '@allot/core/money-flow'
import { computed, ref } from 'vue'

import { saveItem, saveSettings, store } from '../../../lib/store'
import { showToast } from '../../../lib/toast'
import type { FlowNames } from './useFlowNames'

export type LinkFor = { kind: 'pay' } | { kind: 'card'; cardId: string }

/** The dialogs the screen opens (undefined = closed, null = a new one) and what opens them. */
export function useFlowDialogs(names: FlowNames) {
  const { targetOf, transferOf } = names
  const targetEdit = ref<{ initial: AllocationTarget | null; accountId?: string | null } | null>(
    null,
  )
  const phaseEdit = ref<{
    initial: Phase | null
    draft?: { from: string; amounts: Record<string, number> }
  } | null>(null)
  const splitOpen = ref(false)
  const adjusting = ref<AllocationTarget | null>(null)
  const calc = ref<{ kind: AllocationKind | 'leftover'; name: string; amount: number } | null>(null)
  const payOpen = ref(false)
  const accEdit = ref<Account | null | undefined>(undefined)
  const accView = ref<string | null>(null)
  /** spec 029 D-1: the account whose sheet opens with its balance editor (`/flow?account=<id>`), until the sheet opens it */
  const accBalance = ref<string | null>(null)
  const cardEdit = ref<CardRow | null | undefined>(undefined)
  const xferEdit = ref<{ initial: AccountTransfer | null; fromId?: string } | null>(null)
  const sendFrom = ref<string | null>(null)
  const outgoEdit = ref<{
    initial: OutgoCard | null
    source?: { accountId?: string; income?: string }
  } | null>(null)
  const changing = ref<{ kind: 'target' | 'transfer'; id: string } | null>(null)
  const pickFor = ref<string | null>(null)
  const linkOpen = ref(false)
  const cardPay = ref<string | null>(null)
  /** spec 027 R-4, D-4: what an account is being picked for — the account the salary comes into, or a card's paying
   *  account; `linkAfterNew` keeps it while the account editor makes a new one, which is then linked at once */
  const linkFor = ref<LinkFor | null>(null)
  const linkAfterNew = ref<LinkFor | null>(null)
  async function linkTo(link: LinkFor, accountId: string) {
    if (link.kind === 'pay') await saveSettings({ payAccountId: accountId })
    else {
      const c = store.cards.find((x) => x.id === link.cardId)
      if (c) await saveItem('cards', { ...c, accountId })
    }
  }
  function newAccountFor(link: LinkFor) {
    linkFor.value = null
    linkAfterNew.value = link
    accEdit.value = null
  }
  /** the account editor saved: a new account picked for something is linked to it now */
  function accountSaved(row: Account) {
    const link = linkAfterNew.value
    linkAfterNew.value = null
    if (link && !accEdit.value)
      void linkTo(link, row.id).catch((e: Error) => showToast(e.message, { error: true }))
  }
  const editTarget = (id: string | undefined) => {
    const x = targetOf(id)
    if (x) targetEdit.value = { initial: x }
  }
  const editTransfer = (id: string | undefined) => {
    const x = transferOf(id)
    if (x) xferEdit.value = { initial: x }
  }
  const editOutgo = (id: string | undefined) => {
    const c = store.outgoCards.find((x) => x.id === id)
    if (c) outgoEdit.value = { initial: c }
  }
  const sourceOfAccount = (a: MfAccount) =>
    a.accountId ? { accountId: a.accountId } : { income: 'salary' }
  function newAccount() {
    pickFor.value = null
    linkOpen.value = false
    accEdit.value = null
  }
  function viewCalc(tg: AllocationTarget | undefined, amount: number) {
    if (tg) calc.value = { kind: tg.kind, name: tg.name, amount }
  }
  const remainderTarget = computed(() => store.targets.find((x) => x.kind === 'remainder') ?? null)
  // ---------- 분배 고치기 (spec 022 R-4): one dialog with 이 달만 / 이 구간 / 새 구간 ----------
  const editOpen = ref<{ targetId: string | null } | null>(null)
  function newPhaseFrom(draft: { from: string; amounts: Record<string, number> }) {
    editOpen.value = null
    phaseEdit.value = { initial: null, draft }
  }
  function editTargetFrom(id: string) {
    editOpen.value = null
    editTarget(id)
  }
  return {
    targetEdit,
    phaseEdit,
    splitOpen,
    adjusting,
    calc,
    payOpen,
    accEdit,
    accView,
    accBalance,
    cardEdit,
    xferEdit,
    sendFrom,
    outgoEdit,
    changing,
    pickFor,
    linkOpen,
    cardPay,
    linkFor,
    linkAfterNew,
    linkTo,
    newAccountFor,
    accountSaved,
    editOpen,
    editTarget,
    editTransfer,
    editOutgo,
    sourceOfAccount,
    newAccount,
    viewCalc,
    remainderTarget,
    newPhaseFrom,
    editTargetFrom,
  }
}
export type FlowDialogs = ReturnType<typeof useFlowDialogs>
