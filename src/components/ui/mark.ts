import { t } from '../../i18n'
// 예상 / 확인됨 (board 창 · 표시 · 알림 > 예상 / 확인됨 표시와 차이 줄, _mk): one mark per amount. Expected (dashed
// ring) until an actual amount is in; confirmed (green check) after; cancelled and none in faint text. A confirmed
// amount that differs from the expected one shows the difference under the amount: good = green, bad = the spend ink
// (income: less is bad, in the warning ink). The tooltip says it in words.
import { diff, won } from './num'

export interface Actual {
  amt: number
  date?: string
  src?: 'receipt' | 'manual' | 'agent'
  memo?: string
}
export interface MarkOpts {
  name?: string
  off?: boolean
  none?: boolean
  income?: boolean
  note?: string
  pre?: string
  offLabel?: string
  offTip?: string
  noneTip?: string
}
export interface MarkView {
  cls: 'est' | 'ok' | 'off' | 'none'
  label: string
  tip: string
  aria: string
  main: string
  hasD: boolean
  estL: string
  actL: string
  d: string
  dfg: string
}
const SRC = { receipt: '영수증', manual: '직접 입력', agent: '에이전트' }
const dl = (iso?: string) =>
  iso && /^\d{4}-\d{2}-\d{2}/.test(iso)
    ? `${Number(iso.slice(5, 7))}/${Number(iso.slice(8, 10))}`
    : ''

export function markOf(est: number, act: Actual | null | undefined, o: MarkOpts = {}): MarkView {
  const nm = o.name ? `${o.name} ` : ''
  const base = { hasD: false, estL: '', actL: '', d: '', dfg: 'var(--ink-3)', main: won(est) }
  if (o.off)
    return {
      ...base,
      cls: 'off',
      label: o.offLabel ?? t('kit.off'),
      tip: o.offTip ?? t('kit.offTip'),
      aria: nm + (o.offLabel ?? t('kit.off')),
    }
  if (o.none)
    return {
      ...base,
      cls: 'none',
      label: '—',
      tip: o.noneTip ?? t('kit.noneTip'),
      aria: nm + (o.noneTip ?? t('kit.noneTip')),
    }
  if (!act)
    return {
      ...base,
      cls: 'est',
      label: t('kit.est'),
      tip: (o.pre ? `${o.pre}\n` : '') + t('kit.estTip'),
      aria: `${nm}${t('kit.est')} ${won(est)}${o.pre ? `, ${o.pre}` : ''}, ${t('kit.estTip')}`,
    }
  const d = act.amt - est
  const tip = `실제 금액 ${won(act.amt)} · ${SRC[act.src ?? 'manual']}${dl(act.date) ? ` · ${dl(act.date)}` : ''}${d ? `\n예상 ${won(est)}보다 ${diff(d)}${o.note ? `\n${o.note}` : ''}` : ''}${act.memo ? `\n${act.memo}` : ''}`
  const bad = o.income ? d < 0 : d > 0
  return {
    cls: 'ok',
    label: t('kit.ok'),
    tip,
    aria: `${nm}${t('kit.ok')}, ${tip.replace(/\n/g, ', ')}`,
    main: won(act.amt),
    hasD: d !== 0,
    estL: `${t('kit.est')} ${won(est)}`,
    actL: won(act.amt),
    d: diff(d),
    dfg:
      d === 0
        ? 'var(--ink-3)'
        : bad
          ? o.income
            ? 'var(--warn-ink)'
            : 'var(--out-ink)'
          : 'var(--in-ink)',
  }
}
