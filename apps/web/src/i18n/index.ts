// Screen language (spec 008 S-9): Korean and English. Messages are plain TypeScript objects
// (ko/ is the source, en/ must have every key). `t` is the typed shortcut for the pages and
// the plain functions of src/lib; it follows the language reactively wherever it is read in a
// template, computed or watcher.
import { createI18n } from 'vue-i18n'

import { en, enExtras } from './en'
import { ko, koExtras, type Messages } from './ko'
import type { AccountsMessages } from './ko/accounts'
import type { BudgetMessages } from './ko/budget'
import type { ConnectMessages } from './ko/connect'
import type { CurrencyMessages } from './ko/currency'
import type { FlowaccMessages } from './ko/flowacc'
import type { FlowdlgMessages } from './ko/flowdlg'
import type { GoalsMessages } from './ko/goals'
import type { IncomeMessages } from './ko/income'
import type { MfMessages } from './ko/mf'
import type { OAuthMessages } from './ko/oauth'
import type { ScheduleMessages } from './ko/schedule'
import type { SecurityMessages } from './ko/security'
import type { SpendingMessages } from './ko/spending'

export type Lang = 'ko' | 'en'
export const LANGS: readonly Lang[] = ['ko', 'en']

type Path<T, P extends string = ''> = {
  [K in keyof T & string]: T[K] extends string ? `${P}${K}` : Path<T[K], `${P}${K}.`>
}[keyof T & string]
/** A key of the message lists, e.g. 'shell.menu' (the 지출 page's lazy parts are in spending.ko.ts). */
export type MessageKey = Path<
  Messages &
    SpendingMessages &
    BudgetMessages &
    AccountsMessages &
    GoalsMessages &
    ScheduleMessages &
    CurrencyMessages &
    SecurityMessages &
    IncomeMessages &
    OAuthMessages &
    ConnectMessages &
    MfMessages &
    FlowdlgMessages &
    FlowaccMessages
>

const KEY = 'allot.lang'

/** The browser's language: English when the first language starts with "en", else Korean (also outside a browser, as in the unit tests). */
export function browserLang(
  nav: readonly string[] | undefined = typeof window === 'undefined'
    ? undefined
    : navigator.languages?.length
      ? navigator.languages
      : [navigator.language],
): Lang {
  const first = (nav?.[0] ?? '').toLowerCase()
  return first === 'en' || first.startsWith('en-') ? 'en' : 'ko'
}

const read = (): Lang | null => {
  try {
    const v = localStorage.getItem(KEY)
    return v === 'ko' || v === 'en' ? v : null
  } catch {
    return null
  }
}
const write = (l: Lang | null) => {
  try {
    if (l) localStorage.setItem(KEY, l)
    else localStorage.removeItem(KEY)
  } catch {
    /* storage blocked: the choice lasts for this page only */
  }
}

/** Before sign-in: the language this browser last used by choice, else the browser's own. */
export const languageBeforeSignIn = (): Lang => read() ?? browserLang()

/** After sign-in: the account's choice, else the browser's language. */
export const languageOf = (pref: Lang | null | undefined): Lang => pref ?? browserLang()

export const i18n = createI18n({
  legacy: false,
  locale: languageBeforeSignIn(),
  fallbackLocale: 'ko',
  // spec 013: the budget pages, accounts, goal cards and the rc.3 settings keep their messages in their own modules, merged here
  messages: {
    ko: { ...ko, ...koExtras },
    en: { ...en, ...enExtras },
  },
  missingWarn: false,
  fallbackWarn: false,
})

/** The language now showing (reactive). */
export const lang = i18n.global.locale as unknown as { value: Lang }

/** Show this language and write it on <html lang>. */
export function setLang(l: Lang) {
  lang.value = l
  if (typeof document !== 'undefined') document.documentElement.lang = l
}

/**
 * Apply the account's choice (null = follow the browser). An explicit choice is also kept in this
 * browser, so the sign-in screen after a sign-out speaks the language the user chose.
 */
export function applyPreference(pref: Lang | null | undefined) {
  write(pref ?? null)
  setLang(languageOf(pref))
}

type Vars = Record<string, string | number>
/** A message in the current language; `{name}` is replaced from `vars`. */
export const t = (key: MessageKey, vars?: Vars): string =>
  vars ? i18n.global.t(key, vars) : i18n.global.t(key)

/** Does this message key exist (for keys built from data, e.g. a table name)? */
export const te = (key: string): boolean => i18n.global.te(key)

/** A message in a given language (for the pure formatters, which take the language as an argument). */
export const tl = (l: Lang, key: MessageKey, vars?: Vars): string =>
  i18n.global.t(key, vars ?? {}, { locale: l })

setLang(lang.value)
