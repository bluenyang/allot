import { addYm } from '../calendar/dates.ts'

export interface Chip {
  id: string
  label: string
}
export interface ChipPick {
  id: string | null
  text: string
}

/**
 * Which chip a stored free-text value selects: the chip whose label is the value; any other non-empty value
 * selects `otherId` and stays in the free text as it was; '' selects none. Nothing stored is lost.
 */
export function chipOf(
  value: string | undefined,
  chips: readonly Chip[],
  otherId: string,
): ChipPick {
  const v = value ?? ''
  if (v === '') return { id: null, text: '' }
  const hit = chips.find((c) => c.label === v)
  return hit ? { id: hit.id, text: '' } : { id: otherId, text: v }
}

/** The value to store for a pick: the chip's label, the typed text for `otherId` (`otherEmpty` when nothing is typed), '' for none. */
export function chipValue(
  pick: ChipPick,
  chips: readonly Chip[],
  otherId: string,
  otherEmpty: string,
): string {
  if (pick.id === null) return ''
  if (pick.id === otherId) return pick.text.trim() === '' ? otherEmpty : pick.text
  return chips.find((c) => c.id === pick.id)?.label ?? ''
}

/** 'kept' = the stored month as it is (null = from the start, or another month); 'now' / 'next' = this or next month. */
export type FromChoice = 'kept' | 'now' | 'next'
export function fromChoice(from: string | null | undefined, now: string): FromChoice {
  return from === now ? 'now' : from === addYm(now, 1) ? 'next' : 'kept'
}
/** The month a choice stores: 'kept' gives back the stored value (null stays null). */
export function fromOf(choice: FromChoice, kept: string | null, now: string): string | null {
  return choice === 'now' ? now : choice === 'next' ? addYm(now, 1) : kept
}
