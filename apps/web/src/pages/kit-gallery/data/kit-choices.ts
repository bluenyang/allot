import { PRI } from './shared'

export const SEG_D = [
  { id: 'a', label: 'YYYY-MM-DD' },
  { id: 'b', label: 'YYYY. MM. DD.' },
  { id: 'c', label: 'MM/DD', off: true },
] as const

export const chipsC = PRI.map(([h, l]) => ({ id: h as string, label: l, sw: h }))

export const CHIPS_P = [
  { id: 'm', label: '매달' },
  { id: 'y', label: '매년' },
  { id: 'o', label: '한 번' },
] as const

export const CHIPS_C = [
  { id: 'food', label: '식비' },
  { id: 'transit', label: '교통' },
  { id: 'etc', label: '기타' },
]
