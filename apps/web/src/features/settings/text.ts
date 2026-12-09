import { t, type MessageKey } from '../../i18n'

/** Settings › general copy: `settings.general.<k>` */
export const g = (k: string, vars?: Record<string, string | number>) =>
  t(`settings.general.${k}` as MessageKey, vars)
/** Currency copy: `currency.<k>` */
export const c = (k: string, vars?: Record<string, string | number>) =>
  t(`currency.${k}` as MessageKey, vars)
