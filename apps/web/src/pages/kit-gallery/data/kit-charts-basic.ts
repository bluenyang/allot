import { won } from '../../../components/ui/num'
import { mark as markColour } from '../../../components/ui/tone'

// charts
export const KPIS3 = [
  { icon: 'in', tone: 'in', label: '들어옴 · 1곳', value: won(3200000) },
  { icon: 'out', tone: 'out', label: '보냄 · 5곳', value: won(3220000) },
  {
    icon: 'wallet',
    tone: 'warn',
    label: '여유',
    value: won(-278250),
    parts: [`분배 후 잔액 ${won(-20000)}`, `이 달 지출 ${won(-258250)}`] as const,
  },
] as const

export const RATIO = [
  { label: '생활', value: 890000, color: markColour('living') },
  { label: '지출', value: 488250, color: markColour('spend') },
  { label: '저축', value: 700000, color: markColour('saving') },
  { label: '투자', value: 1400000, color: markColour('invest') },
]
