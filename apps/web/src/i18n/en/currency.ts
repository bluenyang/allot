// English messages of the currency list and rate refresh (spec 013 rc.3 W-19), typed against the Korean list (currency.ko.ts).
import type { CurrencyMessages } from '../ko/currency'

export const currencyEn: CurrencyMessages = {
  currency: {
    title: 'Currency',
    baseFixed: 'KRW · South Korean won (₩)',
    baseNote: 'Fixed to KRW: every amount, round and split is in won.',
    uses: '{subs} subscription(s) · {spendings} spending(s)',
    usesSubs: '{n} subscription(s)',
    usesSpendings: '{n} spending(s)',
    rate: '₩{rate} / 1 {code}',
    manual: 'Manual',
    autoAt: 'Automatic · {at}',
    autoNever: 'Automatic · not refreshed yet',
    autoFailed: 'Automatic · last refresh failed',
    autoFailedWhy: 'Last refresh failed: {why}',
    refresh: 'Refresh now',
    refreshing: 'Refreshing…',
    refreshed: 'Automatic rates refreshed',
    refreshOff: 'This server has the automatic rate refresh switched off',
    addTitle: 'Add a currency',
    code: 'Currency code',
    codeHint: 'Three letters, ISO 4217 (e.g. EUR, JPY). Pick one from the list or type it.',
    rateLabel: '{code} → KRW',
    rateHint: 'How many won one {code} is.',
    autoHint:
      'Once a day the public rate (ECB) replaces it. If it cannot be fetched, the current value stays and the failure shows.',
    autoUnknownHint:
      'A currency without a public rate can be switched on too; if it cannot be refreshed, your value stays.',
    deleteHint: 'A currency that a subscription or spending uses cannot be deleted.',
    editLabel: 'Edit {code}',
    why: {
      unknown_code: 'the public rates do not have this currency',
      timeout: 'the rate service did not answer in time',
      network: 'the rate service could not be reached',
      bad_answer: 'the rate service gave an answer that could not be read',
      out_of_range: 'the rate received cannot be stored',
      http: 'rate service error ({status})',
    },
    vatForeignOnly: 'VAT only counts for a foreign-currency charge.',
    foreignN: '{n} in a foreign currency',
    itemFx: ' ({code} {amount})',
    fxBufferAll: 'Exchange-rate buffer of foreign items {pct}%',
    fxBufferEach: 'Exchange-rate buffer of foreign items (per currency)',
    tables: {
      foreign_currency: 'Currency',
      schedule_item: 'Own date',
    },
    fields: {
      rate: 'Exchange rate',
      auto: 'Automatic refresh',
      day: 'Day',
      direction: 'Direction',
    },
    system: 'Automatic refresh',
  },
}
