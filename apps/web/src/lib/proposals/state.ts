// The proposals the screens share: loading, deciding and undoing, and the lists they show.
import { reactive } from 'vue'

import { t, type MessageKey } from '../../i18n'
import { ApiError, api } from '../api'
import { loadState, store } from '../store'
import { showToast } from '../toast'
import { HANDLED_PAGE, type Proposal, type Status } from './types'
import { summary } from './words'

// What the screens hold here belongs to the signed-in account. `resetProposals` (called when the session
// changes: sign-out, another account) empties it, and `epoch` lets an answer that arrives after that be
// dropped instead of filling the next account's screen.
let epoch = 0

/** What the screens share. `decided` holds the proposals the user decided on this screen session: their cards stay, with an undo for an applied one. */
export const proposals = reactive({
  waiting: [] as Proposal[],
  handled: [] as Proposal[],
  moreHandled: false,
  loaded: false,
  busy: '',
  error: '',
  decided: {} as Record<string, 'applied' | 'rejected' | 'reverted'>,
  /** The proposals decided on this screen session, as the server confirmed them (its answer, then the list when it has them): kept apart from the paged history, which may not reach them. */
  kept: {} as Record<string, Proposal>,
})

export function resetProposals() {
  epoch++
  proposals.waiting = []
  proposals.handled = []
  proposals.moreHandled = false
  proposals.loaded = false
  proposals.busy = ''
  proposals.error = ''
  proposals.decided = {}
  proposals.kept = {}
}

/** Every waiting proposal (at most 20 can wait), and so the number for the badge: this list is never cut short. */
export async function loadWaiting() {
  const e = epoch
  const list = await api<Proposal[]>('GET', '/api/proposals?status=pending')
  if (e !== epoch) return
  proposals.waiting = list
  store.pendingProposals = list.length
}

/** The handled ones, a page at a time, newest first. */
export async function loadHandled(more = false) {
  const last = more ? proposals.handled.at(-1) : undefined
  const after = last
    ? `&before=${encodeURIComponent(last.createdAt)}&beforeId=${encodeURIComponent(last.id)}`
    : ''
  const e = epoch
  const page = await api<Proposal[]>(
    'GET',
    `/api/proposals?status=handled&limit=${HANDLED_PAGE}${after}`,
  )
  if (e !== epoch) return
  proposals.handled = more ? [...proposals.handled, ...page] : page
  proposals.moreHandled = page.length === HANDLED_PAGE
}

export async function loadProposals() {
  const at = epoch
  try {
    await Promise.all([loadWaiting(), loadHandled()])
    if (at === epoch) proposals.loaded = true
  } catch (e) {
    if (at === epoch) proposals.error = e instanceof ApiError ? e.message : t('pending.loadFailed')
  }
}

export async function moreProposals() {
  const at = epoch
  try {
    await loadHandled(true)
  } catch (e) {
    if (at === epoch) proposals.error = e instanceof ApiError ? e.message : t('pending.loadFailed')
  }
}

/** The proposal's title: the AI's own note, or else what it changes. */
export const proposalTitle = (p: Proposal) => p.note?.trim() || summary(p)

export async function decide(p: Proposal, what: 'apply' | 'reject') {
  const at = epoch
  proposals.busy = p.id
  proposals.error = ''
  const name = proposalTitle(p)
  try {
    // The apply answer carries the change set the proposal made; undo needs it before any list is reloaded.
    const done = await api<{ changeSet: string | null } | undefined>(
      'POST',
      `/api/proposals/${p.id}/${what}`,
    )
    if (at !== epoch) return // another account is on this screen now
    const changeSetId = what === 'apply' ? (done?.changeSet ?? null) : null
    proposals.decided[p.id] = what === 'apply' ? 'applied' : 'rejected'
    proposals.kept[p.id] = {
      ...p,
      status: what === 'apply' ? 'applied' : 'rejected',
      changeSetId,
      decidedAt: new Date().toISOString(),
      decidedBy: 'user',
    }
    if (what === 'apply') {
      await loadState() // the screens show what the server holds now
      if (at !== epoch) return
      showToast(
        t('pending.appliedToast', { title: name }),
        changeSetId
          ? {
              actionLabel: t('pending.undo'),
              onAction: () => {
                void undo(p.id)
              },
            }
          : {},
      )
    } else showToast(t('pending.rejectedToast', { title: name }))
  } catch (e) {
    if (at === epoch) proposals.error = e instanceof ApiError ? e.message : t('pending.failed')
  } finally {
    if (at === epoch) proposals.busy = ''
    if (at === epoch) await loadProposals()
    // The server's own record replaces ours once the list has it (the decision time, the key's state).
    if (at === epoch)
      for (const id of Object.keys(proposals.kept)) {
        const own = proposals.handled.find((x) => x.id === id)
        if (own)
          proposals.kept[id] = {
            ...own,
            changeSetId: own.changeSetId ?? proposals.kept[id]!.changeSetId,
          }
      }
  }
}

/** Undo an applied proposal: revert its change set (the same revert as 변경 내역). The server may refuse (409); its reason is shown. */
export async function undo(id: string) {
  const p =
    proposals.kept[id] ?? [...proposals.waiting, ...proposals.handled].find((x) => x.id === id)
  if (!p?.changeSetId) return
  const at = epoch
  proposals.busy = id
  proposals.error = ''
  try {
    await api('POST', `/api/changes/${p.changeSetId}/revert`)
    if (at !== epoch) return
    proposals.decided[id] = 'reverted'
    await loadState()
    if (at !== epoch) return
    showToast(t('pending.revertedToast', { title: proposalTitle(p) }))
  } catch (e) {
    if (at === epoch)
      proposals.error = e instanceof ApiError ? e.message : t('history.revertFailed')
  } finally {
    if (at === epoch) proposals.busy = ''
  }
}
export const STATUS: Record<Status, MessageKey> = {
  pending: 'pending.status.pending',
  applied: 'pending.status.applied',
  rejected: 'pending.status.rejected',
  expired: 'pending.status.expired',
  stale: 'pending.status.stale',
}
export const STATUS_CLASS: Record<Status, string> = {
  pending: 'acc',
  applied: 'ok',
  rejected: 'mute',
  expired: 'mute',
  stale: 'mute',
}

/** The state a card shows: what the server holds, or "reverted" once the user undid it on this screen. */
export function shown(p: Proposal): { label: string; cls: string } {
  if (proposals.decided[p.id] === 'reverted')
    return { label: t('pending.status.reverted'), cls: 'mute' }
  return { label: t(STATUS[p.status]), cls: STATUS_CLASS[p.status] }
}
/** An applied proposal that was decided on this screen and not yet undone keeps its undo button. */
export const canUndo = (p: Proposal) =>
  p.status === 'applied' && !!p.changeSetId && proposals.decided[p.id] === 'applied'

/** The cards a filter shows. The ones decided on this screen come first and stay (with an undo for an applied one) even when the history page does not reach them. */
export function listFor(filter: 'waiting' | 'handled' | 'all'): Proposal[] {
  const stay = Object.values(proposals.kept).reverse()
  const kept = new Set(stay.map((p) => p.id))
  const waiting = proposals.waiting.filter((p) => !kept.has(p.id))
  const rest = proposals.handled.filter((p) => !kept.has(p.id))
  if (filter === 'waiting') return [...waiting, ...stay]
  if (filter === 'handled') return [...stay, ...rest]
  return [...waiting, ...stay, ...rest]
}
