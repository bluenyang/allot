import type { Currency, ForeignCurrency, Plan, Priced, Settings } from '../data/types.ts'

/** Settings and the foreign currencies together (spec 013 S-23): what the subscription sums take. */
export const priced = (s: Settings, currencies: ForeignCurrency[] = []): Priced => ({
  ...s,
  currencies,
})

/**
 * KRW per unit and the transfer buffer % of a currency (spec 013 S-23): 1 and 0 for KRW, the settings' for USD, the
 * list's for any other code. A code that is not in the list (it cannot be saved, A-35) counts as rate 0.
 */
export function rateOf(code: Currency, s: Priced): { rate: number; buffer: number } {
  if (code === 'KRW') return { rate: 1, buffer: 0 }
  if (code === 'USD') return { rate: s.fxRate, buffer: s.fxBuffer }
  const c = s.currencies.find((x) => x.code === code)
  return c ? { rate: c.rate, buffer: c.buffer } : { rate: 0, buffer: 0 }
}

export function chargeKrw(p: Plan, s: Priced): number {
  if (p.currency === 'KRW') return p.amount
  return p.amount * (1 + (p.vat || 0) / 100) * rateOf(p.currency, s).rate
}
export function monthlyKrw(p: Plan, s: Priced): number {
  const k = chargeKrw(p, s)
  return p.cycle === 'yearly' ? k / 12 : k
}
