// The icons a user can give an account or a target (spec 019 S-19; kit `ITEM`, `_icoList`): 39 names in the kit's order.
// A name is stored as the kit names it (`home`, not the app's `k-home`); the app draws it with `drawName`. A stored name
// that is not in the list (a client that knows other names, S-22) is kept and drawn as the default of its kind.
import type { Account, AccountTransfer, AllocationTarget } from '@allot/core/data/types'

export const PICK_ICONS = [
  'utensils',
  'coffee',
  'bag',
  'shirt',
  'bus',
  'car',
  'plane',
  'home',
  'zap',
  'phone',
  'wifi',
  'tv',
  'music',
  'cloud',
  'sparkles',
  'laptop',
  'plug',
  'wrench',
  'book',
  'heart',
  'shield',
  'gift',
  'ticket',
  'dumbbell',
  'users',
  'coins',
  'wallet',
  'landmark',
  'piggy',
  'umbrella',
  'trend',
  'globe',
  'clock',
  'building',
  'receipt',
  'repeat',
  'card',
  'briefcase',
  'tag',
] as const
export type PickIcon = (typeof PICK_ICONS)[number]
const SET = new Set<string>(PICK_ICONS)

/** A stored icon that the picker knows, else null (S-22: an unknown name shows the default). */
export const knownIcon = (name: string | null | undefined): PickIcon | null =>
  name && SET.has(name) ? (name as PickIcon) : null
/** The app's drawing of a picker icon (the kit's `home` is the app's `k-home`, src/lib/icons.ts). */
export const drawName = (name: PickIcon) => (name === 'home' ? 'k-home' : name)

/** A target's default icon, by its kind (and a fixed target's account group): the money flow's meaning icons. */
export function targetDefault(t: Pick<AllocationTarget, 'kind'>, group?: Account['use']): PickIcon {
  if (t.kind === 'living') return 'wallet'
  if (t.kind === 'subscriptions') return 'repeat'
  if (t.kind === 'saving') return 'piggy'
  if (t.kind === 'invest') return 'trend'
  if (t.kind === 'remainder') return 'coins'
  return group === 'invest' ? 'trend' : 'piggy'
}
/** An account's default icon: a Savings item a piggy bank, an Investment item a trend line, else a wallet. */
export const accountDefault = (a: Pick<Account, 'use'>): PickIcon =>
  a.use === 'saving' ? 'piggy' : a.use === 'invest' ? 'trend' : 'wallet'

/** What the screens draw for a target: its own icon, else its kind's (the app's drawing name). */
export const targetIcon = (t: Pick<AllocationTarget, 'kind' | 'icon'>, group?: Account['use']) =>
  drawName(knownIcon(t.icon) ?? targetDefault(t, group))
/**
 * A target's chosen icon (S-19): its own, else the one of the account it sends to — the app's drawing name, or null when
 * neither has one the picker knows (the screen then draws its own default).
 */
export function ownIcon(
  t: Pick<AllocationTarget, 'icon' | 'accountId'> | undefined,
  accounts: readonly Pick<Account, 'id' | 'icon'>[],
): string | null {
  const k =
    knownIcon(t?.icon) ??
    knownIcon(t?.accountId ? accounts.find((a) => a.id === t.accountId)?.icon : null)
  return k ? drawName(k) : null
}
/** What the screens draw for an account: its own icon, else its kind's. */
export const accountIcon = (a: Pick<Account, 'use' | 'icon'>) =>
  drawName(knownIcon(a.icon) ?? accountDefault(a))
/**
 * A regular transfer's default (spec 019 S-24, the S-19 rule): the icon of the account it goes to (its own, else its
 * kind's), so a transfer to an account with an icon looks like that account until it is given its own.
 */
export const transferDefault = (to: Pick<Account, 'use' | 'icon'> | undefined): PickIcon =>
  knownIcon(to?.icon) ?? (to ? accountDefault(to) : 'wallet')
/** What the screens draw for a regular transfer: its own icon, else `transferDefault` (the app's drawing name). */
export const transferIcon = (
  x: Pick<AccountTransfer, 'icon'> | undefined,
  to: Pick<Account, 'use' | 'icon'> | undefined,
) => drawName(knownIcon(x?.icon) ?? transferDefault(to))
/**
 * The one icon of a target (rc2-10 item 4: the same target looked like a bank on 현황 and like arrows on the map): its own,
 * else the icon of the account it sends to (S-19), else its label's default (`targetDefault`) — the app's drawing name.
 * 돈의 흐름 (the map, the phone list, the box) and 현황 (the rows of 이번 달) call this, nothing else.
 */
export function targetIconOf(
  t: Pick<AllocationTarget, 'kind' | 'icon' | 'accountId'>,
  accounts: readonly Pick<Account, 'id' | 'icon' | 'use'>[],
): string {
  const acc = t.accountId ? accounts.find((a) => a.id === t.accountId) : undefined
  return ownIcon(t, accounts) ?? targetIcon(t, acc?.use)
}
